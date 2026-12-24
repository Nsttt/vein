#!/bin/bash
# Two symmetric NATs cannot be punched. Traffic must keep flowing through the heart.
LAB=${LAB:-symm}; . "$(dirname "$0")/lib.sh"; trap finish EXIT
backbone
nat gw1 11 symmetric; nat gw2 12 symmetric
behind alice gw1 2; behind bob gw2 2
member alice 1; member bob 2
check "ping through the heart" in_ns alice ping -c5 -i0.2 -W3 10.77.0.2
sleep 6
check "still relayed after punching gave up" path_is alice bob relayed
# One heart sees alice at one port, and nobody can tell whether another place would see another one.
check "vein path says that the reason is not known" wait_for 20 pings_and alice 10.77.0.2 why_is alice bob "it is not known why: whether the routers change ports shows only when hearts at two places see the same machine"
refute "and blames no router" eval 'vein_in alice path bob | grep "^why " | grep -E "changes? ports:"'
check "it lists where it tried" eval 'vein_in alice path bob | grep -A9 "^tried " | grep "198.51.100.12:" && vein_in alice path bob --json | jq -e ".relayed and (.tried | length) >= 2 and .leftOut == []"'
check "and what would help" eval 'vein_in alice path bob | grep "^help " | grep "forward UDP port 9797"'
check "vein watch has the same sentence" eval 'timeout 3 ip netns exec $(ns alice) "$VEIN" --dir "$STATE/alice" watch | head -1 | jq -e ".slow[0].name == \"bob\" and (.slow[0].help | contains(\"it is not known why\"))"'
check "full-size frames fit when relayed" in_ns alice ping -c3 -i0.2 -W3 -M do -s 1292 10.77.0.2
background iperf bob iperf3 -s
wait_for 5 listening bob 5201
check "TCP through the relay" in_ns alice iperf3 -c 10.77.0.2 -t 2 -f m
grep -E 'receiver' "$STATE/last"

# With a second heart there is something to compare.
public heart2 3; HEART2="$(key_of heart2)@198.51.100.3:9797"
node heart2 --serve-heart
for m in alice bob; do eval "p=\$PID_$m"; kill "$p"; wait "$p" 2>/dev/null; node $m --heart "$HEART" --heart "$HEART2"; done
for m in alice bob; do wait_for 10 vein_in $m status; done
check "with two hearts, vein path says that both routers change ports" wait_for 40 pings_and alice 10.77.0.2 why_is alice bob "Both routers change ports"
check "on both sides" wait_for 20 pings_and bob 10.77.0.1 why_is bob alice "Both routers change ports"
nat gw3 13; behind carol gw3 2
node carol --heart "$HEART" --heart "$HEART2"; wait_for 5 vein_in carol status; vein_in carol join "$NET" >/dev/null; wait_for 10 has_asked carol
vein_in ctl net allow "$NET" "$(address_of carol)" 10.77.0.3 >/dev/null; vein_in ctl net name "$NET" "$(address_of carol)" carol >/dev/null
wait_for 10 has_addresses carol 3
check "carol's router keeps its ports, and alice hears that it is her own that does not" wait_for 40 pings_and alice 10.77.0.3 why_is alice carol "The router here changes ports: every place sees another one, so carol cannot know where to send."
check "and carol that it is alice's" wait_for 20 pings_and carol 10.77.0.1 why_is carol alice "The router of alice changes ports"
complete
