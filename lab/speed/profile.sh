#!/bin/bash
# Where the processor time of a node goes while a file crosses it: for the one that sends, the one that receives, and the heart between two
# others. It builds the program again, with the names of functions in it, from what lab/build.sh left. It needs perf, and gets it with apt if there
# is none.
if [ -z "${VEIN:-}" ]; then VEIN=/root/vein-named; (cd /root/vein-src && blood build veind.main --symbols -o $VEIN >/dev/null) || exit 1; fi
LAB=${LAB:-prof}; . "$(dirname "$0")/../lib.sh"; trap finish EXIT
SECS=${SECS:-4} TOP=${TOP:-14}
command -v perf >/dev/null || { apt-get update && apt-get install -y --no-install-recommends linux-perf; } >/dev/null 2>&1 || { echo "there is no perf" >&2; exit 1; }
internet; public heart 1; public alice 3; public bob 4; public carol 5
in_ns carol iptables -A OUTPUT -d 198.51.100.4 -j DROP; in_ns carol iptables -A INPUT -s 198.51.100.4 -j DROP
HEART="$(key_of heart)@198.51.100.1:9797"
node heart --serve-heart; wait_for 5 vein_in heart status
NET=$(vein_in heart net new lab "$RANGE" open)
address_in() { in_ns "$1" ip -4 -o addr show dev vein0 up | awk '{sub("/.*", "", $4); print $4}' | grep .; }
for n in alice bob carol; do node $n --heart "$HEART"; wait_for 5 vein_in $n status; vein_in $n join "$NET" >/dev/null; done
for n in alice bob carol; do wait_for 20 address_in $n; done
BOB=$(address_in bob)
check "alice is direct" wait_for 20 pings_to alice "$BOB" direct bob
check "carol needs the heart" wait_for 20 pings_to carol "$BOB" relayed bob
in_ns bob iperf3 -s -D >/dev/null
look() { # WHAT NODE FROM: the node while FROM sends to bob
  local pid tick; eval "pid=\$PID_$2"
  in_ns "$3" iperf3 -c "$BOB" -t $((SECS + 1)) -J >"$STATE/iperf" & local load=$!
  sleep 0.5
  perf record -q -F 2000 -g -e cpu-clock -p "$pid" -o "$STATE/perf" -- sleep "$SECS" 2>/dev/null
  wait $load
  echo "--- $1, at $(jq '.end.sum_received.bits_per_second / 1e6 | floor' "$STATE/iperf") Mbit/s"
  perf script -i "$STATE/perf" -F ip,sym 2>/dev/null | awk -v top="$TOP" '
    function done() { if (!depth) return; all++; if (call) sys[call]++; else own[first]++; depth = 0; call = "" }
    NF == 0 { done(); next }
    { name = $2; sub(/\$[0-9a-f]+$/, "", name); sub(/^blood\$/, "", name); if (!depth++) first = name
      if (match(name, /sys_(read|write|sendmmsg|recvmmsg|sendto|recvfrom|epoll_wait|epoll_pwait|clock_gettime)$/)) call = substr(name, RSTART + 4) }
    END { done(); for (c in sys) printf "%5.1f%%  in the system, for %s\n", 100 * sys[c] / all, c | "sort -rn"; close("sort -rn")
          print "       in the program:"; for (f in own) printf "%5.1f%%  %s\n", 100 * own[f] / all, f | ("sort -rn | head -" top) }'
  # Counting calls slows the node, and does not change how many it needs for a packet.
  in_ns "$3" iperf3 -c "$BOB" -t 3 -J >"$STATE/iperf" & load=$!; sleep 0.5
  timeout -s INT 2 strace -f -c -p "$pid" -o "$STATE/calls" 2>/dev/null; wait $load
  awk '$4 ~ /^[0-9]+$/ && $4 > 500 {printf "%s %d  ", $NF, $4} END {print ""}' "$STATE/calls" | sed 's/^/       calls in 2 s: /'
}
look "alice sends" alice alice
look "bob receives" bob alice
look "the heart passes on" heart carol
complete
