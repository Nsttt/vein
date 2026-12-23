#!/bin/sh
# Puts the app in its places: put.sh ROOT PREFIX. The package does this for ROOT a directory and PREFIX /usr, and install.sh for
# ROOT "" and PREFIX /usr/local. The app finds `vein` beside itself in PREFIX/bin, so one never runs the vein of the other.
set -eu
here=$(cd "$(dirname "$0")" && pwd)
root=$1 prefix=$2
own=$root$prefix/share/vein-app
icons=$root$prefix/share/icons/hicolor/scalable
install -d "$own" "$root$prefix/bin" "$root$prefix/share/applications" "$icons/apps" "$icons/status" "$root/etc/xdg/autostart"
install -m 755 "$here/vein-app" "$own/"
install -m 644 "$here/node.py" "$here/tray.py" "$here/windows.py" "$own/"
ln -sfn ../share/vein-app/vein-app "$root$prefix/bin/vein-app"
install -m 644 "$here/icons/vein.App.svg" "$icons/apps/"
install -m 644 "$here/icons/vein.App-attention.svg" "$here/icons/vein.App-off.svg" "$icons/status/"
for f in vein.App.desktop:$prefix/share/applications at-login.desktop:/etc/xdg/autostart; do
  to=$root${f#*:}/vein.App.desktop
  sed "s|@BIN@|$prefix/bin|" "$here/${f%%:*}" >"$to"
  chmod 644 "$to"
done
