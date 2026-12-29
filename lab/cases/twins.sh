#!/bin/bash
# The disk of a machine is copied, and both run. The controller has to say so within a minute, with both places. A restart is not that, and once the copy has a
# key of its own, all is well.
LAB=${LAB:-twins}; . "$(dirname "$0")/../lib.sh"; trap finish EXIT
backbone
nat gw1 11; nat gw2 12; nat gw3 13
behind alice gw1 2; behind bob gw2 2; behind copy gw3 2
member alice 1; member bob 2
# A controller that is on the network itself hears from each member where it is. One that is not knows only that they come through a heart.
vein_in ctl join "$NET" >/dev/null; wait_for 10 has_asked ctl; vein_in ctl net approve "$NET" "$(address_of ctl)" >/dev/null
ALICE=$(address_of alice)
says() { vein_in "$1" status | tee /dev/stderr | grep "problem: Two machines use the key of .*$ALICE"; }
says_nothing() { ! vein_in "$1" status | grep "Two machines"; }
crash alice; cp -a "$STATE/alice" "$STATE/copy"; node alice --heart "$HEART"
wait_for 5 vein_in alice status
sleep 15
check "a restart is nothing to speak of" says_nothing ctl
START=$(seconds)
node copy --heart "$HEART"
wait_for 5 vein_in copy status
check "it is the same node" [ "$(address_of copy)" = "$ALICE" ]
check "the controller notices within a minute" wait_for 55 says ctl
echo "      $(since "$START") s after the copy was started"
check "and says where they are" wait_for 30 eval 'says ctl | grep "198.51.100.11:" | grep "198.51.100.13:"'
check "in the list of members too" eval 'vein_in ctl net members "$NET" --json | grep -o "\"usedTwice\":\[\"198.51.100.1[13]:[0-9]*\",\"198.51.100.1[13]:[0-9]*\"\]"'
check "and once in its log" [ "$(grep -c "Two machines use the key" "$STATE/ctl.log")" = 1 ]
check "neither has thrown its key away" [ "$(address_of alice)$(address_of copy)" = "$ALICE$ALICE" ]
check "the heart says nothing of strangers" eval 'says_nothing heart && ! grep "$ALICE" "$STATE/heart.log"'
crash copy; rm "$STATE/copy/identity"; node copy --heart "$HEART"
wait_for 5 vein_in copy status
check "without the file identity the copy is a machine of its own" [ "$(address_of copy)" != "$ALICE" ]
check "which asks to join" wait_for 15 has_asked copy
check "alice is well again" wait_for 15 in_ns bob ping -c1 -W1 10.77.0.1
complete
