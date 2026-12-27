#!/bin/bash
# Runs every test, in groups side by side, and prints failures and one total per group.
# tools/test.sh 1/2 runs every second group and 2/2 the others, for two machines. Any other number of machines works too.
cd "$(dirname "$0")/.." || exit 1
part=${1:-1/1}
[[ $part =~ ^([1-9])/([1-9])$ ]] && [ "${BASH_REMATCH[1]}" -le "${BASH_REMATCH[2]}" ] || { echo "usage: tools/test.sh [PART/PARTS], such as 1/2" >&2; exit 2; }
tools/page.sh --check || exit 1
tools/release_keys.sh --check || exit 1
blood check || exit 1
# The first test in a new checkout makes a lock file. When several start at once, one may look for it too early and give up.
blood test core/types_tests.blood --release >/dev/null 2>&1
out=$(mktemp -d)
run() { # NAME FILES...
  local name=$1; shift
  # The limit is only there to end a test that hangs. The longest one takes 20 seconds on a fast machine that does nothing else, and on
  # a slow one that runs all groups at once it has needed more than a minute.
  blood test "$@" --release --timeout 180 >"$out/$name" 2>&1; echo $? >"$out/$name.code"
}
all=$(find core node web/demo lab/checks -name '*_tests.blood' | sort)
slow='^core/sim/(liveness|soak)_' engine='^core/(sim/attack|engine|sim/sim|network/controller)_'
# Each group more costs seconds of processor time and a gigabyte, for what the groups have in common is checked and linked in each.
groups=$(printf '%s\n' slow engine core node0 node1 | awk -v part="${part%/*}" -v parts="${part#*/}" 'NR % parts == part % parts')
[ -n "$groups" ] || { echo "there are fewer groups than machines" >&2; exit 2; }
files() { # GROUP
  case $1 in
  slow) grep -E "$slow" <<<"$all" ;;
  engine) grep -E "$engine" <<<"$all" ;;
  core) grep -v '^node/' <<<"$all" | grep -vE "$slow|$engine" ;;
  # These mostly wait, for sockets and for time to pass, and a group runs one test after the other.
  node*) grep '^node/' <<<"$all" | awk "NR % 2 == ${1#node}" ;;
  esac
}
for g in $groups; do run "$g" $(files "$g") & done
wait
bad=0
for g in $groups; do
  [ "$(cat "$out/$g.code")" = 0 ] || { bad=1; grep -E '^  (fail|timeout)|^refused|rejected|^[a-z].* \(?(depth|unprepared)' "$out/$g" | grep -B1 -E 'fail|timeout|refused|rejected' | grep -v '^--' | cut -c1-330 | head -40; }
  echo "$g: $(grep -E 'picked=' "$out/$g")"
done
rm -rf "$out"
exit $bad
