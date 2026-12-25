#!/bin/bash
# Moves a network to another range while two members ping each other over IPv6. Then to a range that is the LAN of one of
# them, and away from it again.
LAB=${LAB:-subnt}; . "$(dirname "$0")/../lib.sh"; trap finish EXIT
ctl() { vein_in ctl net "$@"; }
# The plan for RANGE is the last word of what the preview prints.
plan_for() { ctl subnet lab "$1" | awk 'END { print $NF }'; }
move_to() { ctl subnet lab "$1" "$(plan_for "$1")" && RANGE=$1; }
says() { local want=$1; shift; "$@" 2>&1 | tee /dev/stderr | grep -qF -- "$want"; }
v4_of() { in_ns "$1" ip -4 -o addr show dev vein0 | awk '{ print $4 }'; }
only_has() { [ "$(v4_of "$1")" = "$2" ]; }                             # one address, and this one
routes_of() { in_ns "$1" ip -4 route show table all dev vein0; }
nothing_of() { ! { v4_of "$1"; routes_of "$1"; } | grep -F "$2"; }      # MACHINE START-OF-ADDRESS
direct_at() { vein_in "$1" peers | grep "$(address_of "$2")" | grep -q "direct $3:"; }
talks_at() { in_ns "$1" ping -c1 -W1 "$(v6_of "$2")" && direct_at "$1" "$2" "$3"; }
# Pings over IPv6 until stop_ping, and keeps each answer in $STATE/FROM-TO.
start_ping() { background "$1-$2" "$1" ping -i0.05 "$(v6_of "$2")"; eval "PING_$1=$LAST_PID"; }
stop_ping() { local p; eval "p=\$PING_$1"; kill -INT "$p"; wait "$p"; }
relays() { grep -c "$(address_of "$2") is relayed" "$STATE/$1.log"; }

backbone
nat gw1 11; nat gw2 12
behind alice gw1 2; behind bob gw1 3; behind carol gw2 5
member alice 2; member bob 9; member carol 5
ctl route lab add 172.20.0.0/16 via 10.77.0.9 >/dev/null
printf '%s\n' 'drop tcp from 10.77.0.2/32 dport 23' 'accept from 10.77.0.0/24' >"$STATE/rules"
ctl rules lab "$STATE/rules" >/dev/null
check "alice has the route through bob" wait_for 5 eval 'routes_of alice | grep -q "172.20.0.0/16 via 10.77.0.9"'
check "alice reaches bob on the LAN" wait_for 20 talks_at alice bob 192.168.11.3
check "and carol through her router" wait_for 20 talks_at alice carol 198.51.100.12

# What is refused changes nothing.
before=$(network_says alice netconfRevision)
check "a range that is too small is refused with the reason" says "10.9.8.0/30 is too small: it has room for 2 machines, and 3 have an address" ctl subnet lab 10.9.8.0/30
check "also when somebody sends it without a look" says "too small" ctl subnet lab 10.9.8.0/30 x
check "an address that does not fit is named" says "bob has 10.77.0.9, and the last part of that does not fit into 10.9.8.0/29" ctl subnet lab 10.9.8.0/29
check "the preview has the member" says "10.9.8.9" ctl subnet lab 10.9.8.0/24
check "the preview has the route" says "172.20.0.0/16 via 10.9.8.9" ctl subnet lab 10.9.8.0/24
check "the preview has the rule" says "drop tcp from 10.9.8.2/32 dport 23" ctl subnet lab 10.9.8.0/24
old=$(plan_for 10.9.8.0/24)
ctl about lab "a note" >/dev/null; ctl name lab "$(address_of carol)" caroline >/dev/null
check "a plan from before another change is refused" says "has changed since" ctl subnet lab 10.9.8.0/24 "$old"
sleep 1
check "nobody has moved" eval 'only_has alice 10.77.0.2/24 && only_has bob 10.77.0.9/24 && only_has carol 10.77.0.5/24'

# The move. Pings go over IPv6 all the time, on the LAN and through two routers.
start_ping alice bob; start_ping carol alice
sleep 1
before=$(network_says alice netconfRevision); at=$(network_says bob netconfRevision)
start=$(seconds)
check "the network moves" move_to 10.9.8.0/24
check "alice has her new address and no other" wait_for 5 only_has alice 10.9.8.2/24
check "bob has his" wait_for 5 only_has bob 10.9.8.9/24
check "carol has hers" wait_for 5 only_has carol 10.9.8.5/24
echo "      all of them after $(since "$start") s"
sleep 2
stop_ping alice; stop_ping carol
check "no ping was lost on the LAN" unbroken "$STATE/alice-bob"
check "nor through the routers" unbroken "$STATE/carol-alice"
check "all of them are at one new revision" eval '[ "$before" = "$at" ] && [ "$(network_says alice netconfRevision)" -gt "$before" ] && [ "$(network_says alice netconfRevision)" = "$(network_says bob netconfRevision)" ] && [ "$(network_says bob netconfRevision)" = "$(network_says carol netconfRevision)" ]'
for n in alice bob carol; do check "nothing of the old range is left at $n" nothing_of $n 10.77.0.; done
check "the route goes through bob's new address" wait_for 5 eval 'routes_of alice | grep -q "172.20.0.0/16 via 10.9.8.9"'
check "the new addresses answer" in_ns alice ping -c3 -i0.2 -W1 10.9.8.9
refute "the old ones do not" in_ns alice ping -c2 -i0.2 -W1 10.77.0.9
check "a member that joins now gets an address in the new range" eval 'ctl expect lab 0123456789abcdef && ctl members lab | grep 0123456789abcdef | grep -q " 10.9.8.1 "'

# Now to the range of the LAN that alice and bob are on. They cannot use it, and keep their paths. Carol can.
aliced=$(relays alice bob); bobbed=$(relays bob alice)
start_ping alice bob; start_ping carol alice
sleep 1
check "the network moves to the range of their LAN" move_to 192.168.11.0/24
check "carol has her address in it" wait_for 5 only_has carol 192.168.11.5/24
check "alice has none, since the range is that of her LAN" wait_for 5 only_has alice ""
check "nor has bob" wait_for 5 only_has bob ""
sleep 2
stop_ping alice; stop_ping carol
check "no ping was lost on the LAN" unbroken "$STATE/alice-bob"
check "nor from carol" unbroken "$STATE/carol-alice"
check "alice is still direct on the LAN" talks_at alice bob 192.168.11.3
check "and so is bob" talks_at bob alice 192.168.11.2
check "neither was relayed for a moment" eval '[ "$(relays alice bob)" = "$aliced" ] && [ "$(relays bob alice)" = "$bobbed" ]'

# And away from it, to a wider range.
start_ping alice bob
sleep 1
check "the network moves away again" move_to 10.40.0.0/16
check "alice has an address again" wait_for 5 only_has alice 10.40.0.2/16
check "and bob" wait_for 5 only_has bob 10.40.0.9/16
check "carol has the new one and no other" wait_for 5 only_has carol 10.40.0.5/16
sleep 1
stop_ping alice
check "no ping was lost" unbroken "$STATE/alice-bob"
check "they are still direct on the LAN" talks_at alice bob 192.168.11.3
check "and never were relayed" eval '[ "$(relays alice bob)" = "$aliced" ] && [ "$(relays bob alice)" = "$bobbed" ]'
check "alice reaches bob's new address" in_ns alice ping -c3 -i0.2 -W1 10.40.0.9

# A member that was off hears of it when it comes back, and the controller remembers.
crash bob; crash ctl
node ctl --heart "$HEART"; wait_for 5 vein_in ctl status
check "the controller has the range after a crash" says 10.40.0.0/16 ctl list
check "the network moves while bob is off" move_to 10.41.0.0/16
node bob --heart "$HEART"
check "bob gets the new address when he comes back" wait_for 20 only_has bob 10.41.0.9/16
complete
