#!/bin/bash
# Breaks things under a running network and times how long traffic takes to come back.
LAB=${LAB:-recov}; . "$(dirname "$0")/../lib.sh"; trap finish EXIT
backbone
nat gw1 11; nat gw2 12; nat gw3 13 symmetric
behind alice gw1 2; behind bob gw2 2; behind carol gw3 2
member alice 1; member bob 2; member carol 3

crash() { local pid="PID_$1"; kill -9 "${!pid}"; wait "${!pid}" 2>/dev/null; }
back_within() { # SECONDS FROM ADDRESS
  local start; start=$(date +%s%N)
  wait_for "$1" in_ns "$2" ping -c1 -W0.5 "$3" || return 1
  echo "      back after $(( ($(date +%s%N) - start) / 1000000 )) ms"
}
timed() { check "$@"; grep 'back after' "$STATE/last"; }
revision() { vein_in "$1" networks --json | grep -o '"netconfRevision":[0-9]*' | cut -d: -f2; }

check "alice and bob are direct" wait_for 15 bash -c "$(declare -f path_is vein_in in_ns ns address_of); LAB=$LAB VEIN=$VEIN STATE=$STATE; ip netns exec $LAB-alice ping -c1 -W1 10.77.0.2 >/dev/null; path_is alice bob direct"
timed "carol reaches bob through the heart" back_within 10 carol 10.77.0.2

in_ns gw2 iptables -t raw -A PREROUTING -s 198.51.100.11 -j DROP
timed "the direct path dies one way" back_within 12 alice 10.77.0.2
in_ns gw2 iptables -t raw -F PREROUTING

# A restart loses the key of the second exchange on one side, and the other side still has it.
safe() { vein_in "$1" --json peers | jq -e --arg a "$(address_of "$2")" 'any(.[]; .address == $a and .quantumSafe == "yes")'; }
both_safe() { safe "$1" "$2" && safe "$2" "$1"; }
check "alice and bob have made a second key" wait_for 5 both_safe alice bob
crash bob; node bob --heart "$HEART"
timed "bob crashes and restarts" back_within 17 alice 10.77.0.2
check "and both have a new key" wait_for 5 both_safe alice bob
crash alice; node alice --heart "$HEART"
timed "alice crashes and restarts, and bob talks to her" back_within 17 bob 10.77.0.1
check "and again both have a new key" wait_for 5 both_safe alice bob

back_within 10 carol 10.77.0.2 2>/dev/null
crash heart; node heart --serve-heart
timed "the heart crashes and restarts" back_within 28 carol 10.77.0.2
check "and has a new key with everybody" wait_for 5 eval 'safe alice heart && safe bob heart && safe carol heart'

crash ctl; node ctl --heart "$HEART"
wait_for 5 vein_in ctl status
before=$(revision alice)
vein_in ctl net name "$NET" "$(address_of alice)" renamed >/dev/null
newer() { [ "$(revision alice)" -gt "$before" ]; }
check "the controller crashes, restarts and changes the network" wait_for 30 newer
complete
