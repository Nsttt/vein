#!/bin/bash
# What somebody reads who recorded everything and has a quantum computer later, and what they can do with the keys that it gives them. `weaken.py`
# stands in for that: it made the program here, in which X25519 hides nothing. All that is left is the second key exchange.
LAB=${LAB:-quant} VEIN=${VEIN_WEAK:-/root/vein-weak}; . "$(dirname "$0")/../lib.sh"; trap finish EXIT
HERE=$(cd "$(dirname "$0")" && pwd)
backbone
nat gw1 11; nat gw2 12; nat gw3 13 symmetric; nat gw4 14 symmetric
behind alice gw1 2; behind bob gw2 2; behind carol gw3 2; behind dave gw4 2
background sniffer net tcpdump -Z root -U -s0 -i br0 -w "$STATE/net.pcap"; SNIFFER=$LAST_PID
wait_for 5 test -s "$STATE/net.pcap"
member alice 1; member bob 2; member carol 3; member dave 4

check "alice and bob talk directly" wait_for 10 pings_to alice 10.77.0.2 direct bob
check "carol and dave through the heart" wait_for 10 pings_to carol 10.77.0.4 relayed dave
for p in "alice 10.77.0.2" "carol 10.77.0.4" "dave 10.77.0.3"; do in_ns ${p% *} ping -c20 -i0.05 -W1 ${p#* } >/dev/null; done
sleep 0.3; kill -INT "$SNIFFER"; wait "$SNIFFER"

python3 "$HERE/quantum.py" "$STATE/net.pcap" $(for n in heart ctl carol dave; do echo "$n=$STATE/$n/identity"; done) \
  "alice=$STATE/alice/identity@198.51.100.11" "bob=$STATE/bob/identity@198.51.100.12" >"$STATE/read" 2>"$STATE/quantum.log"
sed 's/^/      /' "$STATE/read"
line() { grep -E "^($1 $2|$2 $1) $3 " "$STATE/read"; } # A B open|inside|unseen
has() { line "$1" "$2" "$3" | grep -q " $4:"; } # A B WHERE TYPE
# What makes a session and opens a path, and nothing else: no frame, nothing about a network, no list of hearts, and nobody that a heart is asked for.
# Their handshakes may have gone either way, also where the recording does not show them. PACKETS is how many the pings above were, and all of them have to be in sessions that it cannot open.
clean() { # A B PACKETS
  line "$1" "$2" "(open|inside|unseen)" | tr ' ' '\n' | grep -E '^[0-9a-f]{2}:' | grep -vE '^(01|02|03|08|0c|0d|0e|0f|12):' && return 1
  line "$1" "$2" "(open|inside|unseen)" | grep -oE 'hidden:[0-9]+' | awk -F: -v least="$3" '{n += $2} END {print n + 0, "packets in sealed sessions"; exit !(n >= least)}'
}
check "the recording and the keys open the first session with the heart, and show the exchange itself" has carol heart open 12
check "and nothing that matters: not even whom somebody asks the heart for" clean carol heart 40
# A heart is told in a sealed session for whom something is, so the recording does not even show that these two talk.
unseen() { ! grep -E "^($1 $2|$2 $1) " "$STATE/read"; }
check "that carol and dave talk through the heart does not show" unseen carol dave
check "though all of it went through there" clean carol heart 160
check "between alice and bob, who are direct, it sees that they talk and reads nothing" clean alice bob 40
for n in alice bob carol dave; do check "nor what the controller tells $n, or that it does" unseen $n ctl; done

# The computer gives a thief both keys of bob that it can break. The third part of his secret is one of their own.
# Bob's own interface outlasts him, with his address on it.
crash bob; in_ns bob ip link del vein0; mkdir -m 700 "$STATE/thief"
(umask 077; echo "$(head -c 128 "$STATE/bob/identity")$(head -c 32 /dev/urandom | od -An -tx1 | tr -d ' \n')" >"$STATE/thief/identity")
in_ns bob "$VEIN" --dir "$STATE/thief" up --heart "$HEART" >"$STATE/thief.log" 2>&1 & PIDS+=($!)
wait_for 10 in_ns bob "$VEIN" --dir "$STATE/thief" status
in_ns bob "$VEIN" --dir "$STATE/thief" join "$NET" >/dev/null
check "whoever has them is another machine all the same" [ "$("$VEIN" --dir "$STATE/thief" id | awk '/^address/ {print $2}')" != "$(address_of bob)" ]
silent() { ! in_ns alice ping -c8 -i1 -W1 10.77.0.2; }
check "and gets nothing that is for bob, in his place" silent
not_in() { in_ns bob "$VEIN" --dir "$STATE/thief" networks | grep -q "$NET" && ! in_ns bob ip addr | grep -q "10\.77\.0\.2/"; }
check "nor is it on his network" not_in
complete
