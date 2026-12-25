#!/bin/bash
# What idle clients cost a heart: processor, memory and packets, for COUNT of them (10000), measured over 30 seconds. In about a minute and a half.
# This measures, so it does not run beside others.
LAB=${LAB:-many}; . "$(dirname "$0")/../lib.sh"; trap finish EXIT
MANY=${MANY:-/root/vein-many} COUNT=${COUNT:-10000} SPAN=30
ulimit -n $((COUNT + 200)) || exit 1
internet; public heart 1; public crowd 30
# All of 10.9.0.0/16 is one machine, and each client has an address of its own there.
in_ns crowd ip route add local 10.9.0.0/16 dev lo
in_ns heart ip route add 10.9.0.0/16 via 198.51.100.30
mkdir -p -m 700 "$STATE/heart"; echo "{\"maxClients\": $((COUNT > 4096 ? COUNT : 4096))}" >"$STATE/heart/vein.conf"
KEY=$(key_of heart)
node heart --serve-heart
wait_for 5 vein_in heart status
says() { vein_in heart status --json | jq "$1"; }
# Its time on a processor in hundredths of a second, its memory in kB, and packets and bytes in and out.
now() { local s=/proc/$PID_heart/stat n=/sys/class/net/eth0/statistics; echo $(($(cut -d' ' -f14 $s) + $(cut -d' ' -f15 $s))) "$(awk '/^VmRSS/ {print $2}' /proc/$PID_heart/status)" $(in_ns heart cat $n/rx_packets $n/tx_packets $n/rx_bytes $n/tx_bytes); }
span() { # SECONDS NAME, prints what happened in that time
  local a b; a=($(now)); sleep "$1"; b=($(now))
  awk -v n="$2" -v t="$1" -v c=$((b[0] - a[0])) -v m="${b[1]}" -v ri=$((b[2] - a[2])) -v to=$((b[3] - a[3])) -v rb=$((b[4] - a[4])) -v tb=$((b[5] - a[5])) 'BEGIN {
    printf "      %s: %.1f%% of a processor, %.1f MB of memory, %.0f packets/s in and %.0f out, %.0f and %.0f kbit/s\n", n, c / t, m / 1000, ri / t, to / t, rb * 8 / t / 1000, tb * 8 / t / 1000 }'
}
span 5 "nobody there"
background many crowd "$MANY" "$KEY" 198.51.100.1:9797 "$COUNT" 20 $((SPAN + 12)); P=$LAST_PID
A=($(now))
check "$COUNT machines come within half a minute" wait_for 40 grep -q ready "$STATE/many"
B=($(now)); echo "      while they came the heart used $(((B[0] - A[0]) / 100)).$(((B[0] - A[0]) % 100 / 10)) s of a processor"
sleep 3
check "all of them have a place" eval '[ "$(says .clients)" = "$COUNT" ] && [ "$(says .pushedOut)" = 0 ]'
span $SPAN "$COUNT clients"
START=$(date +%s%N); vein_in heart status | grep "^heart"; echo "      asked and answered in $((($(date +%s%N) - START) / 1000000)) ms"
wait $P
check "and all still have it at the end: $(tail -1 "$STATE/many")" grep -qx "$COUNT of $COUNT have a heart that answers" "$STATE/many"
sleep 1
complete
