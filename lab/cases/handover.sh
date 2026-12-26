#!/bin/bash
# The key of the controller is stolen. A member takes the network over with the handover key, which was never on the controller. The others follow without
# joining again, also one that was off. Then the thief runs the old controller, and nobody listens. A new machine joins with the new invite.
LAB=${LAB:-hando}; . "$(dirname "$0")/../lib.sh"; trap finish EXIT
backbone
nat gw1 11; nat gw2 12; nat gw3 13; nat gw4 14; nat gw5 15
behind alice gw1 2; behind bob gw2 2; behind carol gw3 2; behind dave gw4 2; behind erin gw5 2
# So that alice can write an invite, and dave and erin can use it.
mkdir -p "$STATE/list"
(cd "$STATE/list" && "$VEIN" --dir "$STATE/heart" artery init --aorta 198.51.100.1:9797 && "$VEIN" --dir "$STATE/heart" artery sign aorta.json) >/dev/null
for m in alice dave erin; do mkdir -p -m 700 "$STATE/$m"; cp "$STATE/list/aorta" "$STATE/$m/aorta"; done
member alice 1; member bob 2; member carol 3
ALICE=$(address_of alice); CTL=$(address_of ctl)
controller_is() { vein_in "$1" networks --json | grep -o '"controller":"[0-9a-z]*"' | grep -q "\"$2\""; } # NAME ADDRESS

says() { vein_in "$@" 2>&1; }
check "without a handover key the controller says what that means" eval 'says ctl net handover lab | grep "every machine has to join a new network"'
check "alice cannot take over what names no key" eval 'says alice net take "$NET" | grep "no handover key"'
# Another machine, which runs no node and never meets the controller.
mkdir -p "$STATE/owner"
owner() { (cd "$STATE/owner" && "$VEIN" --dir "$STATE/owner/none" "$@"); }
check "the owner makes one" owner handover init
KEY=$(sed -n 's/.*net handover NETWORK //p' "$STATE/last")
check "in a file that only they can read" [ "$(stat -c %a "$STATE/owner/handover.json")" = 600 ]
bent() { local at=$((${#1} - 20)); local c=${1:at:1}; [ "$c" = x ] && c=y || c=x; echo "${1:0:at}$c${1:at+1}"; }
refute "a wrong letter in it is noticed" vein_in ctl net handover lab "$(bent "$KEY")"
check "the controller names it" vein_in ctl net handover lab "$KEY"
refute "and no other one after that" eval 'rm -rf "$STATE/other"; mkdir "$STATE/other"; cd "$STATE/other"; vein_in ctl net handover lab "$("$VEIN" handover init | sed -n "s/.*net handover NETWORK //p")"'
cd / || exit 1
newest() { [ "$(network_says "$1" netconfRevision)" = "$(vein_in ctl net list --json | grep -o '"revision":[0-9]*' | cut -d: -f2)" ]; }
for m in alice bob carol; do check "$m has heard of it" wait_for 10 newest $m; done

cp -a "$STATE/ctl" "$STATE/loot"
crash carol
background others bob ping -D -i0.1 10.77.0.1
OTHERS=$LAST_PID
sleep 1
check "alice asks for a signature" vein_in alice net take "$NET"
ASK=$(sed -n 's/.*handover sign handover.json //p' "$STATE/last")
check "the owner signs" owner handover sign handover.json "$ASK"
SIGNED=$(sed -n 's/.*net take //p' "$STATE/last")
refute "for alice and not for bob" vein_in bob net take "$SIGNED"
START=$(seconds)
check "alice takes over" vein_in alice net take "$SIGNED"
check "bob follows" wait_for 10 controller_is bob "$ALICE"
echo "      $(since "$START") s after the command"
check "the old controller has stopped" wait_for 10 eval '! vein_in ctl net list | grep "$NET"'
# Bob asks alice for the config a moment after he has changed over.
START=$(seconds)
check "carol is the only one who is missing" wait_for 5 eval 'vein_in alice net members "$NET" | grep "has not followed" | tee "$STATE/left" && [ "$(wc -l <"$STATE/left")" = 1 ] && grep "$(address_of carol)" "$STATE/left"'
echo "      $(since "$START") s later"
START=$(seconds)
node carol --heart "$HEART"
check "she follows when she is back, and joins nothing" wait_for 65 controller_is carol "$ALICE"
echo "      $(since "$START") s after her start"
check "she reaches bob at the old address" wait_for 15 in_ns carol ping -c1 -W1 10.77.0.2
check "nobody is missing any more" wait_for 10 eval '! vein_in alice net members "$NET" | grep "has not followed"'

# The thief has the state of the old controller from before, and its place.
crash ctl; rm -rf "$STATE/ctl"; mv "$STATE/loot" "$STATE/ctl"
node ctl --heart "$HEART"
wait_for 5 vein_in ctl status
check "the thief has the network" eval 'vein_in ctl net list | grep "$NET"'
check "puts bob out, and names the network anew" eval 'vein_in ctl net deny "$NET" "$(address_of bob)" && vein_in ctl net broadcast "$NET" off'
crash bob; node bob --heart "$HEART"
wait_for 5 vein_in bob status
sleep 8
check "bob has started again and does not care" eval 'controller_is bob "$ALICE" && has_addresses bob 2'
check "nor does carol" controller_is carol "$ALICE"
kill -INT "$OTHERS"; wait "$OTHERS"
REVISION=$(network_says carol netconfRevision)
crash alice; node alice --heart "$HEART"
wait_for 5 vein_in alice status
check "alice still controls it after a restart" vein_in alice net broadcast "$NET" off
follows() { [ "$(network_says carol netconfRevision)" -gt "$REVISION" ]; }
check "and carol hears what she changes" wait_for 15 follows

INVITE=$(vein_in alice net invite "$NET")
check "her invite says who controls the network" eval '[[ $INVITE == vein2/$NET/aorta/*/"$(key_of alice)"/ ]]'
node dave
wait_for 5 vein_in dave status
check "dave joins with it" vein_in dave join "$INVITE"
asks() { vein_in alice net members "$NET" | grep -q "$(address_of dave)"; }
check "and asks alice" wait_for 15 asks
vein_in alice net allow "$NET" "$(address_of dave)" 10.77.0.4 >/dev/null
check "he reaches bob" wait_for 15 in_ns dave ping -c1 -W1 10.77.0.2
SECRET=$(vein_in alice net invite "$NET" once 2>/dev/null)
check "a secret invite of hers says it too" eval '[[ $SECRET == vein2-secret/$NET/*/aorta/*/"$(key_of alice)"/ ]]'
node erin; wait_for 5 vein_in erin status
check "erin is in with it, without a click" vein_in erin join "$SECRET"
check "and reaches bob" wait_for 15 in_ns erin ping -c1 -W1 10.77.0.2
refute "an invite with another controller does not take bob away" vein_in bob join "${INVITE/$(key_of alice)/$(key_of ctl)}"
check "so he stays with alice" controller_is bob "$ALICE"
complete
