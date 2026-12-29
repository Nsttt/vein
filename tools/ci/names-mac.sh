#!/bin/bash
# A Mac finds the members of a network by name, as its own programs look names up: VEIN=PROGRAM tools/ci/names-mac.sh
# It runs two nodes as root and has the system ask them for names, so it is for a machine that you can throw away, as CI has them.
set -u
[ "${CI:-}" = true ] || { echo "this changes where the machine asks for names: it only runs in CI"; exit 1; }
work=$(mktemp -d); bad=1
# A node takes no directory of another user.
mkdir "$work/mac" "$work/bob"; sudo chown root "$work/mac" "$work/bob"
at() { local n=$1; shift; sudo "$VEIN" --dir "$work/$n" "$@"; }
finish() { sudo pkill -f "$VEIN --dir $work/"; sleep 2; [ "$bad" = 0 ] || { tail -20 "$work"/*.log; scutil --dns | head -60; }; exit "$bad"; }
trap finish EXIT
wait_for() { local end=$((SECONDS + $1)); shift; until "$@" >/dev/null 2>&1; do [ $SECONDS -lt $end ] || return 1; sleep 0.3; done; }
need() { local what=$1; shift; if "$@"; then echo "ok    $what"; else echo "FAIL  $what"; at mac status; exit 1; fi; }
start() { # NODE PORT [WORDS FOR UP]...
  echo "{\"port\": $2, \"machineName\": \"$1\"}" | sudo tee "$work/$1/vein.conf" >/dev/null
  sudo "$VEIN" --dir "$work/$1" up "${@:3}" >"$work/$1.log" 2>&1 &
  need "$1 runs" wait_for 10 at "$1" status
}
# As a browser or ssh does it: this asks mDNSResponder, which has the rules of `scutil --dns`.
finds() { dscacheutil -q host -a name "$1" | awk '/^ip(v6)?_address: / { print $2 }' | sort -u | xargs; }
is_at() { [ "$(finds "$1")" = "$2" ]; }
nowhere() { [ -z "$(finds "$1")" ]; }
usual() { [ -n "$(finds github.com)" ]; }

need "the machine finds names before that" usual
start mac 9821 --serve-heart; start bob 9822 --heart "$(at mac id | awk '/^key/ {print $2}')@127.0.0.1:9821"
net=$(at mac net new home 10.9.0.0/24 open)
at mac net dns "$net" lab.internal
at mac join "$net"
has_address() { ifconfig | grep -q 'inet 10\.9\.0\.1 '; }
need "it has its address" wait_for 20 has_address
# Bob is on the same machine, so he takes no address there. The list has him with one all the same.
at bob join "$net"; at bob set "$net" allowManaged=0
bob=$(at bob id | awk '/^address/ {print $2}')
member() { at mac net members "$net" --json | jq -r --arg a "$bob" '.[] | select(.address == $a and (.ipAssignments | length) > 0) | .ipAssignments[], .ipv6' | cut -d/ -f1 | sort -u | xargs | grep .; }
need "bob is a member" wait_for 40 member
at mac net name "$net" "$bob" bob >/dev/null
need "without allowDNS the system does not ask" nowhere bob.lab.internal
at mac set "$net" allowDNS=1
need "it finds bob by name" wait_for 20 is_at bob.lab.internal "$(member)"
need "however it is written" is_at BOB.Lab.Internal "$(member)"
need "and by his address as a node" is_at "$bob.lab.internal" "$(member)"
need "a name that nobody has is nowhere" nowhere dave.lab.internal
need "other names still go where they went" usual
SECONDS=0; at mac net name "$net" "$bob" "Bob's Büro" >/dev/null
need "a new name is there" wait_for 60 is_at bobs-buro.lab.internal "$(member)"
need "and the old one gone, within a minute" wait_for $((60 - SECONDS)) nowhere bob.lab.internal
echo "      after $SECONDS s"
SECONDS=0; at mac net revoke "$net" "$bob" >/dev/null
need "one that is revoked is gone within a minute" wait_for 60 nowhere bobs-buro.lab.internal
echo "      after $SECONDS s"
at mac leave "$net"
left() { ! scutil --dns | grep -q lab.internal; }
need "after leaving, the system asks nobody of ours" wait_for 20 left
need "and finds other names" usual
bad=0
