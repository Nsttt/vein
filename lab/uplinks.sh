#!/bin/bash
# Machines with two ways to the internet, behind two routers each. The one in use dies without a word: for alice in both directions,
# for erin only out, for frank only in, and for carol, whose other one is for emergencies only, in both. Then all of them come back.
# At the end a VPN takes all traffic of two of them.
LAB=${LAB:-uplnk}; . "$(dirname "$0")/lib.sh"; trap finish EXIT
backbone
for k in 1 2 3 4 5 6 7 8 9; do nat gw$k $((10 + k)); done
behind alice gw1 2; behind bob gw2 2; behind carol gw4 2; behind erin gw6 2; behind frank gw8 2

# Another network card for NAME, behind GW. The system prefers the first, since this one has a higher metric.
second_card() { # NAME CARD GW H
  local n=${LAN_OF[$3]}
  wire "$1" "$2" "$3" "h$4"
  in_ns "$3" ip link set "h$4" master lan
  in_ns "$1" ip addr add "192.168.$n.$4/24" dev "$2"
  in_ns "$1" ip route add default via "192.168.$n.1" dev "$2" metric 600
  # With 1 the system drops answers that come in on a card it would not use itself.
  for i in all eth0 "$2"; do in_ns "$1" sysctl -qw "net.ipv4.conf.$i.rp_filter=2"; done
}
second_card alice wlan0 gw3 2; second_card erin wlan0 gw7 2; second_card frank wlan0 gw9 2
mkdir -p "$STATE/carol"; echo '{"interfacePrefixEmergency": ["wwan"]}' >"$STATE/carol/vein.conf"
second_card carol wwan0 gw5 2
member alice 1; member bob 2; member carol 3; member erin 4; member frank 5

# The router of an uplink stops passing packets on, in the directions named: up, down or both. No interface goes down.
kills() { case $2 in up | both) in_ns "$1" iptables -I FORWARD -i lan -j DROP ;; esac; case $2 in down | both) in_ns "$1" iptables -I FORWARD -o lan -j DROP ;; esac; }
heals() { while in_ns "$1" iptables -D FORWARD -i lan -j DROP 2>/dev/null || in_ns "$1" iptables -D FORWARD -o lan -j DROP 2>/dev/null; do :; done; }
over() { vein_in "$1" peers --json | jq -e --arg a "$(address_of "$2")" --arg c "$3" 'any(.[]; .address == $a and .paths[0].card == $c)'; } # FROM TO CARD, or "" for that of the system
second() { vein_in "$1" peers --json | jq -e --arg a "$(address_of "$2")" --arg c "$3" 'any(.[]; .address == $a and any(.paths[]; .preferred == false and .card == $c))'; }
pinger() { background "$1-$2" "$1" ping -D -i0.1 "$3"; } # FROM TO ADDRESS
# The longest silence since FROM, with the one that is not over yet. Without that, pings that never come back would look well.
gap() { # FILE FROM
  tr -d '[]' <"$STATE/$1" | awk -v from="$2" -v now="$(seconds)" '/ time=/ { if (last && $1 > from && $1 - last > gap) gap = $1 - last; last = $1 }
    END { if (now - last > gap) gap = now - last; printf "%.1f", gap }'
}
below() { awk -v g="$1" -v m="$2" 'BEGIN { exit !(g > 0 && g < m) }'; }
sent_over() { in_ns "$1" cat "/sys/class/net/$2/statistics/tx_packets"; }

check "alice knows both ways out" eval 'vein_in alice status | grep -q "^ways out: eth0 (used by the system), wlan0$"'
check "carol knows that one of hers is for emergencies" eval 'vein_in carol status | grep -q "^ways out: eth0 (used by the system), wwan0 (for emergencies only)$"'
SAVED=$(sent_over carol wwan0)
for m in "alice 1" "erin 4" "frank 5"; do
  set -- $m
  check "$1 is direct with bob over the card that the system uses" wait_for 15 eval "pings_to $1 10.77.0.2 direct bob && over $1 bob ''"
  check "and has a second path over the other" wait_for 25 pings_and "$1" 10.77.0.2 second "$1" bob wlan0
  pinger "$1" bob 10.77.0.2; pinger bob "$1" "10.77.0.$2"
done
check "carol is direct too" wait_for 15 pings_to carol 10.77.0.2 direct bob
pinger carol bob 10.77.0.2
# A node that has just moved follows nobody for 2 s, and then a gap is about twice as long. So let them settle.
sleep 7
check "nothing but the ARP of the system went over carol's card for emergencies: $(($(sent_over carol wwan0) - SAVED)) packets" [ $(($(sent_over carol wwan0) - SAVED)) -lt 25 ]

START=$(seconds)
kills gw1 both; kills gw4 both; kills gw6 up; kills gw8 down
sleep 5
for m in "alice both ways" "erin out" "frank in"; do
  set -- $m
  G=$(gap "$1-bob" "$START"); H=$(gap "bob-$1" "$START")
  check "$1's uplink dies ($2): the pings there stop for $G s" below "$G" 1
  check "and those of bob for $H s" below "$H" 1
  check "they are direct over the other" over "$1" bob wlan0
done
G=$(gap carol-bob "$START")
check "carol goes on over her card for emergencies after $G s" below "$G" 5
check "directly, before long" wait_for 10 over carol bob wwan0

START=$(seconds)
for g in gw1 gw4 gw6 gw8; do heals $g; done
for m in alice erin frank carol; do
  check "$m is back on the first one" wait_for $((75 - $(since "$START" | cut -d. -f1))) over "$m" bob ""
  G=$(gap "$m-bob" "$START")
  check "without a second gap: $G s" below "$G" 0.5
done

# A VPN that takes everything, while frames go over the second card: with rules and a table of its own, as wg-quick has it, and with two
# routes that cover a half each. Its interface has a name that tells nothing. From then on not one packet may leave on that card.
# Each has a router of its own at the other end. Behind one they would have the same port, and that router would have to change one.
nat vpn1 20; nat vpn2 21
tunnel() { # NAME CARD ROUTER
  wire "$1" "$2" "$3" h2; in_ns "$3" ip link set h2 master lan
  in_ns "$1" ip addr add "192.168.${LAN_OF[$3]}.2/24" dev "$2"
  in_ns "$1" sysctl -qw "net.ipv4.conf.$2.rp_filter=2"
}
tunnel alice corp0 vpn1; tunnel erin corp0 vpn2
rules_on() {
  in_ns alice ip route add default via 192.168.20.1 dev corp0 table 51820
  in_ns alice ip rule add not fwmark 51820 table 51820
  in_ns alice ip rule add table main suppress_prefixlength 0
}
rules_off() { in_ns alice ip rule del table main suppress_prefixlength 0; in_ns alice ip rule del not fwmark 51820 table 51820; }
halves_on() { in_ns erin ip route add 0.0.0.0/1 via 192.168.21.1 dev corp0; in_ns erin ip route add 128.0.0.0/1 via 192.168.21.1 dev corp0; }
halves_off() { in_ns erin ip route del 0.0.0.0/1; in_ns erin ip route del 128.0.0.0/1; }
left_on() { awk -v from="$2" -v to="$3" '$1 > from && $1 <= to { n++ } END { print n + 0 }' "$STATE/$1-wlan0"; } # NAME FROM TO: datagrams that left on its second card
sleep 3; kills gw1 both; kills gw6 both; sleep 3
for m in alice erin; do
  check "$m talks over the second card again" over "$m" bob wlan0
  background "$m-wlan0" "$m" tcpdump -tt -n -l -Q out -i wlan0 udp
done
sleep 2; BEFORE=$(seconds)
sleep 2; rules_on; A=$(seconds); halves_on; E=$(seconds)
sleep 8; END=$(seconds)
for m in "alice rules $A" "erin halves $E"; do
  set -- $m
  check "$1 sent $(left_on "$1" "$BEFORE" "$3") packets there in the seconds before" [ "$(left_on "$1" "$BEFORE" "$3")" -gt 10 ]
  check "a VPN takes everything ($2), and $(left_on "$1" "$3" "$END") leave there after that" [ "$(left_on "$1" "$3" "$END")" = 0 ]
  check "$1 names no other way out" eval "vein_in $1 status >'$STATE/status' && ! grep -q '^ways out' '$STATE/status'"
  check "and reaches bob through the VPN" in_ns "$1" ping -c5 -i0.2 -W1 10.77.0.2
  check "directly, too" wait_for 15 over "$1" bob ""
done
rules_off; halves_off
check "without the VPN alice uses her second card again" wait_for 25 over alice bob wlan0
check "and so does erin" wait_for 25 over erin bob wlan0
complete
