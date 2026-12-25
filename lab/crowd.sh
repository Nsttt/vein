#!/bin/bash
# One machine asks to join an open network 2000 times, with new keys each time. Everybody finds the controller through the heart, so
# the controller sees the address of nobody. Others have to get in and keep their connections meanwhile. All of it stays in here.
LAB=${LAB:-crowd}; . "$(dirname "$0")/lib.sh"; trap finish EXIT
CROWD=${CROWD:-/root/vein-crowd}
backbone
NET=$(vein_in ctl net new open 10.80.0.0/22 open)
hosted() { vein_in ctl net list --json | jq ".[] | select(.id == \"$NET\") | $1"; }
members() { vein_in ctl net members "$NET" --json | jq -r "$1"; }
in_since() { [ "$(members "map(select(.address == \"$(address_of "$1")\" and .authorized)) | length")" = 1 ]; }
places() { [ "$(hosted .authorizedMembers)" = "$1" ]; }
v4_of() { members ".[] | select(.address == \"$(address_of "$1")\") | .ipAssignments[0]"; }
guest() { node "$1" --heart "$HEART"; wait_for 5 vein_in "$1" status; vein_in "$1" join "$NET" >/dev/null; }
is_up() { in_ns "$1" ip -4 addr show dev vein0 up 2>/dev/null | grep -q 'inet 10.80.'; }
i=11
for m in alice bob carol dave eve mallory frank; do public $m $i; i=$((i + 1)); done
check "a new open network keeps a silent stranger for 30 days" [ "$(vein_in ctl net strangers "$NET")" = 30d ]
for m in alice bob dave eve mallory; do guest $m; done
for m in alice bob dave eve mallory; do check "$m gets in by asking" wait_for 10 is_up $m; done
vein_in ctl net name "$NET" "$(address_of dave)" dave >/dev/null
vein_in ctl net deny "$NET" "$(address_of mallory)" >/dev/null
BOB=$(v4_of bob); EVE=$(v4_of eve)
check "alice reaches bob" wait_for 10 in_ns alice ping -c1 -W1 "$BOB"
background pings alice ping -D -i0.2 "$BOB"
PINGS=$LAST_PID
sleep 1

echo "--- The crowd"
# Every revision that members are told of, as the controller has them.
( while :; do hosted .revision; sleep 0.1; done ) >"$STATE/revisions" 2>/dev/null &
PIDS+=($!)
START=$(date +%s)
public crowd 30
background crowd crowd "$CROWD" "${HEART%@*}" 198.51.100.1:9797 "$NET" 2000 85
FLOOD=$LAST_PID
sleep 10
TEN=$(sort -u "$STATE/revisions" | wc -l)
check "850 joins in ten seconds make $TEN revisions, counting the first" [ "$TEN" -ge 2 -a "$TEN" -le 6 ]
BEFORE=$(date +%s)
guest carol
check "a real member gets in meanwhile" wait_for 20 is_up carol
check "in $(($(date +%s) - BEFORE)) s, while the crowd is still coming" kill -0 "$FLOOD"
check "and reaches bob" wait_for 10 in_ns carol ping -c1 -W1 "$BOB"
wait "$FLOOD"; sleep 1
echo "      $(cat "$STATE/crowd"), in $(($(date +%s) - START)) s"
check "2000 have asked" grep -q '^2000 asked' "$STATE/crowd"
STRANGERS=$(hosted .authorizedMembers)
check "a quarter of the network is all that they have: $STRANGERS places are taken" [ "$STRANGERS" -ge 250 -a "$STRANGERS" -le 260 ]
# The heart says where 300 of them are at once, and then 30 a second. The others still wait to hear that, and are not refused.
AWAY=$(hosted .turnedAway)
check "the operator sees that $AWAY of them were turned away" [ "$AWAY" -ge 500 -a "$AWAY" -le 1750 ]
check "that one share is full, and that this was within the last minute" [ "$(hosted '.fullShares == 1 and (now - .lastTurnedAway / 1000 | . >= -1 and . < 60)')" = true ]
says_away() { vein_in ctl net members "$NET" | grep -F "$AWAY machines were turned away since this node started"; }
check "and vein net members says it too" says_away
ALL=$(sort -u "$STATE/revisions" | wc -l)
check "all of it was $ALL revisions" [ "$ALL" -le 15 ]
kill -INT "$PINGS"; wait "$PINGS"
check "alice and bob have not lost a ping" unbroken "$STATE/pings"

echo "--- Gone, and back"
crash eve; crash dave
kill "$PID_ctl"; wait "$PID_ctl"
# Nobody can wait for a day here. So the time that the controller has listened becomes a day longer, and three were heard just now.
FILE=$STATE/ctl/hosted/$NET.json
check "a clean stop saves who was heard" jq -e '.awake > 20 and ([.applicants[] | select(.stranger)] | length) > 250' "$FILE"
for m in alice bob carol; do key_of $m; done | jq -R . | jq -s . >"$STATE/here"
jq -c --slurpfile here "$STATE/here" '.awake += 90000 | .applicants |= map(if (.key | IN($here[0][])) then .heard += 90000 else . end)' "$FILE" >"$FILE.new" && cat "$FILE.new" >"$FILE" && rm "$FILE.new"
node ctl --heart "$HEART"
wait_for 5 vein_in ctl status
sleep 4
check "a restart drops nobody by itself, with 30 days" [ "$(hosted .authorizedMembers)" = "$STRANGERS" ]
check "a day is enough from now on" vein_in ctl net strangers "$NET" 24h
check "the crowd and eve leave their places" wait_for 10 places 4
for m in alice bob carol; do check "$m is still in" in_since $m; done
check "dave is off, and has a name, so it stays" in_since dave
refute "eve has no place any more" in_since eve
guest frank
check "somebody else gets in" wait_for 10 is_up frank
check "and has the address that eve had" [ "$(v4_of frank)" = "$EVE" ]
node eve --heart "$HEART"
check "eve comes back by itself" wait_for 20 in_since eve
check "with another address" wait_for 10 in_ns eve ping -c1 -W1 "$BOB"
refute "not the one it had" [ "$(v4_of eve)" = "$EVE" ]
refute "mallory was put out, and still is" in_since mallory
check "nor is it forgotten" [ "$(members "map(select(.address == \"$(address_of mallory)\")) | length")" = 1 ]
check "alice still reaches bob" in_ns alice ping -c2 -i0.2 -W2 "$BOB"
complete
