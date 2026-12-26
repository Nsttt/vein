#!/bin/bash
# Removes Vein from this Mac: sudo vein-uninstall [--purge]
# It keeps the node's identity and networks and who may use the app, so that a new installation is the same as this one. --purge
# deletes them too.
set -u
# sudo on a Mac keeps the PATH of the user, and anything could be in there.
export PATH=/usr/bin:/bin:/usr/sbin:/sbin
state="/Library/Application Support/Vein"
allowed="/Library/Application Support/Vein App"
[ "$(id -u)" = 0 ] || { echo "run this as root: sudo vein-uninstall" >&2; exit 1; }
case "${1:-}" in "" | --purge) ;; *) echo "usage: sudo vein-uninstall [--purge]" >&2; exit 2 ;; esac

# This also removes interfaces, routes and name servers.
# Before the app, since this can say no.
/Library/Vein/vein service uninstall || { echo "the service is still there: nothing was removed" >&2; exit 1; }
# Some routers keep a port open until somebody removes that, and only the program can. It gives up after a few seconds.
/Library/Vein/vein --dir "$state" take-back >/dev/null
# launchd knows the app in the session of each person who has logged in since it was installed.
for who in $(ps -axo uid=,comm= | awk '/\/loginwindow$/ { print $1 } /\/Vein.app\// { print $1 }' | sort -u) $(stat -f %u /dev/console); do
  launchctl bootout "gui/$who/vein.app" 2>/dev/null
done
# Somebody may have opened it by hand.
pkill -xf "/Applications/Vein.app/Contents/MacOS/Vein( --at-login)?"
rm -rf /Library/LaunchAgents/vein.app.plist /Applications/Vein.app
for name in vein vein-uninstall; do
  [ "$(readlink "/usr/local/bin/$name")" != "/Library/Vein/$name" ] || rm -f "/usr/local/bin/$name"
done
rm -f /Library/Vein/vein "$state/vein.log" "$state/vein.log.old"
if [ -e "$state/made-usr-local-bin" ]; then made=yes; rm -f "$state/made-usr-local-bin"; fi
if [ "${1:-}" = --purge ]; then rm -rf "$state" "$allowed"; else rmdir "$state" 2>/dev/null; fi
for p in vein.pkg vein.app.pkg; do pkgutil --pkgs="$p" >/dev/null && pkgutil --forget "$p" >/dev/null; done
rm -f /Library/Vein/vein-uninstall /Library/Vein/aorta
rm -rf /Library/Vein/doc
rmdir /Library/Vein 2>/dev/null
# Only if nobody else uses it by now.
[ -n "${made:-}" ] && rmdir /usr/local/bin 2>/dev/null
[ -d "$state" ] && echo "The identity and networks of this node are still in $state."
[ -d "$allowed" ] && echo "Who may use the app is still in $allowed."
echo "Vein is removed."
