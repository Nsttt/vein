#!/bin/sh
# Installs vein on a Linux that runs systemd. Run it as root from the directory it came in.
#   ./install.sh             installs, or upgrades what an earlier run installed, and starts the service
#   ./install.sh app         installs the app in the tray too, for a desktop, and lets whoever ran sudo use it
#   ./install.sh uninstall   removes the program and the service, and keeps /var/lib/vein: this machine's identity
#   ./install.sh purge       removes that too
# On a UniFi gateway all of it goes into /data/vein, the part of its disk that a firmware update leaves alone.
set -eu
bin=/usr/local/bin/vein state=/var/lib/vein unifi=
say() { echo "vein: $*"; }
die() { echo "vein: $*" >&2; exit 1; }

case "${1:-install}" in install | app | uninstall | purge) ;; *) sed -n '2,8s/^# \{0,1\}//p' "$0" >&2; exit 2 ;; esac
[ "$(id -u)" = 0 ] || die "run this as root: sudo $0 $*"
[ -d /run/systemd/system ] || die "this system does not run systemd: start \"vein up\" from what it has instead"
if [ -e /usr/lib/systemd/system/vein.service ] || [ -e /lib/systemd/system/vein.service ]; then
  die "vein is installed as a package here: use the package manager"
fi
if command -v ubnt-device-info >/dev/null && [ -d /data ]; then
  unifi=/data/vein bin=/data/vein/vein state=/data/vein/state
  [ "${1:-}" != app ] || die "the app is for a desktop, and this is a UniFi gateway"
fi

# What a firmware update throws away on a UniFi gateway is the command. The unit is in /etc, which stays, and so does this line there: it
# has systemd make the command again at each start. This script stays too, for an update that takes more than that.
put_unifi() {
  printf '#!/bin/sh\nexec %s --dir %s "$@"\n' "$bin" "$state" >$unifi/command.new
  chmod 755 $unifi/command.new
  mv -f $unifi/command.new $unifi/command
  install -m 755 "$0" $unifi/install.sh.new
  mv -f $unifi/install.sh.new $unifi/install.sh
  mkdir -p /etc/tmpfiles.d
  printf 'd /usr/local/bin 0755 root root -\nL+ /usr/local/bin/vein - - - - %s\n' $unifi/command >/etc/tmpfiles.d/vein.conf
  ln -sfn $unifi/command /usr/local/bin/vein
}
remove_unifi() {
  rm -f /etc/tmpfiles.d/vein.conf /usr/local/bin/vein $unifi/command $unifi/install.sh
  rmdir $unifi 2>/dev/null || true
}

# The app in the tray. It goes with an uninstall, and an upgrade brings it up to date.
put_app() {
  sh "$(dirname "$0")/app/put.sh" "" /usr/local
  if command -v restorecon >/dev/null; then restorecon -R /usr/local/share/vein-app /usr/local/bin/vein-app /etc/xdg/autostart/vein.App.desktop || true; fi
  touch /usr/local/share/icons/hicolor
}
remove_app() {
  rm -rf /usr/local/share/vein-app
  rm -f /usr/local/bin/vein-app /usr/local/share/applications/vein.App.desktop /etc/xdg/autostart/vein.App.desktop \
    /usr/local/share/icons/hicolor/scalable/apps/vein.App.svg /usr/local/share/icons/hicolor/scalable/status/vein.App-*.svg
  # Those that are empty now, which most were made for it.
  (cd /usr/local/share && rmdir -p applications icons/hicolor/scalable/apps icons/hicolor/scalable/status /etc/xdg/autostart) 2>/dev/null || true
}
app_needs() {
  /usr/bin/python3 -I -c 'import gi; gi.require_version("Gtk", "4.0"); from gi.repository import Gtk; assert Gtk.check_version(4, 8, 0) is None' >/dev/null 2>&1 && return
  case " $(. /etc/os-release 2>/dev/null; echo "${ID:-} ${ID_LIKE:-}") " in
  *" debian "* | *" ubuntu "*) how="apt install python3-gi gir1.2-gtk-4.0 librsvg2-common" ;;
  *" fedora "* | *" rhel "*) how="dnf install python3-gobject gtk4 gobject-introspection librsvg2" ;;
  *" suse "* | *" opensuse "*) how="zypper install python3-gobject python3-gobject-Gdk typelib-1_0-Gtk-4_0 gdk-pixbuf-loader-rsvg" ;;
  *" arch "*) how="pacman -S python-gobject gtk4 librsvg" ;;
  *) how="install Python 3 with GObject (PyGObject) and GTK 4.8 or newer with its introspection data" ;;
  esac
  die "the app needs Python with GObject and GTK 4: $how"
}

case "${1:-install}" in
app)
  [ -x "$bin" ] || die "install vein first: sudo $0"
  [ -f "$(dirname "$0")/app/put.sh" ] || die "the directory app is missing: unpack the whole archive"
  app_needs
  put_app
  who=${SUDO_USER:-${DOAS_USER:-}}
  if [ "$who" = root ] || [ -z "$who" ] || ! "$bin" app allow "$who"; then say "nobody can use the app yet. To allow somebody: sudo vein app allow USER"; fi
  say "the app is in the menu of your desktop, and starts at the next login"
  ;;
install)
  new=$(cd "$(dirname "$0")" && pwd)/vein
  [ -f "$new" ] || die "$new is missing: unpack the whole archive"
  command -v ip >/dev/null || die "the ip command is missing: install iproute2"
  # Wrong processor, or a C library that is too old.
  "$new" help >/dev/null 2>&1 || die "this build does not run here ($(uname -m)): $("$new" help 2>&1 | head -n 1)"
  if [ -n "$unifi" ] && ! [ -c /dev/net/tun ]; then die "the system of this device has no TUN, which vein needs"; fi
  mkdir -p /usr/local/bin "$(dirname "$bin")"
  # Beside it and then renamed: the old one may be running.
  install -m 755 "$new" "$bin.new"
  mv -f "$bin.new" "$bin"
  if command -v restorecon >/dev/null; then restorecon "$bin" || true; fi
  # Before the first start. One that has run, or has a list already, keeps what it has.
  common=$(dirname "$new")/aorta
  if [ -e "$common" ]; then "$bin" --dir "$state" start-with "$common" >/dev/null || true; fi
  if [ -n "$unifi" ]; then put_unifi; fi
  "$bin" --dir "$state" service install
  if [ -d /usr/local/share/vein-app ]; then put_app; fi
  if [ -n "$unifi" ]; then say "the firewall zones of UniFi may not see what comes from a network of Vein. Rules of that network do"; fi
  say "installed. Next: vein join NETWORK"
  ;;
uninstall | purge)
  if [ -x "$bin" ]; then "$bin" service uninstall; fi
  # Some routers keep a port open until somebody removes that, and only the program can. It gives up after a few seconds.
  if [ -x "$bin" ]; then "$bin" --dir "$state" take-back >/dev/null || true; fi
  rm -f "$bin"
  remove_app
  if [ "${1:-}" = purge ]; then rm -rf "$state" "$state-app" /var/lib/vein-console; fi
  if [ -n "$unifi" ]; then remove_unifi; fi
  if [ "${1:-}" = purge ]; then say "removed, with this machine's identity"
  else say "removed. $state still has this machine's identity: ./install.sh purge removes it"; fi
  ;;
esac
