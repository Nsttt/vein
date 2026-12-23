#!/bin/bash
# test.sh: builds the app and uses it as a person does, in Wine on a screen that nobody sees, with a stand-in for vein.exe that plays
# all states and writes down what the app asks for. It also reads the PowerShell scripts of the package and runs them with stand-ins for
# what they call. It needs Docker, Python and curl, and works on ARM and x86-64. The parts run side by side in about a minute, and the
# first time it makes an image of 1.5 GB (vein-app-wine) in about four minutes.
#   SHOTS=DIR      keeps the pictures of the windows, the menu and the icon there
#   WINDOWS_VEIN=FILE LINUX_VEIN=FILE   the real vein.exe, and a vein for Linux on this processor: tries the app with those too
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
work=$(mktemp -d); trap 'rm -rf "$work"' EXIT
shots=${SHOTS:-$work/shots}; mkdir -p "$shots" "$work/out"; shots=$(cd "$shots" && pwd)
"$here/build.sh" "$work/bin" --tests
docker build -q -t vein-app-wine "$here/test" >/dev/null
[ -z "${WINDOWS_VEIN:-}" ] || { cp "$WINDOWS_VEIN" "$work/bin/real-vein.exe"; cp "${LINUX_VEIN:?}" "$work/bin/linux-vein"; }

part() { # NAME [OPTION OF DOCKER]...
  local name=$1; shift
  local code=0
  docker run --rm --name "vein-app-test-$name-$$" -v "$work/bin:/bin-app:ro" -v "$here/test:/test:ro" -v "$shots:/shots" "$@" vein-app-wine /test/inside.sh "$name" >"$work/out/$name" 2>&1 || code=$?
  echo $code >"$work/out/$name.code"
}
scripts() {
  local code=0
  docker run --rm --name "vein-app-test-scripts-$$" -e NO_COLOR=1 -v "$here/test:/test:ro" -v "$here/../../packaging/windows:/packaging:ro" \
    "$(sed -n 's/^sdk=//p' "$here/build.sh")" pwsh -NoProfile /test/Scripts.ps1 /packaging >"$work/out/scripts" 2>&1 || code=$?
  echo $code >"$work/out/scripts.code"
}
parts="scripts checks use trouble light dark large"
scripts & part checks & part use & part trouble & part light & part dark & part large &
# Without these rights even root cannot open what is closed to it. The node makes a real interface, in the network of the container.
[ -z "${WINDOWS_VEIN:-}" ] || { parts="$parts real"; part real --cap-drop DAC_OVERRIDE --cap-drop DAC_READ_SEARCH --cap-add NET_ADMIN --device /dev/net/tun --sysctl net.ipv6.conf.default.accept_ra=0 & }
wait
bad=0
for p in $parts; do
  if [ "$(cat "$work/out/$p.code")" = 0 ]; then tail -1 "$work/out/$p"; else bad=1; echo "== $p failed"; cat "$work/out/$p"; fi
done
exit $bad
