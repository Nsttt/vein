#!/bin/bash
# The last release $OLD_VEIN and the new one $NEW_VEIN on one network, in every mix that an update goes through. tools/mixed.sh builds the two and
# runs this.
#
# At first all is old but one member. Then the heart, the controller and the last member get the new program, one after the other, in the
# directory that they had. After each step both members reach each other, and whoever changed is who it was, on its network and with its settings.
LAB=${LAB:-mix}; : "${OLD_VEIN:?}" "${NEW_VEIN:?}"; VEIN=$NEW_VEIN; . "$(dirname "$0")/../lib.sh"; trap finish EXIT
# Each machine has a program of its own, and its commands are those of that program.
declare -A HAS OPTIONS
program_of() { [ "${HAS[$1]:-old}" = new ] && echo "$NEW_VEIN" || echo "$OLD_VEIN"; }
vein_in() { local n=$1; shift; in_ns "$n" "$(program_of "$n")" --dir "$STATE/$n" "$@"; }
node() {
  local n=$1; shift; OPTIONS[$n]=$*
  ip netns exec "$(ns "$n")" "$(program_of "$n")" --dir "$STATE/$n" up "$@" >>"$STATE/$n.log" 2>&1 &
  PIDS+=($!); eval "PID_$n=$!"
}
address_of() { "$(program_of "$1")" --dir "$STATE/$1" id | awk '/^address/ {print $2}'; }
key_of() { "$(program_of "$1")" --dir "$STATE/$1" id | awk '/^key/ {print $2}'; }
becomes() { # NAME old|new: as an update does it: stop, another program, start
  local p; eval "p=\$PID_$1"; kill "$p"; wait "$p" 2>/dev/null
  HAS[$1]=$2; node "$1" ${OPTIONS[$1]}; wait_for 10 vein_in "$1" status
}

HAS[bob]=new
backbone
nat gw1 11; nat gw2 12; nat gw3 13 symmetric; nat gw4 14 symmetric
behind alice gw1 2; behind bob gw2 2; behind carol gw3 2; behind dave gw4 2
HAS[dave]=new
mkdir -m 700 "$STATE/alice"; echo '{"machineName": "alice-box"}' >"$STATE/alice/vein.conf"
i=1; for m in alice bob carol dave; do member $m $i; i=$((i + 1)); done
vein_in alice set "$NET" allowDNS=1 >/dev/null
vein_in ctl net rules "$NET" /dev/stdin <<<"drop tcp dport 23" >/dev/null
for m in heart ctl alice; do address_of $m >"$STATE/$m.was"; done

works() { # WHEN
  check "$1: alice reaches bob" wait_for 20 pings_to alice 10.77.0.2 direct bob
  check "$1: and bob her" wait_for 20 pings_to bob 10.77.0.1 direct alice
  check "$1: over IPv6 too, with frames of full size" in_ns bob ping -6 -c3 -i0.2 -W3 -M do -s 1272 "$(v6_of alice)"
  check "$1: two that cannot be direct use the heart" wait_for 20 pings_to carol 10.77.0.4 relayed dave
  # A change that the controller makes now, for members of both versions.
  vein_in ctl net name "$NET" "$(address_of bob)" "bob-$2" >/dev/null
  check "$1: a change reaches both" wait_for 15 eval 'vein_in alice peers --json | grep -q bob-'"$2"' && [ "$(network_says alice netconfRevision)" = "$(network_says bob netconfRevision)" ]'
}
is_who_it_was() { [ "$(address_of "$1")" = "$(cat "$STATE/$1.was")" ]; }
kept() { # The network, the setting for it, and the name that the controller hears
  is_who_it_was alice && has_addresses alice 1 && [ "$(vein_in alice get "$NET" allowDNS)" = 1 ] && vein_in ctl net members "$NET" | grep -q alice-box
}
hosts() { is_who_it_was ctl && [ "$(vein_in ctl net members "$NET" | grep -c ' yes ')" = 4 ] && vein_in ctl net rules "$NET" | grep -qx "drop tcp dport 23"; }

works "only bob and dave are new" 1
becomes heart new; check "the heart is who it was" is_who_it_was heart
works "the heart is new" 2
becomes ctl new; check "the controller has its network, its members and its rules" hosts
works "the controller is new" 3
becomes alice new; check "alice has her identity, her network and her settings" wait_for 15 kept
works "all but carol are new" 4
# Who does not like the new one goes back.
becomes alice old; check "alice goes back, with all she had" wait_for 15 kept
works "alice is old again" 5
complete
