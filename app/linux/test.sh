#!/bin/bash
# Installs the packages of out/linux on Debian 12, Ubuntu 24.04 and Fedora, side by side, and uses the app there: test.py has what
# it does. Needs docker, and packaging/linux/build.sh first. It takes about a minute, and some more the first time.
#   app/linux/test.sh                      all three
#   app/linux/test.sh debian:13 [...]      others
#   SHOTS=DIR app/linux/test.sh            also leaves pictures of the windows in DIR
set -u
here=$(cd "$(dirname "$0")/../.." && pwd)
[ $# -gt 0 ] || set -- debian:12 ubuntu:24.04 fedora:45
out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT

run() { # BASE
  local name=vein-app-test-${1//[^a-z0-9]/-} shots=()
  docker build -q --build-arg BASE="$1" -t "$name" - >/dev/null <<'END' || return 1
ARG BASE
FROM $BASE
# The first four are what the package depends on, and the rest is a desktop to try it on.
RUN if command -v apt-get >/dev/null; then \
    apt-get update && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends python3 python3-gi gir1.2-gtk-4.0 librsvg2-common iproute2 init-system-helpers \
      gir1.2-atspi-2.0 at-spi2-core xvfb openbox xdotool xclip dbus imagemagick procps fonts-dejavu-core adwaita-icon-theme; \
  else \
    dnf install -y --setopt=install_weak_deps=False python3-gobject gtk4 gobject-introspection librsvg2 iproute \
      at-spi2-core xorg-x11-server-Xvfb openbox xdotool xclip dbus-daemon ImageMagick procps-ng dejavu-sans-fonts adwaita-icon-theme util-linux; \
  fi && useradd -m ann
END
  if [ -n "${SHOTS:-}" ]; then mkdir -p "$SHOTS/${1%%:*}" && chmod 777 "$SHOTS/${1%%:*}" && shots=(-v "$(cd "$SHOTS" && pwd)/${1%%:*}:/shots" -e SHOTS=/shots); fi
  docker rm -f "$name" >/dev/null 2>&1
  # A node makes interfaces, and wants to be sure that nobody in a network can pose as a router.
  docker run --rm -i --init --name "$name" --cap-add NET_ADMIN --device /dev/net/tun --sysctl net.ipv6.conf.default.accept_ra=0 \
    -v "$here/out/linux:/packages:ro" -v "$here/app/linux/test.py:/test.py:ro" ${shots[@]+"${shots[@]}"} "$name" bash -s <<'END'
set -e
case $(uname -m) in aarch64) arch=arm64 ;; *) arch=amd64 ;; esac
if command -v dpkg >/dev/null; then
  dpkg -i /packages/vein_*_$arch.deb /packages/vein-app_*_all.deb >/tmp/dpkg.log 2>&1 || { cat /tmp/dpkg.log; exit 1; }
  export APP=/usr/bin/vein-app VEIN_PROGRAM=/usr/bin/vein
else
  # What install.sh does, which wants a systemd that runs. packaging/linux/app/test.sh has that.
  tar -C /tmp -xzf /packages/vein-*-linux-$arch.tar.gz
  install -m 755 /tmp/vein-*/vein /usr/local/bin/
  /tmp/vein-*/app/put.sh "" /usr/local
  export APP=/usr/local/bin/vein-app VEIN_PROGRAM=/usr/local/bin/vein
fi
# A browser that only writes down what it should open.
mkdir -p /home/ann/.local/share/applications /home/ann/.config
printf '#!/bin/sh\necho "$1" >>/home/ann/opened\n' >/usr/local/bin/browser
chmod 755 /usr/local/bin/browser
printf '[Desktop Entry]\nType=Application\nName=Browser\nExec=/usr/local/bin/browser %%u\nMimeType=x-scheme-handler/http;x-scheme-handler/https;\n' >/home/ann/.local/share/applications/browser.desktop
printf '[Default Applications]\nx-scheme-handler/http=browser.desktop\nx-scheme-handler/https=browser.desktop\n' >/home/ann/.config/mimeapps.list
export DISPLAY=:7 LANG=C.UTF-8 GSK_RENDERER=cairo XDG_RUNTIME_DIR=/run/ann
mkdir -m 700 $XDG_RUNTIME_DIR
chown -R ann /home/ann $XDG_RUNTIME_DIR
Xvfb $DISPLAY -screen 0 1100x800x24 -ac >/dev/null 2>&1 &
for ((i = 0; i < 100; i++)); do ! xdotool getdisplaygeometry >/dev/null 2>&1 || break; sleep 0.1; done
openbox >/dev/null 2>&1 &
DBUS_SESSION_BUS_ADDRESS=$(setpriv --reuid=ann --regid=ann --clear-groups env HOME=/home/ann dbus-daemon --session --fork --print-address 2>/dev/null)
export DBUS_SESSION_BUS_ADDRESS
# The libraries below Python can crash it, and then it prints nothing by itself.
python3 -X faulthandler /test.py 2>&1 | { grep -v "dbus-daemon\|dbind-WARNING\|^$" || :; }
code=${PIPESTATUS[0]}
[ "$code" -lt 128 ] || echo "FAIL  signal $((code - 128)) ended the test itself"
exit "$code"
END
}

for base in "$@"; do (run "$base"; echo $? >"$out/${base//[^a-z0-9]/-}.code") >"$out/${base//[^a-z0-9]/-}" 2>&1 & done
wait
bad=0
for base in "$@"; do
  f=$out/${base//[^a-z0-9]/-}
  echo "== $base"
  cat "$f"
  [ "$(cat "$f.code")" = 0 ] || bad=1
done
exit $bad
