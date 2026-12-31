#!/bin/bash
# Runs every test, in groups side by side, and prints failures, one total per group, and how long each part took.
# tools/test.sh 1/2 runs one half of the tests and 2/2 the other, for two machines. Any other number of machines works too.
# On a machine of one's own it leaves out the tests of core/ when they passed there in the last week with exactly the same files, and says so.
# tools/test.sh --all runs them all the same. That is for a test that fails now and then, which one run may miss.
cd "$(dirname "$0")/.." || exit 1
part=${1:-1/1} fresh=
[ "$part" != --all ] || part=1/1 fresh=yes
[[ $part =~ ^([1-9])/([1-9])$ ]] && [ "${BASH_REMATCH[1]}" -le "${BASH_REMATCH[2]}" ] || { echo "usage: tools/test.sh [--all | PART/PARTS], such as 1/2" >&2; exit 2; }
took() { echo "$1: $((SECONDS - $2)) s"; } # WHAT START
# All that the tests of core/ can see, as one number. They have no files and no network, and nothing outside of core/ is compiled into them but what comes with
# Blood and what package.lock names. Two of them read settings such as VEIN_SEEDS.
inputs() {
  local files sums version
  files=$({ find core -type f; find node web/demo lab/checks -name package.blood; ls package.blood package.lock workspace.blood tools/test.sh; } | sort) &&
    sums=$(git hash-object --stdin-paths <<<"$files") && version=$(blood --version) || return 1
  { echo "$files"; echo "$sums"; echo "$version"; uname -srm; env | grep -E '^(BLOOD|VEIN)_' | grep -v '^BLOOD_DB=' | sort; } | git hash-object --stdin
}
tools/page.sh --check || exit 1
tools/release_keys.sh --check || exit 1
out=$(mktemp -d); trap 'rm -rf "$out"' EXIT
# `blood test` keeps others off its store until it is done. So each group gets a copy of this one, and all are gone afterwards. On a Mac they share their blocks on disk.
export BLOOD_DB=$out/store
start=$SECONDS
blood check || exit 1
# Either a rule holds or it is off, in blood-lint.json. What is only advice is not shown.
blood lint --format=json >"$out/lint" || {
  python3 -c 'import json, sys
said = json.load(open(sys.argv[1]))
for f in said.get("findings", [said]):
    if f.get("severity") != "advice": print("{file}:{line}: ".format(**f["span"]) + f["rule"] + ": " + f["message"] if "span" in f else f)' "$out/lint"
  echo "blood lint warns: mend it" >&2; exit 1
}
# A mutant that has lost its place keeps all others from running. The parts of CI on a Mac do not have them.
[ "$part" != 1/1 ] || python3 tools/mutate.py --check || exit 1
# Neither do they have the docs.
[ "$part" != 1/1 ] || python3 tools/api_names_test.py || exit 1
[ "$part" != 1/1 ] || python3 tools/api_names.py || exit 1
# This makes what the copies have in common.
blood test core/types_tests.blood --release >/dev/null 2>&1
took "check" $start
clone=-Rp; [ "$(uname)" != Darwin ] || clone=-cRp
run() { # GROUP
  local start=$SECONDS
  # Without the name of a file `blood test` would run something else.
  [ -s "$out/files$1" ] && cp "$clone" "$BLOOD_DB" "$out/store$1" || { echo "refused: there are no files for group $1, or no store" >"$out/$1"; return; }
  # The limit is only there to end a test that hangs. The longest one takes 40 seconds on a fast machine, and on a slow one that runs
  # several groups at once it has needed more than a minute.
  BLOOD_DB=$out/store$1 blood test $(cat "$out/files$1") --release --timeout 180 >"$out/$1" 2>&1; echo $? >"$out/$1.code"
  took "group $1" $start >"$out/$1.took"
}
# Blood runs many tests one after the other, such as those with random input, and they take most of the time. So several groups are faster on a machine with many
# processors. Each takes one or two of them, and a gigabyte.
groups=$(($(getconf _NPROCESSORS_ONLN) / 2)); [ "$groups" -ge 1 ] || groups=1; [ "$groups" -le 5 ] || groups=5
# How many seconds the slowest files take, so that all groups take about as long. Any other counts as one. A number that is wrong only makes the groups uneven.
slowest='107 node/random 47 core/sim/attack 43 core/network/handover 42 core/hearts/vessel 36 node/net/tcp 32 core/network/heads 30 core/switch/groups 27 node/api/api
20 core/sim/sim 19 core/network/subnet 17 core/session/exchange 16 core/hearts/vessel_sim 11 core/sim/liveness 11 node/console/console_desk 10 core/paths/lanes
8 core/network/netconf 7 core/paths/paths 7 core/network/hiding 7 core/hearts/versions 7 core/network/limit 6 core/network/news 6 node/networks/hiding 5 core/due 5 core/sim/soak'
tests=$(find core node web/demo lab/checks -name '*_tests.blood' | sort)
# CI always runs everything, and so does a machine that has only a part.
skipped='' passed=''
if [ -z "${CI:-}" ] && [ "$part" = 1/1 ] && seen=$(inputs) && [ -n "$seen" ]; then
  passed=${XDG_CACHE_HOME:-$HOME/.cache}/vein-tests/core-$seen
  if [ -z "$fresh" ] && [ -n "$(find "$passed" -mtime -7 2>/dev/null)" ]; then
    skipped="core: SKIPPED, since its $(grep -c ^core/ <<<"$tests") files of tests passed on $(cat "$passed") with exactly this core/. tools/test.sh --all runs them"
    echo "$skipped"; tests=$(grep -v ^core/ <<<"$tests")
  fi
fi
# Each file, the slowest first, goes to the group that has the least so far. With 2/3 and four groups on each machine, this one runs the groups 5 to 8 of 12.
first=$(((${part%/*} - 1) * groups + 1))
echo "$tests" |
  awk -v slowest="${slowest//$'\n'/ }" 'BEGIN { n = split(slowest, w, / +/); for (i = 1; i < n; i += 2) s[w[i + 1] "_tests.blood"] = w[i] } { print ($0 in s ? s[$0] : 1), $0 }' |
  sort -k1,1nr -k2 |
  awk -v all=$((groups * ${part#*/})) -v first=$first -v last=$((first + groups - 1)) -v out="$out" '
    { g = 1; for (i = 2; i <= all; i++) if (sum[i] < sum[g]) g = i; sum[g] += $1; if (g >= first && g <= last) print $2 >(out "/files" g) }'
for ((g = first; g < first + groups; g++)); do run $g & done
wait
bad=0 core=ok
for ((g = first; g < first + groups; g++)); do
  [ "$(cat "$out/$g.code" 2>/dev/null)" = 0 ] || { bad=1; ! grep -q ^core/ "$out/files$g" || core=bad; grep -E '^  (fail|timeout)|^refused|rejected|^[a-z].* \(?(depth|unprepared)' "$out/$g" | grep -B1 -E 'fail|timeout|refused|rejected' | grep -v '^--' | cut -c1-330 | head -40; }
  echo "$(cat "$out/$g.took" 2>/dev/null || echo "group $g"), $(grep -E 'picked=' "$out/$g")"
done
# Only if nobody has changed anything meanwhile.
if [ -n "$passed" ] && [ -z "$skipped" ] && [ $core = ok ] && [ "$(inputs)" = "$seen" ]; then mkdir -p "${passed%/*}" && date '+%Y-%m-%d at %H:%M' >"$passed"; fi
[ -z "$skipped" ] || echo "$skipped"
took "all" 0
exit $bad
