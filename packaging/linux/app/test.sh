#!/bin/bash
# Installs, upgrades and removes the package of the app, and what install.sh does with it, in a container that runs systemd as a
# machine does. What the app does then is in app/linux/test.sh. It takes about ten seconds, and a minute the first time.
#   packaging/linux/app/test.sh        needs docker and out/linux
#   BASE=ubuntu:24.04 packaging/linux/app/test.sh        the same on another Debian or Ubuntu
set -u
here=$(cd "$(dirname "$0")/../../.." && pwd)
box=vein-app-package-test
docker build -q --build-arg BASE="${BASE:-debian:12}" -t vein-app-systemd - >/dev/null <<'END' || exit 1
ARG BASE
FROM $BASE
RUN apt-get update && apt-get install -y --no-install-recommends systemd systemd-sysv dbus iproute2 sudo python3-gi gir1.2-gtk-4.0 librsvg2-common desktop-file-utils && useradd -m ann && useradd -m bob && echo "ann ALL=(ALL) NOPASSWD: ALL" >/etc/sudoers.d/ann && rm -f /usr/sbin/policy-rc.d
STOPSIGNAL SIGRTMIN+3
CMD ["/bin/sh", "-c", "mount --make-rshared / && exec /sbin/init"]
END
docker rm -f $box >/dev/null 2>&1
trap 'docker rm -f $box >/dev/null 2>&1' EXIT
docker run -d --privileged --cgroupns=private --tmpfs /run --tmpfs /tmp --name $box vein-app-systemd >/dev/null || exit 1

passed=0 failed=0
check() { # DESCRIPTION SCRIPT
  local said
  if said=$(docker exec -e VERSION -e DEBS="$debs" $box bash -c "$2" 2>&1); then passed=$((passed + 1)); echo "ok    $1"
  else failed=$((failed + 1)); echo "FAIL  $1"; tail -n 8 <<<"$said" | sed 's/^/      /'; fi
}
files='find /etc /usr /var/lib -xdev ! -path "/var/lib/dpkg/*" ! -path "/var/lib/systemd/*" ! -path "/var/lib/apt/*" ! -path "*/__pycache__*" ! -name "*cache*" | sort'
for ((i = 0; i < 100; i++)); do docker exec $box systemctl is-system-running 2>/dev/null | grep -qE "running|degraded" && break; sleep 0.2; done
docker cp -q "$here/out/linux/." $box:/root/pkg || exit 1
arch=$(docker exec $box dpkg --print-architecture)
debs="/root/pkg/vein_*_$arch.deb /root/pkg/vein-app_*_all.deb"
# The person at the desk has no rights, and may ask how the machine is.
asks() { echo "setpriv --reuid=$1 --regid=$1 --clear-groups"; }
# The app itself, without a display: it gets as far as saying so, which takes Python and GTK.
starts='! vein-app 2>/root/said && grep -q "no desktop here" /root/said'
docker exec $box bash -c "$files >/root/before"

echo "== the .deb"
check "a root login installs it, allows nobody and says how" 'apt-get install -y $DEBS >/root/said 2>&1 && grep -q "sudo vein app allow USER" /root/said && [ "$(vein app list)" = "nobody but administrators" ]'
check "it starts, and belongs to root" "$starts"' && [ "$(stat -L -c "%U %a" /usr/bin/vein-app)" = "root 755" ] && [ -z "$(find /usr/share/vein-app -newer /root/said)" ]'
check "the menu and the start of the desktop know it" 'desktop-file-validate /usr/share/applications/vein.App.desktop /etc/xdg/autostart/vein.App.desktop &&
  grep -qx "Exec=/usr/bin/vein-app" /usr/share/applications/vein.App.desktop && grep -qx "Exec=/usr/bin/vein-app --at-login" /etc/xdg/autostart/vein.App.desktop'
check "who installs it with sudo is allowed, and nobody else" 'dpkg -P vein-app && '"$(asks ann)"' sudo dpkg -i $(echo $DEBS | cut -d" " -f2) &&
  [ "$(vein app list)" = ann ] && '"$(asks ann)"' vein status && ! '"$(asks bob)"' vein status'
check "an upgrade does not allow again whom somebody has forbidden" "vein app forbid ann && $(asks ann)"' sudo dpkg -i $(echo $DEBS | cut -d" " -f2) && [ "$(vein app list)" = "nobody but administrators" ]'
# The service is up before the directory of the app is there, and has no port yet when the app asks for it.
check "both at once, on a machine where the service is slow to start" 'dpkg -P vein-app vein && mkdir -p /etc/systemd/system/vein.service.d &&
  printf "[Service]\nExecStart=\nExecStart=/bin/sh -c \"sleep 1.5; exec /usr/bin/vein --dir /var/lib/vein up\"\n" >/etc/systemd/system/vein.service.d/slow.conf &&
  SUDO_USER=ann dpkg -i $DEBS && '"$(asks ann)"' vein status; r=$?; rm -r /etc/systemd/system/vein.service.d; systemctl daemon-reload; vein app forbid ann; exit $r'
check "pkexec says who it is too" 'dpkg -P vein-app && PKEXEC_UID=$(id -u bob) dpkg -i $(echo $DEBS | cut -d" " -f2) && [ "$(vein app list)" = bob ]'
check "somebody who is not there is no reason to fail" 'dpkg -P vein-app && SUDO_USER=nosuch dpkg -i $(echo $DEBS | cut -d" " -f2) | grep -q "To allow somebody"'
check "it does not go in without vein" '! dpkg -r vein'
check "removes and purges" 'dpkg -P vein-app vein && [ ! -e /var/lib/vein-app ]'
check "nothing is left behind" "$files | diff /root/before -"

echo "== install.sh"
sh_in='cd /root/vein-*-linux-* && ./install.sh'
docker exec $box bash -c "tar -C /root -xzf /root/pkg/vein-*-linux-$arch.tar.gz"
check "the app wants vein first" "! ($sh_in app)"
check "installs, and the one with sudo is allowed" "$sh_in && SUDO_USER=ann ./install.sh app && $starts"' && [ "$(vein app list)" = ann ] && ! [ -e /usr/bin/vein-app ]'
check "the menu and the start of the desktop know it" 'desktop-file-validate /usr/local/share/applications/vein.App.desktop && grep -qx "Exec=/usr/local/bin/vein-app --at-login" /etc/xdg/autostart/vein.App.desktop'
check "an upgrade of vein brings the app along" "echo old >/usr/local/share/vein-app/node.py && $sh_in && $starts"
check "without GTK it says what to install, and changes nothing" "mv /usr/lib/*/girepository-1.0/Gtk-4.0.typelib /root/ && rm -r /usr/local/share/vein-app && ! ($sh_in app) 2>/root/said &&
  grep -q 'apt install python3-gi gir1.2-gtk-4.0' /root/said && [ ! -e /usr/local/share/vein-app ]; r=\$?; mv /root/Gtk-4.0.typelib /usr/lib/*-linux-gnu/girepository-1.0/; exit \$r"
check "uninstalls, and who may use it stays" "$sh_in app && $sh_in uninstall && [ ! -e /usr/local/share/vein-app ] && [ -d /var/lib/vein-app ]"
check "purges" "$sh_in && ./install.sh app && ./install.sh purge && [ ! -e /var/lib/vein-app ]"
check "nothing is left behind" "$files | diff /root/before -"

echo "$passed passed, $failed failed"
[ $failed = 0 ]
