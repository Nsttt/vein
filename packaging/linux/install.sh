#!/bin/sh
# Installs vein on a Linux that runs systemd. Run it as root from the directory it came in.
#   ./install.sh             installs, or upgrades what an earlier run installed, and starts the service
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

case "${1:-install}" in install | uninstall | purge) ;; *) sed -n '2,6s/^# \{0,1\}//p' "$0" >&2; exit 2 ;; esac
[ "$(id -u)" = 0 ] || die "run this as root: sudo $0 $*"
[ -d /run/systemd/system ] || die "this system does not run systemd: start \"vein up\" from what it has instead"
if [ -e /usr/lib/systemd/system/vein.service ] || [ -e /lib/systemd/system/vein.service ]; then
  die "vein is installed as a package here: use the package manager"
fi

case "${1:-install}" in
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
  "$bin" service install
  say "installed. Next: vein join NETWORK"
  ;;
uninstall | purge)
  drop_console
  if [ -x "$bin" ]; then "$bin" service uninstall; fi
  rm -f "$bin"
  # The last two are of the console that was a service.
  if [ "${1:-}" = purge ]; then rm -rf /var/lib/vein /var/lib/vein-app /var/lib/vein-console /var/lib/private/vein-console; say "removed, with this machine's identity"
  else say "removed. /var/lib/vein still has this machine's identity: ./install.sh purge removes it"; fi
  ;;
esac
