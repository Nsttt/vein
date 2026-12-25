#!/bin/bash
# One machine asks to join an open network 2000 times, with new keys each time. Everybody finds the controller through the heart, so
# the controller sees the address of nobody. Others have to get in and keep their connections meanwhile. All of it stays in here.
LAB=${LAB:-crowd}; . "$(dirname "$0")/../lib.sh"; trap finish EXIT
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

echo "--- From five addresses"
RUSH=$(vein_in ctl net new rush 10.81.0.0/22 open)
rush() { vein_in ctl net list --json | jq -r ".[] | select(.id == \"$RUSH\") | $1"; }
# Each of five machines asks often enough to fill its share. The heart says where 30 of them a second are.
flood() { # COUNT RATE FILE
  local p=() a
  for a in 1 2 3 4 5; do in_ns "crowd$a" "$CROWD" "${HEART%@*}" 198.51.100.1:9797 "$RUSH" "$1" "$2" >"$STATE/$3$a" 2>&1 & p+=($!); done
  PIDS+=("${p[@]}"); wait "${p[@]}"
}
for a in 1 2 3 4 5; do public crowd$a $((40 + a)); done
public grace 50; public henry 51
node grace --heart "$HEART"; node henry --heart "$HEART"
wait_for 5 vein_in grace status; wait_for 5 vein_in henry status
check "it is off unless the operator wants it" [ "$(vein_in ctl net rush "$RUSH")" = off ]
says_price() { vein_in ctl net rush "$RUSH" on | grep -F "Honest newcomers wait too."; }
check "and says what it costs when it is turned on" says_price
vein_in grace join "$RUSH" >/dev/null
rush_up() { in_ns "$1" ip -4 addr show 2>/dev/null | grep -q 'inet 10.81.'; }
check "grace gets in by asking" wait_for 10 rush_up grace
flood 160 16 rush
check "five addresses have asked 800 times" [ "$(cat "$STATE"/rush? | grep -c '^160 asked')" = 5 ]
IN=$(rush .authorizedMembers)
check "the network has kept half of its places: $IN are taken" [ "$IN" -ge 505 -a "$IN" -le 515 ]
check "and has begun to ask for approval within the last two minutes" [ "$(rush 'now - .approvalSince / 1000 | . >= -1 and . < 120')" = true ]
says_rush() { vein_in ctl net members "$RUSH" | grep -F "began to ask for approval by itself"; }
check "vein net members says it" says_rush
says_problem() { vein_in ctl status | grep -F "($RUSH) has asked for approval by itself since"; }
check "and vein status too" says_problem
vein_in ctl net expect "$RUSH" "$(address_of henry)" henry >/dev/null
vein_in henry join "$RUSH" >/dev/null
check "a machine that the operator expects gets in" wait_for 10 rush_up henry
RUSH_HENRY=$(vein_in ctl net members "$RUSH" --json | jq -r ".[] | select(.address == \"$(address_of henry)\") | .ipAssignments[0]")
check "and grace, who was in before, reaches it" wait_for 10 in_ns grace ping -c1 -W1 "$RUSH_HENRY"
vein_in frank join "$RUSH" >/dev/null
sleep 3
refute "an honest newcomer has to wait" rush_up frank
SINCE=$(rush .approvalSince)
kill "$PID_ctl"; wait "$PID_ctl"
node ctl --heart "$HEART"
wait_for 5 vein_in ctl status
check "a restart of the controller ends nothing" [ "$(rush .approvalSince)" = "$SINCE" ]
check "the operator says that it is over" vein_in ctl net rush "$RUSH" over
check "and frank gets in" wait_for 70 rush_up frank
check "with nothing to say any more" [ "$(rush .approvalSince)" = 0 ]
check "with the setting off" vein_in ctl net rush "$RUSH" off
flood 150 15 full
check "five addresses take every place: $(rush .authorizedMembers)" [ "$(rush .authorizedMembers)" -ge 1020 ]
check "and nobody is asked for approval" [ "$(rush .approvalSince)" = 0 ]
complete
