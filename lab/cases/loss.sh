#!/bin/bash
# A bad internet: every link loses 5% of its packets, delays them 40 ms and delivers some out of order.
# TCP must still carry files across it unharmed, on a direct path and through the heart.
LAB=${LAB:-loss}; . "$(dirname "$0")/../lib.sh"; trap finish EXIT
backbone
nat gw1 11; nat gw2 12; nat gw3 13 symmetric; nat gw4 14 symmetric
behind alice gw1 2; behind bob gw2 2; behind carol gw3 2; behind dave gw4 2
member alice 1; member bob 2; member carol 3; member dave 4
check "alice and bob are direct" wait_for 10 pings_to alice 10.77.0.2 direct bob
check "carol reaches dave" in_ns carol ping -c2 -i0.2 -W2 10.77.0.4

# Linux passes a row of datagrams on as one packet until it leaves the machine, and netem would lose the whole row.
for n in heart ctl alice bob carol dave; do in_ns $n ethtool -K eth0 tx-udp-segmentation off; done

# On the internet's side of each cable, so every packet meets it once per link it crosses.
for port in 1 2 11 12 13 14; do in_ns net tc qdisc add dev p$port root netem delay 40ms loss 5% reorder 25% 50%; done
in_ns alice ping -q -c100 -i0.05 -W1 10.77.0.2 >"$STATE/ping"
LOST=$(grep -o '[0-9.]*% packet loss' "$STATE/ping" | cut -d% -f1)
RTT=$(awk -F/ '/^rtt/ { print $5 }' "$STATE/ping")
check "the internet is bad: alice's pings to bob lose $LOST% and take $RTT ms" awk -v l="$LOST" -v r="$RTT" 'BEGIN { exit !(l > 0 && l < 40 && r > 40) }'

send() { # NAME FROM TO ADDRESS KILOBYTES
  head -c $(($5 * 1024)) /dev/urandom >"$STATE/$1.sent"
  background "$1.receiver" "$3" socat -u TCP-LISTEN:7000,reuseaddr "OPEN:$STATE/$1.got,creat,trunc"
  local receiver=$LAST_PID start
  wait_for 3 listening "$3" 7000
  start=$(seconds)
  in_ns "$2" timeout 45 socat -u "OPEN:$STATE/$1.sent" "TCP:$4:7000" && wait "$receiver"
  echo "$? $(since "$start")" >"$STATE/$1.done"
}
send there alice bob 10.77.0.2 1024 & A=$!
send back bob alice 10.77.0.1 1024 & B=$!
send relayed carol dave 10.77.0.4 256 & C=$!
wait $A $B $C
arrived() { grep -q '^0 ' "$STATE/$1.done" && [ "$(sha256sum <"$STATE/$1.sent")" = "$(sha256sum <"$STATE/$1.got")" ]; }
took() { cut -d' ' -f2 "$STATE/$1.done"; }
check "1 MB from alice to bob, same checksum, $(took there) s" arrived there
check "1 MB from bob to alice at the same time, $(took back) s" arrived back
check "256 KB through the heart, twice as lossy, $(took relayed) s" arrived relayed
check "alice and bob stayed direct" path_is alice bob direct
check "carol and dave stayed relayed" path_is carol dave relayed
DROPPED=$(in_ns net tc -s qdisc show dev p12 | grep -o 'dropped [0-9]*' | cut -d' ' -f2)
check "the link to bob's gateway dropped $DROPPED packets" [ "$DROPPED" -gt 20 ]

# A better internet, with 1%. The interfaces of those who may bridge take 1500 bytes, and such a frame goes in two pieces: if one is
# lost, so is the frame. Of the pings, that is one frame each way.
for port in 1 2 11 12 13 14; do in_ns net tc qdisc replace dev p$port root netem delay 10ms loss 1%; done
for m in alice bob; do vein_in ctl net bridge "$NET" "$(address_of $m)" on >/dev/null; done
takes_long() { [ "$(in_ns "$1" cat /sys/class/net/vein0/mtu)" = 1500 ]; }
check "alice and bob may bridge now" wait_for 15 eval 'takes_long alice && takes_long bob'
in_ns alice ping -q -M do -s 1292 -c2000 -i0.005 -W1 10.77.0.2 >"$STATE/ping.1292" & A=$!
in_ns alice ping -q -M do -s 1472 -c2000 -i0.005 -W1 10.77.0.2 >"$STATE/ping.1472" & wait $A $!
lost() { grep -o '[0-9.]*% packet loss' "$STATE/ping.$1" | cut -d% -f1; }
check "with 1% loss, $(lost 1292)% of pings with whole frames get lost, and $(lost 1472)% in two pieces" awk -v a="$(lost 1292)" -v b="$(lost 1472)" 'BEGIN { exit !(a > 0.5 && b > a && b < 8) }'
complete
