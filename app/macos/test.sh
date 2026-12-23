#!/bin/bash
# Tests the app for the menu bar and the package that installs it: app/macos/test.sh [PICTURES]
# It needs swiftc, node, and `blood` or VEIN, which names a program that is built already. It runs in the session of somebody who is
# logged in: the icon shows up in the menu bar for moments, but no window is seen and the keyboard stays where it is. PICTURES is a
# directory for pictures of the icon, the menu and the windows; then the menu opens for moments too. Nothing is installed, and the
# settings and the clipboard of the app under test are not yours. It takes less than a minute.
set -u
here=$(cd "$(dirname "$0")" && pwd)
repo=$(cd "$here/../.." && pwd)
work=$(mktemp -d)
clean() {
  defaults delete vein.app.test >/dev/null 2>&1
  rm -rf "$work" "$(getconf DARWIN_USER_CACHE_DIR)"/vein.app.test* ~/Library/Preferences/vein.app.test.plist
}
trap clean EXIT
clean; mkdir "$work"
if [ -z "${VEIN:-}" ]; then (cd "$repo" && blood build veind.main -o "$work/vein") || exit 1; VEIN=$work/vein; fi
export VEIN

"$repo/packaging/macos/build.sh" >"$work/package" 2>&1 && "$here/test/package.sh" "$repo/$(tail -1 "$work/package")" >>"$work/package" 2>&1 &
package=$!
TESTING=1 "$here/build.sh" "$work/Vein.app" && node "$here/test/drive.mjs" "$work/Vein.app" "$VEIN" ${1:+"$1"}
driven=$?
wait $package; packaged=$?
cat "$work/package"
[ $driven = 0 ] && [ $packaged = 0 ] && echo "all good"
