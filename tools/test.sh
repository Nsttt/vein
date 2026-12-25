#!/bin/bash
# Runs every test, in groups side by side, and prints failures and one total per group.
cd "$(dirname "$0")/.." || exit 1
tools/page.sh --check || exit 1
blood check || exit 1
# The first test in a new checkout makes a lock file. When several start at once, one may look for it too early and give up.
blood test core/types_tests.blood --release >/dev/null 2>&1
out=$(mktemp -d)
run() { # NAME FILES...
  local name=$1; shift
  # The limit is only there to end a test that hangs. A slow runner needs more than the usual 30 seconds for the longest one.
  blood test "$@" --release --timeout 60 >"$out/$name" 2>&1; echo $? >"$out/$name.code"
}
all=$(ls core/*_tests.blood node/*_tests.blood web/*_tests.blood checks/*/*_tests.blood)
slow='^core/(liveness|soak)_' engine='^core/(attack|engine|sim|controller)_'
groups="slow engine core node0 node1 node2 node3 other"
run slow $(grep -E "$slow" <<<"$all") &
run engine $(grep -E "$engine" <<<"$all") &
run core $(grep '^core/' <<<"$all" | grep -vE "$slow|$engine") &
# These mostly wait, for sockets and for time to pass, and a group runs one test after the other.
for i in 0 1 2 3; do run node$i $(grep '^node/' <<<"$all" | awk "NR % 4 == $i") & done
run other $(grep -vE '^(core|node)/' <<<"$all") &
wait
bad=0
for g in $groups; do
  [ "$(cat "$out/$g.code")" = 0 ] || { bad=1; grep -E '^  (fail|timeout)|^refused|rejected|^[a-z].* \(?(depth|unprepared)' "$out/$g" | grep -B1 -E 'fail|timeout|refused|rejected' | grep -v '^--' | cut -c1-330 | head -40; }
  echo "$g: $(grep -E 'picked=' "$out/$g")"
done
rm -rf "$out"
exit $bad
