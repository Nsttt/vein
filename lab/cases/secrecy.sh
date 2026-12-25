#!/bin/bash
# What someone on the wire sees, what the heart sees, and what a stranger gets out of a node: nothing.
LAB=${LAB:-secr}; . "$(dirname "$0")/../lib.sh"; trap finish EXIT
HERE=$(cd "$(dirname "$0")" && pwd)

sniff() { # NAME MACHINE INTERFACE
  background "$1.sniffer" "$2" tcpdump -Z root -U -s0 -i "$3" -w "$STATE/$1.pcap"
  eval "SNIFF_$1=$LAST_PID"
  wait_for 5 test -s "$STATE/$1.pcap"
}
stop_sniffing() { for s in "$@"; do local p; eval "p=\$SNIFF_$s"; sleep 0.3; kill -INT "$p"; wait "$p"; done; }
in_capture() { tcpdump -nr "$STATE/$1.pcap" "$2" 2>/dev/null | wc -l; } # NAME FILTER
# WHERE is a capture or a process. Prints what was found, or what was not.
absent() { python3 "$HERE/wire.py" find "$@" | awk '$1 > 0 { print; bad = 1 } END { exit bad || !NR }'; }
present() { python3 "$HERE/wire.py" find "$@" | awk '$1 == 0 { print; bad = 1 } END { exit bad || !NR }'; }

backbone
nat gw1 11; nat gw2 12; nat gw3 13 symmetric; nat gw4 14 symmetric
behind alice gw1 2; behind bob gw2 2; behind carol gw3 2; behind dave gw4 2
# From before anyone joins, so the handshakes and the signed member list are in it too.
sniff internet net br0
sniff atheart heart eth0
sniff athome alice eth0
# What she says her machine is called is for the controller only.
CLAIM="claim-$RANDOM$RANDOM$RANDOM$RANDOM"
mkdir -p -m 700 "$STATE/alice"; echo "{\"machineName\": \"$CLAIM\"}" >"$STATE/alice/vein.conf"
member alice 1; member bob 2; member carol 3; member dave 4
sniff alice alice vein0
sniff carol carol vein0
check "alice and bob are direct" wait_for 10 pings_to alice 10.77.0.2 direct bob
check "carol and dave are relayed" wait_for 10 pings_to carol 10.77.0.4 relayed dave
in_ns alice ping -c1 -W2 "$(v6_of bob)" >/dev/null
in_ns carol ping -c1 -W2 "$(v6_of dave)" >/dev/null

MARK="the-marker-$RANDOM$RANDOM$RANDOM"
mac() { echo "mac:$(in_ns "$1" cat /sys/class/net/vein0/address)"; }
A=("text:$MARK" "ip:10.77.0.1,10.77.0.2" "ip:10.77.0.2,10.77.0.1" "ip6:$(v6_of alice)" "ip6:$(v6_of bob)" "$(mac alice)" "$(mac bob)")
C=("text:$MARK" "ip:10.77.0.3,10.77.0.4" "ip:10.77.0.4,10.77.0.3" "ip6:$(v6_of carol)" "ip6:$(v6_of dave)" "$(mac carol)" "$(mac dave)")
# A word of five letters turns up by accident in what is encrypted. These do not.
TITLE_A="alice-$RANDOM$RANDOM$RANDOM$RANDOM" TITLE_C="carol-$RANDOM$RANDOM$RANDOM$RANDOM"
vein_in ctl net name lab "$(address_of alice)" "$TITLE_A" >/dev/null; vein_in ctl net name lab "$(address_of carol)" "$TITLE_C" >/dev/null
check "both names are known to the other members" wait_for 10 sh -c "ip netns exec $(ns dave) '$VEIN' --dir '$STATE/dave' --json peers | grep -q '$TITLE_C'"
NAMES=("text:$TITLE_A" "text:$TITLE_C" "text:10.77.0." "text:$CLAIM")
check "the controller knows what alice calls her machine" wait_for 5 sh -c "ip netns exec $(ns ctl) '$VEIN' --dir '$STATE/ctl' net members lab | grep -q '$CLAIM'"
check "and the other members do not" absent "$PID_dave" "text:$CLAIM"

yes "$MARK" | head -c 200000 >"$STATE/file"
at_heart() { in_ns heart cat /sys/class/net/eth0/statistics/rx_bytes; }
send() { # FROM TO ADDRESS
  background "$2.receiver" "$2" socat -u TCP-LISTEN:7000,reuseaddr "OPEN:$STATE/$2.got,creat,trunc"
  local receiver=$LAST_PID
  wait_for 3 listening "$2" 7000
  in_ns "$1" timeout 10 socat -u "OPEN:$STATE/file" "TCP:$3:7000" && wait "$receiver" && cmp "$STATE/file" "$STATE/$2.got"
}
R0=$(at_heart)
check "the marker goes from alice to bob" send alice bob 10.77.0.2
R1=$(at_heart)
check "the marker goes from carol to dave" send carol dave 10.77.0.4
R2=$(at_heart)
check "the heart carried little of the first, $((R1 - R0)) bytes" [ $((R1 - R0)) -lt 20000 ]
check "and all of the second, $((R2 - R1)) bytes" [ $((R2 - R1)) -gt 200000 ]
stop_sniffing internet atheart athome alice carol

check "the search works: alice's own interface shows it all" present "$STATE/alice.pcap" "${A[@]}"
check "and so does carol's" present "$STATE/carol.pcap" "${C[@]}"
check "the wire: $(in_capture internet udp) packets with no marker, member address or name" absent "$STATE/internet.pcap" "${A[@]}" "${C[@]}" "${NAMES[@]}"
check "at the heart: $(in_capture atheart udp) packets with none either" absent "$STATE/atheart.pcap" "${A[@]}" "${C[@]}" "${NAMES[@]}"
# The kernel's bridge announces a multicast group of its own, which is the IGMP.
check "the machines sent no IPv4 but UDP" [ "$(in_capture internet 'ip and not udp and not igmp')" = 0 ]

# The heart opens the outer layer of what it forwards, so also look inside the process while it works.
background sink dave socat -u TCP-LISTEN:7001,reuseaddr OPEN:/dev/null; SINK=$LAST_PID
wait_for 3 listening dave 7001
background flood carol bash -c "yes $MARK | socat -u - TCP:10.77.0.4:7001"
sleep 0.5
R0=$(at_heart)
for i in 1 2 3 4 5; do absent "$PID_heart" "${C[@]}" "${NAMES[@]}" >>"$STATE/memory" 2>&1 || echo "that was look $i: a count and a word is a find, anything else is the search that failed" >>"$STATE/memory"; done
check "dave's process has the marker and the names in its memory" present "$PID_dave" "text:$MARK" "text:$TITLE_A" "text:$TITLE_C" "ip:10.77.0.3,10.77.0.4" "$(mac dave)"
check "the heart's never did, in 5 looks while it relayed $((($(at_heart) - R0) / 1000000)) MB" sh -c "cat '$STATE/memory'; [ ! -s '$STATE/memory' ]"
# Closing the far end stops the sender as well. The relay must be idle before the next part counts lost pings.
kill "$SINK"
quiet() { local a; a=$(at_heart); sleep 0.3; [ $(($(at_heart) - a)) -lt 20000 ]; }
check "the stream stops" wait_for 5 quiet

# A stranger with a recording, first on the internet, then on alice's own LAN with no NAT between them. Each
# replays what the victims received. A packet that a gateway stopped is new to alice, so whoever delivers it does
# get a reply: that is how a path is found. It is one encrypted packet, and moves no traffic.
public mallory 66
behind eve gw1 66
background direct alice ping -D -i0.05 10.77.0.2; P1=$LAST_PID
background relayed carol ping -D -i0.05 10.77.0.4; P2=$LAST_PID
refused() { vein_in "$1" status --json | grep -o '"refused":[0-9]*' | cut -d: -f2; }
pester() { # STRANGER ADDRESS RECORDING VICTIM TARGET...
  local who=$1 at=$2 tape=$3 victim=$4 before; shift 4
  before=$(refused "$victim")
  sniff "$who" "$who" eth0
  check "$who sends garbage and replays the recording" in_ns "$who" timeout 30 python3 "$HERE/wire.py" pester "$STATE/$tape.pcap" "$@"
  sed 's/^/      /' "$STATE/last"
  sleep 0.5
  stop_sniffing "$who"
  local sent; sent=$(in_capture "$who" "udp and src host $at")
  check "$sent packets left, and $victim refused $(($(refused "$victim") - before))" [ "$sent" -gt 1000 -a "$(refused "$victim")" -gt "$before" ]
  check "not one packet came back" sh -c "tcpdump -nr '$STATE/$who.pcap' 'ip dst host $at' 2>/dev/null | cut -c1-150; [ $(in_capture "$who" "ip dst host $at") = 0 ]"
}
pester mallory 198.51.100.66 internet heart 198.51.100.{1,2,11,12}:9797
pester eve 192.168.11.66 athome alice 192.168.11.2:9797
kill -INT "$P1" "$P2"; wait "$P1" "$P2"
check "alice and bob lost no ping to it" unbroken "$STATE/direct"
check "nor did carol and dave" unbroken "$STATE/relayed"
sniff honest mallory eth0
START=$(seconds)
node mallory --heart "$HEART"
answered() { [ "$(in_capture honest 'udp and dst host 198.51.100.66')" -gt 0 ]; }
# A busy machine may take a while to start the program.
check "an honest handshake from mallory's machine is answered" wait_for 10 answered
echo "      after $(since "$START") s"
stop_sniffing honest
complete
