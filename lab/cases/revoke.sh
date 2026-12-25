#!/bin/bash
# Removing a member: it loses the network at once, nobody listens to it, and it can come back as it was. And another machine gets the place of one
# whose key was stolen.
LAB=${LAB:-revok}; . "$(dirname "$0")/../lib.sh"; trap finish EXIT
backbone
nat gw1 11; nat gw2 12; nat gw3 13
behind alice gw1 2; behind bob gw2 2; behind carol gw3 2; behind dave gw2 3
member alice 1; member bob 2; member carol 3
pings() { in_ns "$1" ping -c2 -i0.2 -W1 "$2"; }
has_interface() { in_ns "$1" ip link show vein0; }
identity_of() { in_ns "$1" ip -o addr show dev vein0 | awk '{print $4}' | sort | xargs; in_ns "$1" cat /sys/class/net/vein0/address; }
ALICE=$(address_of alice)
check "alice and bob talk" pings bob 10.77.0.1
check "directly" wait_for 10 path_is bob alice direct
BEFORE=$(identity_of alice)
background others bob ping -D -i0.1 10.77.0.3
OTHERS=$LAST_PID
background ping bob ping -D -i0.05 10.77.0.1
sleep 1

waits() { grep -cF "network $NET: waiting for approval. Whoever runs it has to let $ALICE in" "$STATE/alice.log"; }
WAITS=$(waits)
START=$(seconds)
check "the controller removes alice" vein_in ctl net deny "$NET" "$ALICE"
check "her interface goes away" wait_for 3 fails has_interface alice
echo "      $(since "$START") s after the command"
refute "bob cannot reach her" pings bob 10.77.0.1
tr -d '[]' <"$STATE/ping" | awk -v start="$START" '/ time=/ { last = $1 } END { printf "      her last reply came %.2f s after the command\n", (last > start ? last - start : 0); exit !(last - start < 1) }' >"$STATE/timing"
check "she went quiet in under a second" [ $? = 0 ]
cat "$STATE/timing"
listed() { local want=$1; shift; vein_in "$@" >"$STATE/list" || return 1; grep "$want" "$STATE/list"; }
check "bob still answers" listed ADDRESS bob peers
refute "bob no longer lists her as a peer" listed "$ALICE" bob peers
check "she is told why" listed 'waiting for authorization' alice networks
check "and her log says it once more, with the address to let in" [ "$(waits)" = $((WAITS + 1)) ]
crash alice; node alice --heart "$HEART"
wait_for 5 vein_in alice status
sleep 3
refute "restarting does not bring the network back" has_interface alice

START=$(seconds)
check "the controller lets her in again, naming no address" vein_in ctl net allow "$NET" "$ALICE"
check "bob reaches her at the old address" wait_for 10 in_ns bob ping -c1 -W1 10.77.0.1
echo "      $(since "$START") s after the command"
check "with the same IPv4, IPv6 and MAC" [ "$BEFORE" = "$(identity_of alice)" ]
check "directly again" wait_for 10 path_is bob alice direct
kill -INT "$OTHERS"; wait "$OTHERS"
check "bob and carol lost nothing meanwhile" unbroken "$STATE/others"
sed 's/^/      /' "$STATE/last"

# Carol's key was stolen. Dave is her new computer.
CAROL=$(address_of carol); DAVE=$(address_of dave)
vein_in ctl net bridge "$NET" "$CAROL" on >/dev/null
node dave --heart "$HEART"
wait_for 5 vein_in dave status
vein_in dave join "$NET" >/dev/null
check "dave asks to join" wait_for 10 has_asked dave
START=$(seconds)
check "he gets carol's place in one step" vein_in ctl net replace "$NET" "$CAROL" "$DAVE"
check "with her address" wait_for 10 has_addresses dave 3
check "her name and her right to bridge" eval 'vein_in ctl net members "$NET" | grep "$DAVE" | grep "carol .* 10.77.0.3 .*yes  *yes"'
check "her old key loses the network" wait_for 5 fails has_interface carol
echo "      $(since "$START") s after the command"
# Bob has just talked to carol, so his system remembers her MAC for this address. It takes a while to ask again, and then his node answers with dave's.
check "bob reaches dave there" wait_for 60 in_ns bob ping -c1 -W1 10.77.0.3
echo "      $(since "$START") s after the command"
check "she stays out after a restart" eval 'crash carol; node carol --heart "$HEART"; sleep 4; ! has_interface carol && vein_in carol networks | grep denied'

# This time alice cannot hear the controller, so she still believes she is a member.
strand gw1
check "the controller removes her while she cannot hear it" vein_in ctl net deny "$NET" "$ALICE"
sleep 1
check "she still has the interface" has_interface alice
refute "nobody answers her" pings alice 10.77.0.2
refute "and nobody reaches her" pings dave 10.77.0.1
complete
