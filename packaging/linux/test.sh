#!/bin/bash
# Installs, upgrades, reboots, kills and removes what build.sh made, in a container that runs systemd as a machine does.
#   packaging/linux/test.sh        needs docker and out/linux
#   BASE=debian:bookworm-slim packaging/linux/test.sh        the same on another Debian or Ubuntu
set -u
here=$(cd "$(dirname "$0")/../.." && pwd)
box=vein-package-test
docker build -q --build-arg BASE="${BASE:-debian:trixie-slim}" -t vein-systemd - >/dev/null <<'END' || exit 1
ARG BASE
FROM $BASE
RUN apt-get update && apt-get install -y --no-install-recommends systemd systemd-sysv systemd-resolved dbus iproute2 procps curl && rm -rf /var/lib/apt/lists/* /usr/sbin/policy-rc.d
STOPSIGNAL SIGRTMIN+3
# As on a machine. systemd leaves this alone in a container, and then a service does not see its credentials.
CMD ["/bin/sh", "-c", "mount --make-rshared / && exec /sbin/init"]
END
clean() { docker rm -f $box >/dev/null 2>&1; docker network rm $box >/dev/null 2>&1; }
clean; trap clean EXIT
# Alone on its network, or it could get another address when it restarts.
docker network create $box >/dev/null || exit 1
docker run -d --network $box --privileged --cgroupns=private --tmpfs /run --tmpfs /tmp --name $box vein-systemd >/dev/null || exit 1

passed=0 failed=0
in_box() { docker exec $box bash -c "$1"; }
check() { # DESCRIPTION SCRIPT
  local said
  if said=$(in_box "$2" 2>&1); then passed=$((passed + 1)); echo "ok    $1"
  else failed=$((failed + 1)); echo "FAIL  $1"; tail -n 8 <<<"$said" | sed 's/^/      /'; fi
}
wait_for() { # SECONDS SCRIPT
  for ((i = 0; i < $1 * 5; i++)); do in_box "$2" >/dev/null 2>&1 && return; sleep 0.2; done
  echo "FAIL  gave up waiting for: $2"; failed=$((failed + 1))
}
# Everything an install could leave behind: files, and what the kernel and the resolver were told. Cached and logged
# things change by themselves.
snapshot() {
  in_box "find /etc /usr /var/lib /opt -xdev ! -path '/var/lib/dpkg/*' ! -path '/var/lib/systemd/*' ! -path '*/__pycache__*' | sort
    find /var/lib/systemd/deb-systemd-helper-* 2>/dev/null; ip -o link show | sed 's/ qdisc.*//; s/@if[0-9]*//'
    ip route show table all; ip -6 route show table all; ip rule; ip -6 rule; resolvectl status --no-pager
    systemctl list-unit-files --no-pager | grep vein; ls -d /run/systemd/resolve/netif/* 2>/dev/null; dpkg -l | grep -w vein" >"$1"
}
before=$(mktemp) after=$(mktemp)
unchanged() {
  snapshot "$after"
  if diff "$before" "$after" >/dev/null; then passed=$((passed + 1)); echo "ok    $1"
  else failed=$((failed + 1)); echo "FAIL  $1"; diff "$before" "$after" | head -n 20 | sed 's/^/      /'; fi
}

# It is active a moment before it answers, and longer on a busy machine.
running='for ((i = 0; i < 100; i++)); do vein status >/dev/null 2>&1 && break; sleep 0.1; done; [ "$(systemctl is-active vein)" = active ] && vein status'
up='ip -4 addr show dev vein0 | grep -q 10.9.0.1/24'
# Who it is, and what somebody allowed the network.
same='[ "$(vein id)" = "$(cat /root/id)" ] && [ "$(vein get $(cat /root/net) allowGlobal)" = 1 ]'
# The name that vein.conf gives this machine, as its controller hears it.
named='for ((i = 0; i < 50; i++)); do vein net members home | grep -q "box (Linux" && break; sleep 0.1; done; vein net members home | grep "box (Linux"'
# An opening that a router keeps forever. The one of this network answers nothing.
left='printf "{\"openings\":[{\"router\":\"%s\",\"device\":\"uuid:1\",\"outside\":31234,\"inside\":\"10.0.0.2\",\"port\":9797,\"name\":\"Vein 0123456789ab\"}]}" "$(ip route show default | cut -d" " -f3)" >/var/lib/vein/openings.json'
in_time='[ $((SECONDS - from)) -le 20 ] && grep -q "UDP port 31234 to 10.0.0.2:9797" /root/said'
start_network='vein net new home 10.9.0.0/24 open >/root/net && vein join $(cat /root/net) && vein set $(cat /root/net) allowGlobal=1 && vein id >/root/id'
kill_it='p=$(systemctl show vein -p MainPID --value); kill -9 $p; ip route add 203.0.113.9 dev lo proto 118; echo $p >/root/pid'
back='p=$(systemctl show vein -p MainPID --value); [ $p != 0 ] && [ $p != $(cat /root/pid) ] && '

boot() { wait_for 30 'systemctl is-system-running | grep -qE "running|degraded"'; }
boot
arch=$(in_box 'dpkg --print-architecture && useradd -m ann')
docker cp -q "$here/out/linux/." $box:/root/pkg || exit 1
snapshot "$before"

ann='setpriv --reuid=ann --regid=ann --init-groups'

echo "== the .deb"
# With the users of a console, which a purge has to take.
check "installs" "dpkg -i /root/pkg/vein_*_$arch.deb && install -D -m 600 /dev/null /var/lib/vein-console/users.json"
wait_for 5 "$running"
# Out of the packages themselves, since the small images of Debian install no documents.
check "no link in the documents leads to a file that is not there" "mkdir /root/docs && dpkg-deb -x /root/pkg/vein_*_$arch.deb /root/docs && tar -C /root/docs -xzf /root/pkg/vein-*-linux-$arch.tar.gz &&"'
  for d in /root/docs/usr/share/doc/vein /root/docs/vein-*; do
    cd "$d" && [ -e index.md ] && [ -e console.md ] || exit 1
    for f in $(grep -ohE "\]\([^)#[:space:]]+" *.md | cut -c3- | grep -v "^https*:" | sort -u); do [ -e "$f" ] || { echo "$d: $f"; exit 1; }; done
  done'
check "the license is where Debian wants it, and in the archive" "grep -q '^MIT License' /usr/share/doc/vein/copyright && tar -xzOf /root/pkg/vein-*-linux-$arch.tar.gz --wildcards '*/LICENSE' | cmp - /usr/share/doc/vein/copyright"
check "runs at once and at boot" "$running && systemctl is-enabled vein"
check "vein service status agrees" 'vein service status | grep -qi running'
check "makes a network and joins it" "$start_network"
wait_for 5 "$up"
check "nobody else can read the state" '[ "$(stat -c %a /var/lib/vein)" = 700 ]'
check "a user may not use it, until root says so" "! $ann vein status 2>/root/said && grep -q 'sudo vein app allow' /root/said && vein app allow ann && $ann vein status"
check "killed" "$kill_it"
# Its interface has the address all the time.
wait_for 8 "$back vein status && $up"
check "a killed node comes back, still joined" "$back $up && $same"
check "and what it left in the route table is gone" '[ -z "$(ip route show proto 118)" ]'
check "on another port the user still finds it" "echo '{\"port\": 9811}' >/var/lib/vein/vein.conf && systemctl restart vein && sleep 1 && $ann vein status && [ \$(cat /var/lib/vein-app/port) = 9811 ]; r=\$?; rm /var/lib/vein/vein.conf; systemctl restart vein; exit \$r"
docker restart -t 20 $box >/dev/null; boot
wait_for 10 "$up"
check "still joined after a reboot, as the same node" "$up && $same && $ann vein status"
# As Docker makes one for a container, but in here, and a bridge.
built='ip link show card && ip -o link show dev vein0 | grep "master br9"'
check "somebody builds on the interface" "ip link add br9 type bridge && ip link set vein0 master br9 && ip link add link br9 name br9.5 type vlan id 5 && ip link add link br9.5 name card type macvlan mode bridge && $built"
check "a new version installs" "echo '{\"machineName\": \"box\"}' >/var/lib/vein/vein.conf && cd /root && dpkg-deb -R pkg/vein_*_$arch.deb new && sed -i 's/^Version: .*/&.1/' new/DEBIAN/control &&
  dpkg-deb -b new new.deb && systemctl show vein -p MainPID --value >/root/pid && dpkg -i new.deb"
wait_for 5 "$back $up"
check "the upgrade restarted it, still joined and with its settings" "$back $up && $same && $named && $ann vein status"
check "and what is built on its interface is still there" "$built && ip link del br9"
check "an upgrade leaves a service the user turned off alone" "systemctl disable --now vein && dpkg -i /root/new.deb && ! systemctl is-active vein && ! systemctl is-enabled vein"
in_box 'systemctl enable --now vein' >/dev/null 2>&1
check "a node in a directory of its own" "vein --dir /srv/node service install && vein --dir /srv/node net new home 10.9.1.0/24 && vein --dir /srv/node app allow ann && systemctl restart vein && sleep 1 && $ann vein --dir /srv/node status"
check "stays there through an upgrade" "dpkg -i /root/new.deb && sleep 1 && vein --dir /srv/node status && systemctl show vein -p ExecStart | grep -q /srv/node"
check "removes" 'dpkg -r vein && ! systemctl is-active vein && ! ip link show vein0 && ! [ -e /usr/bin/vein ]'
check "and the service" '! systemctl list-unit-files | grep vein && ! find /etc/systemd | grep vein && rm -r /srv/node /srv/node-app'
check "the identity stays" '[ -s /var/lib/vein/identity ]'
check "installs again as the same node" "dpkg -i /root/new.deb && sleep 1 && $same && systemctl is-enabled vein && $ann vein status"
wait_for 5 "$up"
check "purges, though a router that has an opening of ours does not answer, and says which" "$left && from=\$SECONDS && dpkg -P vein >/root/said 2>&1 && $in_time && grep -q '\"outside\":31234' /root/said && ! [ -e /var/lib/vein ]"
unchanged "nothing is left behind"

echo "== a package with a list of common hearts"
# Made by the program itself. Nobody answers at such an address.
check "two lists, and a package with one" "for l in common own; do mkdir /root/\$l && cd /root/\$l && v=/root/docs/usr/bin/vein && \$v --dir /root/\$l/node artery init --aorta 203.0.113.5:9797 && \$v artery sign aorta.json || exit 1; done
  cd /root && dpkg-deb -R new.deb listed && install -D -m 644 common/aorta listed/usr/share/vein/aorta && dpkg-deb -b listed listed.deb && ! cmp -s common/aorta own/aorta"
check "a machine that is new starts with it" "dpkg -i /root/listed.deb && $running && cmp /root/common/aorta /var/lib/vein/aorta && vein status --json | grep -q '\"aorta\":\"[^\"]'"
check "an update does not bring it back to who has taken it away" 'rm /var/lib/vein/aorta && dpkg -i /root/listed.deb && ! [ -e /var/lib/vein/aorta ]'
check "a list that was there first stays" "dpkg -P vein && mkdir -m 700 /var/lib/vein && cp /root/own/aorta /var/lib/vein/ && dpkg -i /root/listed.deb && $running && cmp /root/own/aorta /var/lib/vein/aorta"
check "a damaged list is said, and stops nobody" "dpkg -P vein && echo damaged >/root/listed/usr/share/vein/aorta && dpkg-deb -b /root/listed /root/damaged.deb && dpkg -i /root/damaged.deb >/root/said 2>&1 && grep -q 'not a signed aorta' /root/said && $running && ! [ -e /var/lib/vein/aorta ]"
check "purges" 'dpkg -P vein && ! [ -e /var/lib/vein ] && ! [ -e /usr/share/vein ]'
unchanged "nothing is left behind"

echo "== install.sh"
sh_in="cd /root/vein-*-linux-$arch && ./install.sh"
in_box "tar -C /root -xzf /root/pkg/vein-*-linux-$arch.tar.gz"
check "installs" "$sh_in"
check "runs at once and at boot" "$running && systemctl is-enabled vein"
check "makes a network and joins it" "$start_network"
check "killed" "$kill_it"
# Its interface has the address all the time.
wait_for 8 "$back vein status && $up"
check "a killed node comes back, still joined" "$back $up && $same"
docker restart -t 20 $box >/dev/null; boot
wait_for 10 "$up"
check "still joined after a reboot, as the same node" "$up && $same"
check "installing again restarts it, still joined and with its settings" "echo '{\"machineName\": \"box\"}' >/var/lib/vein/vein.conf && systemctl show vein -p MainPID --value >/root/pid && $sh_in && sleep 1 && $back $up && $same && $named"
check "stops and starts" 'vein service stop && ! systemctl is-active vein && vein service start && systemctl is-active vein'
check "a program that a user could replace does not become the service" "install -d -o 1000 /srv/user && cp /usr/local/bin/vein /srv/user/ &&
  ! /srv/user/vein service install 2>/root/said && grep -q 'other users can change /srv/user' /root/said && rm -r /srv/user && $running"
check "nor does a state directory that a user could swap" "install -d -o 1000 /srv/user && ! vein --dir /srv/user/state service install 2>/root/said &&
  grep -q 'other users can change /srv/user' /root/said && rm -r /srv/user && $running"
check "the package takes over from it" "dpkg -i /root/pkg/vein_*_$arch.deb && sleep 1 && $same && [ ! -e /etc/systemd/system/vein.service ] &&
  systemctl show vein -p ExecStart | grep -q /usr/bin/vein"
check "install.sh does not touch a package" "! ($sh_in uninstall)"
check "back to install.sh, as the same node" "dpkg -r vein && rm -f /usr/local/bin/vein && $sh_in && $same"
check "uninstalls" "$sh_in uninstall && ! systemctl is-active vein && ! ip link show vein0 && ! [ -e /usr/local/bin/vein ] && ! find /etc/systemd | grep vein"
check "the identity stays" '[ -s /var/lib/vein/identity ]'
check "purges" "$sh_in && vein app allow ann && $left && from=\$SECONDS && $sh_in purge >/root/said 2>&1 && $in_time && ! [ -e /var/lib/vein ]"
check "with a list of common hearts beside it, a new machine starts with that" "cp /root/common/aorta /root/vein-*-linux-$arch/ && $sh_in && $running && cmp /root/common/aorta /var/lib/vein/aorta"
check "and an update does not bring it back" "rm /var/lib/vein/aorta && $sh_in && ! [ -e /var/lib/vein/aorta ] && $sh_in purge"
check "a damaged one stops nobody" "echo damaged | tee /root/vein-*-linux-$arch/aorta && $sh_in >/root/said 2>&1 && grep -q 'not a signed aorta' /root/said && $running && ! [ -e /var/lib/vein/aorta ] && $sh_in purge"
in_box 'dpkg -P vein' >/dev/null 2>&1
unchanged "nothing is left behind"

echo "== a UniFi gateway"
# What install.sh knows one by, and /data on a disk of its own, as the larger ones have it. A firmware update makes the system anew but for /etc and
# /data. A real one keeps /etc on a layer of its own, but nobody has seen a real update yet.
in_box "printf '#!/bin/sh\\necho UniFi\\n' >/usr/bin/ubnt-device-info && chmod 755 /usr/bin/ubnt-device-info && mkdir -p /ssd1/.data && ln -s /ssd1/.data /data"
snapshot "$before"
check "installs" "$sh_in"
check "all of it is in /data" "$running && [ -s /data/vein/state/identity ] && ! [ -e /var/lib/vein ] && systemctl show vein -p ExecStart | grep -q /ssd1/.data/vein/vein"
check "its disk has to be there first" "systemctl show vein -p RequiresMountsFor | grep -q /ssd1/.data/vein/state"
check "makes a network and joins it" "$start_network"
wait_for 5 "$up"
check "no app there" "! ($sh_in app)"
check "a firmware update" 'rm -r /usr/local/bin && ! command -v vein'
docker restart -t 20 $box >/dev/null; boot
wait_for 10 "$up"
check "still joined after it, as the same node and with the command" "$up && $same && $running"
check "an update that takes the units too, and the script that is still there" "rm -rf /usr/local/bin /etc/tmpfiles.d/vein.conf /etc/systemd/system/vein.service /etc/systemd/system/*/vein.service && systemctl daemon-reload && systemctl kill vein; sh /data/vein/install.sh && $running && $same"
wait_for 5 "$up"
check "installing again keeps it joined" "$sh_in && sleep 1 && $running && $same"
check "uninstalls, and the identity stays" "sh /data/vein/install.sh uninstall && ! systemctl is-active vein && [ \"\$(ls /data/vein)\" = state ] && [ -s /data/vein/state/identity ]"
check "installs again as the same node" "$sh_in && $running && $same"
check "purges" "vein app allow ann && $sh_in purge && ! [ -e /data/vein ]"
unchanged "nothing is left behind"

rm -f "$before" "$after"
echo "$passed passed, $failed failed"
[ $failed = 0 ]
