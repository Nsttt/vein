#!/bin/bash
# fuzz.sh [MINUTES]: throws new random input at everything that reads bytes from others, for five minutes or as long as you say.
# tools/test.sh does the same with the same few seeds each time, so that it never fails by surprise. This takes seeds that nobody has
# tried, and prints the one that breaks something. A release runs it.
set -uo pipefail
cd "$(dirname "$0")/.." || exit 1
minutes=${1:-5}
[[ $minutes =~ ^[0-9]+$ ]] || { echo "usage: fuzz.sh [MINUTES]" >&2; exit 2; }
files="core/sim/attack_tests.blood core/sim/sim_tests.blood core/hearts/vessel_tests.blood core/network/heads_tests.blood"
tests=("nothing a member, a heart or a stranger can say in a session stops a node" "random and mutated datagrams never crash a node"
  "random and damaged vessels are refused or mean exactly their bytes" "random vessels come and go, and the tables stay whole"
  "random and damaged pieces of a config are refused or mean exactly their bytes")
# How many seeds each takes at a time: about ten seconds of work, so that little of the time goes into starting `blood`.
counts=(100 2000 2000 400 100)
# Blood runs a batch again in parts when it takes longer than this. The usual 30 seconds are too short on a slow machine.
export BLOOD_NO_VERDICT_CACHE=1 BLOOD_TEST_TIMEOUT_MS=300000
out=$(mktemp -d); trap 'rm -rf "$out"' EXIT
end=$((SECONDS + minutes * 60))
first=$(od -An -N4 -tu4 /dev/urandom | tr -d ' ')
blood check >"$out/check" 2>&1 || { cat "$out/check"; exit 1; }
try() { # NUMBER NAME
  local seed=$first count=${counts[$1]}
  while :; do
    # One that got another name would be left out without a word.
    blood test $files -k "$2" --release --seeds "$seed:$count" >"$out/$1" 2>&1 && grep -q "picked=1 executed=1 " "$out/$1" ||
      { cat "$out/$1"; echo "FAIL  $2, with a seed from $seed to $((seed + count - 1))"; return 1; }
    seed=$((seed + count))
    [ $SECONDS -lt $end ] || break
  done
  echo "ok    $2: $((seed - first)) seeds from $first"
}
# As in tools/test.sh: in a new checkout several must not be the first.
blood test core/types_tests.blood --release >/dev/null 2>&1
# Each on a processor of its own.
jobs=(); for i in "${!tests[@]}"; do try "$i" "${tests[$i]}" & jobs+=($!); done
bad=0; for j in "${jobs[@]}"; do wait "$j" || bad=1; done
exit $bad
