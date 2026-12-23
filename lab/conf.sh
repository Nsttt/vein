#!/bin/bash
# vein.conf: a port, a broken file, and an interface that must not carry our packets.
LAB=${LAB:-conf}; . "$(dirname "$0")/lib.sh"; trap finish EXIT
backbone
nat gw1 11; nat gw2 12
behind alice gw1 2; behind bob gw2 2
# A cable between the two that is faster than the internet, as a container network or another VPN would be.
wire alice docker0 bob docker0
in_ns alice ip addr add 172.17.0.1/24 dev docker0; in_ns bob ip addr add 172.17.0.2/24 dev docker0
conf() { mkdir -p "$STATE/$1"; chmod 700 "$STATE/$1"; "$VEIN" --dir "$STATE/$1" id >/dev/null; echo "$2" >"$STATE/$1/vein.conf"; } # NAME JSON

conf alice '{"port": 7000}'
member alice 1; member bob 2
says() { vein_in "$1" status --json | jq -e "$2"; }
check "alice uses the port in the file" says alice '.port == 7000 and .problems == []'
check "without a word about interfaces, the cable is used" wait_for 15 eval 'pings_to alice 10.77.0.2 direct bob && vein_in alice peers | grep -q "direct 172.17.0.2:"'

kill "$PID_alice"; wait "$PID_alice" 2>/dev/null
conf alice '{"port": 7000, "interfacePrefixBlacklist": ["dock"]}'
in_ns alice iptables -I OUTPUT -o docker0 -p udp
node alice --root "$ROOT"
wait_for 5 vein_in alice status
check "with the interface ignored, the pair is direct over the internet" wait_for 20 eval 'pings_to alice 10.77.0.2 direct bob && vein_in alice peers | grep -q "direct 198.51.100.12:"'
check "and bob does not reach alice over the cable" wait_for 20 eval 'pings_to bob 10.77.0.1 direct alice && vein_in bob peers | grep -q "direct 198.51.100.11:"'
check "alice sent nothing into the cable" eval '[ "$(in_ns alice iptables -nvxL OUTPUT | awk "/docker0/ {print \$1; exit}")" = 0 ]'

kill "$PID_alice"; wait "$PID_alice" 2>/dev/null
conf alice '{"port": 7000, "tcpFallBack": false}'
node alice --root "$ROOT"
check "a file with an unknown key does not stop the node" wait_for 15 in_ns alice ping -c1 -W1 10.77.0.2
check "the defaults apply" says alice '.port == 9797'
check "and the status names the key" eval 'vein_in alice status | grep -q "^problem: .*vein.conf.*tcpFallBack"'
kill "$PID_alice"; wait "$PID_alice" 2>/dev/null
conf alice '{"port": 7000}'
node alice --root "$ROOT" --port 7001
wait_for 5 vein_in alice status
check "what is typed wins over the file" says alice '.port == 7001'
complete
