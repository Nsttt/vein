#!/bin/sh
# Installs vein on a Linux that runs systemd. Run it as root from the directory it came in.
#   ./install.sh             installs, or upgrades what an earlier run installed, and starts the service
#   ./install.sh app         installs the app in the tray too, for a desktop, and lets whoever ran sudo use it
#   ./install.sh uninstall   removes the program and the service, and keeps /var/lib/vein: this machine's identity
#   ./install.sh purge       removes that too
set -eu
bin=/usr/local/bin/vein
say() { echo "vein: $*"; }
# The page with a login was a service in earlier versions. Now it runs in a container.
drop_console() {
  old=/etc/systemd/system/vein-console.service
  [ -f $old ] && head -n 1 $old | grep -q '^# Written by vein ' || return 0
  systemctl disable --quiet --now vein-console.service || true
  rm -f $old
  systemctl daemon-reload
  say "the console is no longer a service: run it in a container, see CONSOLE.md. /var/lib/vein-console still has its users"
}
die() { echo "vein: $*" >&2; exit 1; }

case "${1:-install}" in install | app | uninstall | purge) ;; *) sed -n '2,7s/^# \{0,1\}//p' "$0" >&2; exit 2 ;; esac
[ "$(id -u)" = 0 ] || die "run this as root: sudo $0 $*"
[ -d /run/systemd/system ] || die "this system does not run systemd: start \"vein up\" from what it has instead"
if [ -e /usr/lib/systemd/system/vein.service ] || [ -e /lib/systemd/system/vein.service ]; then
  die "vein is installed as a package here: use the package manager"
fi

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
  drop_console
  mkdir -p /usr/local/bin
  # Beside it and then renamed: the old one may be running.
  install -m 755 "$new" "$bin.new"
  mv -f "$bin.new" "$bin"
  if command -v restorecon >/dev/null; then restorecon "$bin" || true; fi
  # Before the first start. One that has run, or has a list already, keeps what it has.
  common=$(dirname "$new")/aorta
  if [ -e "$common" ]; then "$bin" --dir /var/lib/vein start-with "$common" >/dev/null || true; fi
  "$bin" service install
  if [ -d /usr/local/share/vein-app ]; then put_app; fi
  say "installed. Next: vein join NETWORK"
  ;;
uninstall | purge)
  drop_console
  if [ -x "$bin" ]; then "$bin" service uninstall; fi
  # Some routers keep a port open until somebody removes that, and only the program can. It gives up after a few seconds.
  if [ -x "$bin" ]; then "$bin" --dir /var/lib/vein take-back >/dev/null || true; fi
  rm -f "$bin"
  remove_app
  # The last two are of the console that was a service.
  if [ "${1:-}" = purge ]; then rm -rf /var/lib/vein /var/lib/vein-app /var/lib/vein-console /var/lib/private/vein-console; say "removed, with this machine's identity"
  else say "removed. /var/lib/vein still has this machine's identity: ./install.sh purge removes it"; fi
  ;;
esac
