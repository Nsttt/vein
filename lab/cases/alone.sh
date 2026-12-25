#!/bin/bash
# The heart and the controller are gone for good, and two machines behind home routers start again. They find each other where they last were. Whoever is put out
# of the network is not remembered.
LAB=${LAB:-alone}; . "$(dirname "$0")/../lib.sh"; trap finish EXIT
backbone
nat gw1 11; nat gw2 12; public dave 13
behind alice gw1 2; behind bob gw2 2
member alice 1; member bob 2; member dave 3
check "alice and bob are direct" wait_for 15 pings_to alice 10.77.0.2 direct bob
check "and so are alice and dave" wait_for 15 pings_to alice 10.77.0.3 direct dave
file() { cat "$STATE/$1/places.json" 2>/dev/null; }
remembers() { file "$1" | jq -e --arg a "$(address_of "$2")" --arg at "$3" 'any(.places[]; .address == $a and (.at | startswith($at)))'; } # NAME WHOM WHERE
check "alice has written down where both are, for herself alone" wait_for 70 eval 'remembers alice bob 198.51.100.12: && remembers alice dave 198.51.100.13: && [ "$(stat -c %a "$STATE/alice/places.json")" = 600 ]'
vein_in ctl net deny "$NET" "$(address_of dave)" >/dev/null
check "dave is put out, and is gone from the file" wait_for 15 eval '! file alice | grep -q "$(address_of dave)" && remembers alice bob 198.51.100.12:'
check "the heart has no such file" [ ! -e "$STATE/heart/places.json" ]

crash heart; crash ctl
stop() { local p; eval "p=\$PID_$1"; kill "$p"; wait "$p" 2>/dev/null; return 0; }
stop alice; crash bob
sleep 1
START=$(seconds)
node alice --heart "$HEART"; sleep 4; node bob --heart "$HEART"
check "both start again without anybody to ask, and alice reaches bob" wait_for 60 in_ns alice ping -c1 -W1 10.77.0.2
echo "      after $(since "$START") s"
check "directly" path_is alice bob direct
check "she says that no heart answers" eval 'vein_in alice status | tee /dev/stderr | grep -q "No heart answers"'
sleep 35
check "they were silent for longer than a router waits, and still reach each other at once" in_ns bob ping -c1 -W1 10.77.0.1
stop alice; echo '{"places": [' >"$STATE/alice/places.json"; node alice --heart "$HEART"
check "a damaged file does not keep her from starting" wait_for 5 vein_in alice status
check "and the log says so" grep -q "places.json: it is damaged" "$STATE/alice.log"
vein_in alice leave "$NET" >/dev/null
check "she leaves the network, and nobody is remembered any more" wait_for 10 eval '! file alice | grep -q address'
complete
