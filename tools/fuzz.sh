#!/bin/bash
# fuzz.sh [MINUTES [TEXT]]: throws new random input at everything that reads bytes from others, for ten minutes in all or as long as you
# say. With TEXT it runs only the tests that have it in their name, to give one of them more time.
#
# Those are the tests with the tag `random`. tools/test.sh runs them with the same few seeds each time, so that it never fails by surprise.
# This takes seeds that nobody has tried, and prints the one that breaks something. A release runs it. docs/THREATS.md lists who reads what.
set -uo pipefail
cd "$(dirname "$0")/.." || exit 1
minutes=${1:-10} text=${2:-}
[[ $minutes =~ ^[1-9][0-9]*$ ]] || { echo "usage: fuzz.sh [MINUTES [TEXT]]" >&2; exit 2; }
# Blood runs a batch again in parts when it takes longer than this. The usual 30 seconds are too short on a slow machine.
export BLOOD_NO_VERDICT_CACHE=1 BLOOD_TEST_TIMEOUT_MS=300000
out=$(mktemp -d); trap 'rm -rf "$out"' EXIT
# `blood test` keeps others off its store until it is done, so tests that run side by side each need one. They are gone afterwards.
export BLOOD_DB=$out/store0
blood check >"$out/check" 2>&1 || { cat "$out/check"; exit 1; }
tests=()
while IFS= read -r name; do [[ $name == *"$text"* ]] && tests+=("$name"); done < <(blood test core node --tag random --list 2>/dev/null | sed -n 's/ (depth [0-9]*, .*//p')
[ ${#tests[@]} -gt 0 ] || { echo "no test with the tag random${text:+ and \"$text\" in its name}" >&2; exit 1; }
# Each takes a processor and a gigabyte.
jobs=$(getconf _NPROCESSORS_ONLN); [ "$jobs" -le 5 ] || jobs=5; [ "$jobs" -le ${#tests[@]} ] || jobs=${#tests[@]}
first=$(od -An -N4 -tu4 /dev/urandom | tr -d ' ')
try() { # NUMBER SECONDS
  local name=${tests[$1]} seed=$first count=8 end=$((SECONDS + $2)) took grow
  while :; do
    # One that got another name would be left out without a word.
    blood test core node -k "$name" --release --slowest 1 --seeds "$seed:$count" >"$out/$1" 2>&1 && grep -q "picked=1 executed=1 " "$out/$1" ||
      { cat "$out/$1"; echo "FAIL  $name, with a seed from $seed to $((seed + count - 1))"; return 1; }
    seed=$((seed + count))
    [ $SECONDS -lt $end ] || break
    # Batches of about fifteen seconds of the test itself, so that little of the time goes into starting `blood`, which takes long on a busy machine.
    took=$(sed -n 's/^ *\([0-9]*\) ms  .*/\1/p' "$out/$1" | head -1); grow=$((15000 / (${took:-15000} + 1)))
    [ "$grow" -le 32 ] || grow=32
    [ "$grow" -le 1 ] || count=$((count * grow))
  done
  echo "ok    $name: $((seed - first)) seeds from $first"
}
# A small test first, so that the copies have what all of them need. On a Mac they share their blocks on disk.
blood test core/types_tests.blood --release >/dev/null 2>&1
clone=-Rp; [ "$(uname)" != Darwin ] || clone=-cRp
for ((w = 1; w < jobs; w++)); do cp "$clone" "$out/store0" "$out/store$w" || exit 1; done
work() { # NUMBER: every test whose turn is with this one, and the same time for each
  export BLOOD_DB=$out/store$1
  local i bad=0 mine=$(((${#tests[@]} - $1 + jobs - 1) / jobs))
  for ((i = $1; i < ${#tests[@]}; i += jobs)); do try "$i" $((minutes * 60 / mine)) || bad=1; done
  return $bad
}
pids=(); for ((w = 0; w < jobs; w++)); do work "$w" & pids+=($!); done
bad=0; for p in "${pids[@]}"; do wait "$p" || bad=1; done
exit $bad
