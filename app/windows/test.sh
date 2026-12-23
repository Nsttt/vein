#!/bin/bash
# test.sh: builds the app and uses it as a person does, in Wine on a screen that nobody sees, with a stand-in for vein.exe that plays
# all states and writes down what the app asks for. It also reads the PowerShell scripts of the package and runs them with stand-ins for
# what they call. It needs Docker, Python and curl, and works on ARM and x86-64. The parts run side by side in about a minute, and the
# first time it makes an image of 1.5 GB (vein-app-wine) in about four minutes.
#   SHOTS=DIR      keeps the pictures of the windows, the menu and the icon there
#   WINDOWS_VEIN=FILE   the real vein.exe, to try the app with it and a second node as well
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
work=$(mktemp -d); trap 'rm -rf "$work"' EXIT
shots=${SHOTS:-$work/shots}; mkdir -p "$shots" "$work/out"; shots=$(cd "$shots" && pwd)
"$here/build.sh" "$work/bin" --tests
docker build -q -t vein-app-wine "$here/test" >/dev/null
[ -z "${WINDOWS_VEIN:-}" ] || cp "$WINDOWS_VEIN" "$work/bin/real-vein.exe"

part() { # NAME [VARIABLE=VALUE]...
  local name=$1; shift
  local code=0
  docker run --rm --name "vein-app-test-$name-$$" -v "$work/bin:/bin-app:ro" -v "$here/test:/test:ro" -v "$shots:/shots" "${@/#/-e}" vein-app-wine /test/inside.sh "$name" >"$work/out/$name" 2>&1 || code=$?
  echo $code >"$work/out/$name.code"
}
parts="checks use trouble light dark large"
part checks & part use & part trouble & part light & part dark & part large &
wait
bad=0
for p in $parts; do
  if [ "$(cat "$work/out/$p.code")" = 0 ]; then tail -1 "$work/out/$p"; else bad=1; echo "== $p failed"; cat "$work/out/$p"; fi
done
exit $bad
