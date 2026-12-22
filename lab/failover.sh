#!/bin/bash
# Things that die and move: the root under a direct and under a relayed pair, a member, and a member's network.
LAB=${LAB:-fail}; . "$(dirname "$0")/lib.sh"; trap finish EXIT
backbone
nat gw1 11; nat gw2 12; nat gw3 13; nat gw4 14 symmetric; nat gw5 15 symmetric
behind alice gw1 2; behind bob gw2 2; behind carol gw4 2; behind dave gw5 2
member alice 1; member bob 2; member carol 3; member dave 4
check "alice and bob are direct" wait_for 10 pings_to alice 10.77.0.2 direct bob
check "carol and dave are relayed" wait_for 10 pings_to carol 10.77.0.4 relayed dave

# Pings that run until told to stop. `ping -D` prints the time of every answer.
start_ping() { background "$1-$2" "$1" ping -D -i0.1 "$3"; eval "PING_$1=$LAST_PID"; } # FROM TO ADDRESS
stop_ping() { local p; eval "p=\$PING_$1"; kill -INT "$p"; wait "$p"; }
answered_since() { tr -d '[]' <"$STATE/$1" | awk -v t="$2" '/ time=/ && $1 > t { found = 1 } END { exit !found }'; } # FILE TIME

start_ping alice bob 10.77.0.2
start_ping carol dave 10.77.0.4
sleep 0.5
KILLED=$(seconds)
crash root
sleep 3
refute "without the root, carol cannot reach dave" answered_since carol-dave "$(awk -v t="$KILLED" 'BEGIN { printf "%.2f", t + 0.5 }')"
BACK=$(seconds)
node root --serve-root
check "with the root back, carol reaches dave again" wait_for 25 answered_since carol-dave "$BACK"
echo "      $(since "$BACK") s after the root returned"
stop_ping carol
stop_ping alice
grep 'packet loss' "$STATE/alice-bob" | sed 's/^/      alice and bob, all along: /'
check "alice and bob lost nothing" grep -q ' 0% packet loss' "$STATE/alice-bob"
check "and are still direct" path_is alice bob direct

# Both at once, to save time: they are different pairs.
start_ping alice bob 10.77.0.2
start_ping carol dave 10.77.0.4
sleep 0.5
START=$(seconds)
crash dave
node dave --root "$ROOT"
move alice gw3 2
MOVED=$(seconds)
check "dave restarts, and carol reaches him again" wait_for 25 answered_since carol-dave "$MOVED"
echo "      silent for $(longest_gap "$STATE/carol-dave" "$START") s"
check "alice moves behind another gateway, and still reaches bob" wait_for 25 answered_since alice-bob "$MOVED"
echo "      silent for $(longest_gap "$STATE/alice-bob" "$START") s"
check "directly, before long" wait_for 15 path_is alice bob direct
echo "      $(since "$MOVED") s after she moved"
complete
