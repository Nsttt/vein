#!/bin/bash
# Builds out/linux/vein-app_VERSION_all.deb, the app in the tray. It is a package of its own, so that a server does not get GTK.
# ../build.sh runs this. It needs dpkg-deb and nothing else.
set -euo pipefail
here=$(cd "$(dirname "$0")/../../.." && pwd)
version=$(sed -n 's/^ *version: "\(.*\)"$/\1/p' "$here/node/package.blood")
[ -n "$version" ] || { echo "no version in node/package.blood" >&2; exit 1; }
SOURCE_DATE_EPOCH=$("$here/packaging/when.sh"); export SOURCE_DATE_EPOCH DPKG_DEB_THREADS_MAX=1
root=$(mktemp -d)
trap 'rm -rf "$root"' EXIT
"$here/app/linux/put.sh" "$root" /usr
install -d "$root/DEBIAN" "$root/usr/share/doc/vein-app"
install -m 755 "$here/packaging/linux/app/postinst" "$root/DEBIAN/"
install -m 644 "$here/docs/APP.md" "$root/usr/share/doc/vein-app/"
install -m 644 "$here/LICENSE" "$root/usr/share/doc/vein-app/copyright"
echo /etc/xdg/autostart/vein.App.desktop >"$root/DEBIAN/conffiles"
chmod -R u=rwX,go=rX "$root"
# GTK 4.8 is what Debian 12 has, and librsvg2-common lets panels that use GTK 3 draw the icon.
cat >"$root/DEBIAN/control" <<END
Package: vein-app
Version: $version
Architecture: all
Maintainer: The Vein authors <vein@localhost>
Section: net
Priority: optional
Depends: vein (= $version), python3 (>= 3.11), python3-gi (>= 3.42), gir1.2-gtk-4.0 (>= 4.8), librsvg2-common
Suggests: gnome-shell-extension-appindicator
Installed-Size: $(find "$root" -path "$root/DEBIAN" -prune -o -type f -printf '%s\n' | awk '{ n += int(($1 + 1023) / 1024) } END { print n }')
Description: icon in the tray for Vein, the virtual Ethernet switch
 Shows whether this machine is connected, and joins and leaves networks. On a
 desktop without a tray it is a window that does the same.
 .
 GNOME shows icons in a tray only with an extension, such as the one in
 gnome-shell-extension-appindicator.
END
mkdir -p "$here/out/linux"
dpkg-deb --root-owner-group -Zxz --build "$root" "$here/out/linux/vein-app_${version}_all.deb"
