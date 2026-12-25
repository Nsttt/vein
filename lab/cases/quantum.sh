#!/bin/bash
# What somebody reads who recorded everything and has a quantum computer later. `weaken.py` stands in for that: it made the program here,
# in which X25519 hides nothing. All that is left is the second key exchange. The heart and erin have a Vein from before it.
LAB=${LAB:-quant} VEIN=${VEIN_WEAK:-/root/vein-weak}; . "$(dirname "$0")/../lib.sh"; trap finish EXIT
HERE=$(cd "$(dirname "$0")" && pwd)
backbone
nat gw1 11; nat gw2 12; nat gw3 13 symmetric; nat gw4 14 symmetric; nat gw5 15
behind alice gw1 2; behind bob gw2 2; behind carol gw3 2; behind dave gw4 2; behind erin gw5 2
background sniffer net tcpdump -Z root -U -s0 -i br0 -w "$STATE/net.pcap"; SNIFFER=$LAST_PID
wait_for 5 test -s "$STATE/net.pcap"
member alice 1; member bob 2; member carol 3; member dave 4
node erin --serve-heart --heart "$HEART"; wait_for 5 vein_in erin status; vein_in erin join "$NET" >/dev/null; wait_for 10 has_asked erin
vein_in ctl net allow "$NET" "$(address_of erin)" 10.77.0.5 >/dev/null; wait_for 10 has_addresses erin 5

check "alice and bob talk directly" wait_for 10 pings_to alice 10.77.0.2 direct bob
check "carol and dave through the heart" wait_for 10 pings_to carol 10.77.0.4 relayed dave
check "carol and erin through the heart" wait_for 10 pings_to carol 10.77.0.5 relayed erin
for p in "alice 10.77.0.2" "carol 10.77.0.4" "dave 10.77.0.3" "carol 10.77.0.5"; do in_ns ${p% *} ping -c20 -i0.05 -W1 ${p#* } >/dev/null; done
says() { vein_in "$1" --json peers | jq -r --arg a "$(address_of "$2")" '.[] | select(.address == $a) | .quantumSafe'; } # FROM TO
is_safe() { [ "$(says "$1" "$2")" = "$3" ] || { echo "$1 says of $2: $(says "$1" "$2")"; return 1; }; }
check "alice says that bob is safe from it" is_safe alice bob yes
check "carol says the same of dave" is_safe carol dave yes
check "and that erin is not" is_safe carol erin no
check "nor the heart" is_safe carol heart no
check "vein peers has it in words" eval 'vein_in carol peers | grep "$(address_of erin)" | grep -q "no: older Vein"'
sleep 0.3; kill -INT "$SNIFFER"; wait "$SNIFFER"

python3 "$HERE/quantum.py" "$STATE/net.pcap" $(for n in heart ctl alice bob carol dave erin; do echo "$n=$STATE/$n/identity"; done) >"$STATE/read" 2>"$STATE/quantum.log"
sed 's/^/      /' "$STATE/read"
line() { grep -E "^($1 $2|$2 $1) $3 " "$STATE/read"; } # A B open|inside
has() { line "$1" "$2" "$3" | grep -q " $4:"; } # A B WHERE TYPE
check "the recording and the keys open the sessions with the old heart, and show whom it passes something on for" has carol heart open 06
check "and the frames between carol and erin, who has an older Vein" has carol erin inside 20
# What makes a session and opens a path, and nothing else: no frame, nothing about a network, and nobody that a heart is asked for.
# Their handshakes may have gone either way. PACKETS is how many the pings above were, and all of them have to be in sessions that it cannot open.
clean() { # A B PACKETS
  line "$1" "$2" "(open|inside)" | tr ' ' '\n' | grep -E '^[0-9a-f]{2}:' | grep -vE '^(01|02|03|08|0a|0b|0c|0d|0e):' && return 1
  line "$1" "$2" "(open|inside)" | grep -oE 'hidden:[0-9]+' | awk -F: -v least="$3" '{n += $2} END {print n + 0, "packets in sealed sessions"; exit !(n >= least)}'
}
check "between carol and dave it reads the exchange itself" has carol dave inside 0d
check "and nothing that matters, though all of it went through the heart" clean carol dave 160
check "nor between alice and bob" clean alice bob 40
for n in alice bob carol dave; do check "nor what the controller tells $n" clean $n ctl 1; done

# The network requires it from now on.
check "the network can require such keys" vein_in ctl net quantum lab on
stopped() { ! in_ns carol ping -c1 -W0.5 10.77.0.5; }
check "then erin gets nothing from carol" wait_for 10 stopped
check "and vein networks says why" eval 'vein_in carol networks | grep -q "too old for the quantum-safe keys"'
check "the others go on" eval 'in_ns carol ping -c3 -i0.2 -W1 10.77.0.4 && in_ns alice ping -c3 -i0.2 -W1 10.77.0.2'
check "and when it does not any more, erin is back" eval 'vein_in ctl net quantum lab off && wait_for 10 in_ns carol ping -c1 -W0.5 10.77.0.5'
complete
