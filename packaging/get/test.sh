#!/bin/bash
# Installs Vein with install.sh as people do, through a pipe from a web server, in a container that runs systemd as a machine does. Then releases
# that it has to refuse, and systems that want another package.
#   packaging/get/test.sh        needs docker, ssh-keygen and out/linux. BASE is as for packaging/linux/test.sh
# The packages are real. The release around them is made up and signed with keys that are thrown away.
set -u
here=$(cd "$(dirname "$0")/../.." && pwd)
box=vein-get-$$
image=$(docker build -q --build-arg BASE="${BASE:-debian:trixie-slim}" - <<'END'
ARG BASE
FROM $BASE
RUN apt-get update && apt-get install -y --no-install-recommends systemd systemd-sysv systemd-resolved dbus iproute2 procps curl openssh-client && rm -rf /var/lib/apt/lists/* /usr/sbin/policy-rc.d
STOPSIGNAL SIGRTMIN+3
CMD ["/bin/sh", "-c", "mount --make-rshared / && exec /sbin/init"]
END
) || exit 1
work=$(mktemp -d /tmp/vget.XXXX)
clean() { docker rm -f $box $box-web >/dev/null 2>&1; docker network rm $box >/dev/null 2>&1; rm -rf "$work"; }
trap clean EXIT
"$here/packaging/get/made-up.sh" "$work/web" http://web "$here"/out/linux/*.deb "$here"/out/linux/*.tar.gz || exit 1
chmod -R a+rX "$work"
docker network create $box >/dev/null || exit 1
# Copied and not mounted, since Docker on a Mac may not see this directory.
docker create --network $box --network-alias web --name $box-web busybox:1.37 httpd -f -h /srv >/dev/null && docker cp -q "$work/web" $box-web:/srv && docker start $box-web >/dev/null || exit 1
docker run -d --network $box --privileged --cgroupns=private --tmpfs /run --tmpfs /tmp --name $box "$image" >/dev/null || exit 1

passed=0 failed=0
in_box() { docker exec $box bash -c "$1"; }
check() { # DESCRIPTION SCRIPT
  local said
  if said=$(in_box "$2" 2>&1); then passed=$((passed + 1)); echo "ok    $1"
  else failed=$((failed + 1)); echo "FAIL  $1"; tail -n 8 <<<"$said" | sed 's/^/      /'; fi
}
for ((i = 0; i < 150; i++)); do in_box 'systemctl is-system-running | grep -qE "running|degraded"' 2>/dev/null && break; sleep 0.2; done
get() { echo "curl -fsSL http://web/$1/install.sh | sh -s -- ${2:-}"; } # RELEASE [app]
nothing='! ls -d /usr/bin/vein /usr/local/bin/vein /data/vein /var/lib/vein /var/lib/vein-install* 2>/dev/null | grep .'
refuses() { check "$1" "if { $2; } >/root/said 2>&1; then echo 'it said that all is well:'; cat /root/said; exit 1; fi; cat /root/said; grep -q '$3' /root/said && $nothing"; } # DESCRIPTION SCRIPT WORDS
running='for ((i = 0; i < 100; i++)); do vein status >/dev/null 2>&1 && break; sleep 0.1; done; [ "$(systemctl is-active vein)" = active ] && vein status && ! ls -d /var/lib/vein-install* 2>/dev/null'

refuses "a list that a stranger signed" "$(get stranger)" "nobody we know has signed"
refuses "a list that somebody changed, to fit another package" "$(get changed)" "nobody we know has signed"
refuses "a list that is older than 90 days" "$(get old)" "more than 90 days ago"
refuses "a release that is older than the one of the site" "$(get before)" "99.0.0 is out already"
refuses "a package that is not the one on the list" "$(get bent)" "is not the file that was signed"
refuses "a package that would fill the disk" "$(get large)" "was not loaded"
refuses "a release without a signature" "$(get unsigned)" "was not loaded"
refuses "another word than app" "$(get good apps)" "none of the choices"
refuses "somebody who is not root" "curl -fsSL http://web/good/install.sh | setpriv --reuid=1000 --regid=1000 --clear-groups sh" "run this as root"
refuses "a machine without ssh-keygen" "mv /usr/bin/ssh-keygen /root/; $(get good); r=\$?; mv /root/ssh-keygen /usr/bin/; (exit \$r)" "ssh-keygen is missing"
check "half a script does nothing" "curl -fsSL http://web/good/install.sh >/root/all; for n in 500 3000 5000 \$((\$(wc -c </root/all) - 10)); do head -c \$n /root/all | sh >/dev/null 2>&1; done; $nothing"
# Programs that say what this machine is not.
fake() { echo "printf '#!/bin/sh\n$2\n' >/usr/local/bin/$1 && chmod 755 /usr/local/bin/$1"; } # NAME LINE
refuses "a processor without a package" "$(fake dpkg 'echo riscv64'); $(get good); r=\$?; rm /usr/local/bin/dpkg; (exit \$r)" "no package for this processor: riscv64"
refuses "a TrueNAS, and names its page" "$(fake midclt :); $(get good); r=\$?; rm /usr/local/bin/midclt; (exit \$r)" "docs/machine/truenas/"
refuses "a system that is no Linux and no Mac" "$(fake uname 'echo FreeBSD'); $(get good); r=\$?; rm /usr/local/bin/uname; (exit \$r)" "no package for FreeBSD"

check "installs the package on Debian and Ubuntu" "$(get good) && dpkg -s vein | grep -qx 'Status: install ok installed' && $running && vein id >/root/id"
check "the same command again keeps the identity" "$(get good) && $running && vein id | diff - /root/id"
# Its GTK is large, and packaging/linux/app/test.sh installs it.
check "app takes the package of the app too" "$(fake apt-get 'echo "$@" >>/root/asked'); $(get good app); r=\$?; rm /usr/local/bin/apt-get; cat /root/asked; [ \$r = 0 ] && grep -qE '^install -y [^ ]*/vein_[^ ]*\.deb [^ ]*/vein-app_[^ ]*_all\.deb\$' /root/asked"
in_box 'apt-get purge -y vein' >/dev/null 2>&1
check "installs the archive on another Linux" "cp /etc/os-release /root/os; rm /etc/os-release; echo ID=arch >/etc/os-release; $(get good) && [ -x /usr/local/bin/vein ] && ! dpkg -s vein 2>/dev/null | grep -q 'ok installed' && $running && vein id >/root/id"
check "the same command again keeps that identity too" "$(get good) && $running && vein id | diff - /root/id; r=\$?; rm /etc/os-release; cp /root/os /etc/os-release; exit \$r"
in_box "systemctl disable --now vein; rm -rf /usr/local/bin/vein /etc/systemd/system/vein.service /var/lib/vein; systemctl daemon-reload" >/dev/null 2>&1
refuses "the app on a UniFi gateway" "$(fake ubnt-device-info :); mkdir -p /data; $(get good app)" "this is a UniFi gateway"
check "installs into /data on a UniFi gateway, though it is a Debian" "$(get good); r=\$?; [ \$r = 0 ] && [ -x /data/vein/vein ] && ! dpkg -s vein 2>/dev/null | grep -q 'ok installed' && $running"
echo "$passed passed, $failed failed"
[ $failed = 0 ]
