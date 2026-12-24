#!/bin/bash
# Two machines send all they can through a heart that knows neither. Others have to get by meanwhile. Everybody is behind a NAT that
# cannot be punched, so everything is relayed.
LAB=${LAB:-toll}; . "$(dirname "$0")/lib.sh"; trap finish EXIT
mkdir -p "$STATE/heart"
# Two of them fill this, since each may have 10.
echo '{"relayTotalMbit": 15}' >"$STATE/heart/vein.conf"
backbone
i=11
for m in eve mallory alice bob carol dave; do nat gw$m $i symmetric; behind $m gw$m 2; i=$((i + 1)); done
member eve 1; member mallory 2; member alice 3; member bob 4
check "eve reaches mallory through the heart" wait_for 10 pings_to eve 10.77.0.2 relayed mallory
check "alice reaches bob through the heart" wait_for 10 pings_to alice 10.77.0.4 relayed bob
heart() { vein_in heart status --json | jq "$1"; }

background flood-server mallory iperf3 -s
background flood-server2 eve iperf3 -s
sleep 0.5
background flood eve iperf3 -c 10.77.0.2 -u -b 100M -l 1200 -t 90
background flood2 mallory iperf3 -c 10.77.0.1 -u -b 100M -l 1200 -t 90
sleep 3
FROM=$(heart .relayedBytes); START=$(date +%s%N)
# Loss in percent, for 100 packets in ten seconds.
LOSS=$(in_ns alice ping -q -c100 -i0.1 -W2 10.77.0.4 | sed -n 's/.* \([0-9.]*\)% packet loss.*/\1/p')
check "alice still reaches bob, and loses $LOSS% of 100 pings" awk -v l="${LOSS:-100}" 'BEGIN {exit !(l <= 3)}'
RATE=$(awk -v b=$(($(heart .relayedBytes) - FROM)) -v t=$(($(date +%s%N) - START)) 'BEGIN {printf "%.1f", b * 8000 / t}')
check "the heart passes on $RATE Mbit/s, and not 200" awk -v r="$RATE" 'BEGIN {exit !(r >= 9 && r <= 17)}'
check "it says what it dropped" [ "$(heart .relayRefusedBytes)" -gt 10000000 ]
START=$(date +%s)
member carol 5; member dave 6
check "two new machines find each other" wait_for 10 pings_to carol 10.77.0.6 relayed dave
check "in $(($(date +%s) - START)) s" [ $(($(date +%s) - START)) -le 20 ]
check "the flood goes on all the while" bash -c "kill -0 ${PIDS[-1]} && ! grep -q error '$STATE/flood' '$STATE/flood2'"
complete
