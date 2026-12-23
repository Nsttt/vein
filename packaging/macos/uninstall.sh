#!/bin/bash
# Removes Vein from this Mac: sudo vein-uninstall [--purge]
# It keeps the node's identity and networks, so that a new installation is the same node. --purge deletes them too.
set -u
# sudo on a Mac keeps the PATH of the user, and anything could be in there.
export PATH=/usr/bin:/bin:/usr/sbin:/sbin
state="/Library/Application Support/Vein"
[ "$(id -u)" = 0 ] || { echo "run this as root: sudo vein-uninstall" >&2; exit 1; }
case "${1:-}" in "" | --purge) ;; *) echo "usage: sudo vein-uninstall [--purge]" >&2; exit 2 ;; esac

# This also removes interfaces, routes and name servers.
/Library/Vein/vein service uninstall || { echo "the service is still there: nothing was removed" >&2; exit 1; }
for name in vein vein-uninstall; do
  [ "$(readlink "/usr/local/bin/$name")" != "/Library/Vein/$name" ] || rm -f "/usr/local/bin/$name"
done
rm -f /Library/Vein/vein /Library/Vein/doc/THIRD-PARTY.md /Library/Vein/doc/CONSOLE.md /Library/Vein/doc/API.md "$state/vein.log" "$state/vein.log.old"
if [ -e "$state/made-usr-local-bin" ]; then made=yes; rm -f "$state/made-usr-local-bin"; fi
if [ "${1:-}" = --purge ]; then rm -rf "$state"; else rmdir "$state" 2>/dev/null; fi
pkgutil --pkgs=vein.pkg >/dev/null && pkgutil --forget vein.pkg >/dev/null
rm -f /Library/Vein/vein-uninstall
rmdir /Library/Vein/doc /Library/Vein 2>/dev/null
# Only if nobody else uses it by now.
[ -n "${made:-}" ] && rmdir /usr/local/bin 2>/dev/null
[ -d "$state" ] && echo "The identity and networks of this node are still in $state."
echo "Vein is removed."
