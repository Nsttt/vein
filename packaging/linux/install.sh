#!/bin/sh
# Installs vein on a Linux that runs systemd. Run it as root from the directory it came in.
#   ./install.sh             installs, or upgrades what an earlier run installed, and starts the service
#   ./install.sh uninstall   removes the program and the services, and keeps /var/lib/vein: this machine's identity
#   ./install.sh purge       removes that too, and the users of the console
set -eu
bin=/usr/local/bin/vein
console=/etc/systemd/system/vein-console.service
say() { echo "vein: $*"; }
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
  mkdir -p /usr/local/bin
  # Beside it and then renamed: the old one may be running.
  install -m 755 "$new" "$bin.new"
  mv -f "$bin.new" "$bin"
  if command -v restorecon >/dev/null; then restorecon "$bin" || true; fi
  "$bin" service install
  # Only where somebody has asked for it, and has not turned it off since.
  if [ -f $console ] && systemctl --quiet is-enabled vein-console.service 2>/dev/null; then "$bin" console install; fi
  say "installed. Next: vein join NETWORK"
  ;;
uninstall | purge)
  if [ -x "$bin" ]; then
    if [ -f $console ]; then "$bin" console uninstall; fi
    "$bin" service uninstall
  fi
  rm -f "$bin"
  # systemd keeps what belongs to the console in the second, and the first is a link to it.
  if [ "${1:-}" = purge ]; then rm -rf /var/lib/vein /var/lib/vein-app /var/lib/vein-console /var/lib/private/vein-console; say "removed, with this machine's identity"
  else say "removed. /var/lib/vein still has this machine's identity: ./install.sh purge removes it"; fi
  ;;
esac
