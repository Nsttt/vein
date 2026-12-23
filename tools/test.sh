#!/bin/bash
# Runs every test, in groups side by side, and prints failures and one total per group.
cd "$(dirname "$0")/.." || exit 1
tools/page.sh --check || exit 1
blood check || exit 1
out=$(mktemp -d)
run() { # NAME FILES...
  local name=$1; shift
  blood test "$@" --release >"$out/$name" 2>&1; echo $? >"$out/$name.code"
}
slow="core/liveness_tests.blood core/soak_tests.blood"
engine="core/attack_tests.blood core/engine_tests.blood core/sim_tests.blood core/controller_tests.blood"
rest=$(ls core/*_tests.blood node/*_tests.blood web/*_tests.blood checks/*/*_tests.blood | grep -vxF "$(tr ' ' '\n' <<<"$slow $engine")")
run slow $slow & run engine $engine & run rest $rest & wait
bad=0
for g in slow engine rest; do
  [ "$(cat "$out/$g.code")" = 0 ] || { bad=1; grep -E '^  fail|^refused|rejected|^[a-z].* (depth|unprepared)' "$out/$g" | grep -B1 -E 'fail|refused|rejected' | grep -v '^--' | cut -c1-330 | head -40; }
  echo "$g: $(grep -E 'picked=' "$out/$g")"
done
rm -rf "$out"
exit $bad
