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
docker rm -f $box >/dev/null 2>&1
trap 'docker rm -f $box >/dev/null 2>&1' EXIT
docker run -d --privileged --cgroupns=private --tmpfs /run --tmpfs /tmp --name $box vein-systemd >/dev/null || exit 1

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

running='[ "$(systemctl is-active vein)" = active ] && vein status'
up='ip -4 addr show dev vein0 | grep -q 10.9.0.1/24'
same='[ "$(vein id)" = "$(cat /root/id)" ]'
# The console, asked as a browser would ask it.
docker exec -i $box bash -c 'cat >/usr/local/sbin/console-login && chmod 755 /usr/local/sbin/console-login' <<'END'
#!/bin/sh
# USER PASSWORD: logs in, and fails unless the console shows the network "home" then.
at=http://127.0.0.1:9798
[ "$(curl -s -m 5 -c /root/jar -o /dev/null -w '%{http_code}' -H "Origin: $at" -d "{\"user\":\"$1\",\"password\":\"$2\"}" $at/console/login)" = 200 ] || exit 1
curl -s -m 5 -b /root/jar $at/api/controller/network | grep -q '"name":"home"'
END
console='systemctl is-active vein-console && systemctl is-enabled vein-console && console-login admin "$(cat /root/password)"'
install_console='vein console install >/root/said && grep -q "started: http://127.0.0.1:9798$" /root/said && ! grep -q waits /root/said &&
  sed -n "s/^password: //p" /root/said >/root/password && [ -s /root/password ]'
console_pid='systemctl show vein-console -p MainPID --value'

start_network='vein join $(vein net new home 10.9.0.0/24 open) && vein id >/root/id'
kill_it='p=$(systemctl show vein -p MainPID --value); kill -9 $p; ip route add 203.0.113.9 dev lo proto 118; echo $p >/root/pid'
back='p=$(systemctl show vein -p MainPID --value); [ $p != 0 ] && [ $p != $(cat /root/pid) ] && '

boot() { wait_for 30 'systemctl is-system-running | grep -qE "running|degraded"'; }
boot
arch=$(in_box 'dpkg --print-architecture')
docker cp -q "$here/out/linux/." $box:/root/pkg || exit 1
snapshot "$before"

echo "== the .deb"
check "installs" "dpkg -i /root/pkg/vein_*_$arch.deb"
wait_for 5 "$running"
check "runs at once and at boot" "$running && systemctl is-enabled vein"
check "vein service status agrees" 'vein service status | grep -qi running'
check "makes a network and joins it" "$start_network"
wait_for 5 "$up"
check "nobody else can read the state" '[ "$(stat -c %a /var/lib/vein)" = 700 ]'
check "the console is off until somebody asks for it" '! systemctl is-active vein-console && ! systemctl is-enabled vein-console && [ ! -e /var/lib/vein-console ]'
check "vein console install starts it and prints the password" "$install_console && [ ! -e /etc/systemd/system/vein-console.service ]"
check "somebody can log in, and sees the network" "$console && ! console-login admin wrong-password"
check "it is not root, and has no rights" 'p=/proc/$('"$console_pid"')/status; ! grep -q "^Uid:.*\<0\>" $p && grep -q "^CapBnd:.0*$" $p && grep -q "^NoNewPrivs:.1" $p'
check "it cannot read the state of the node, by user or by unit" 'p=$('"$console_pid"') u=$(stat -c %u /proc/$p) && [ $u != 0 ] && test -r /var/lib/vein/identity &&
  ! setpriv --reuid=$u --regid=$u --clear-groups test -x /var/lib/vein && ! nsenter -t $p -m test -e /var/lib/vein/identity'
check "only it and root can read its files" '[ "$(stat -L -c %a /var/lib/vein-console)" = 700 ] && [ "$(stat -c %a:%u /var/lib/vein-console/users.json)" = 600:$(stat -c %u /proc/$('"$console_pid"')) ]'
check "root adds a user while it runs" 'echo bobs-password | vein console user add bob viewer && console-login bob bobs-password && vein console user list | grep -q "^bob .*viewer"'
check "changes the password" 'echo bobs-new-password | vein console user password bob && console-login bob bobs-new-password && ! console-login bob bobs-password'
check "and removes the user again" 'vein console user remove bob && ! console-login bob bobs-new-password'
check "root adds a user while it is stopped" 'systemctl stop vein-console && echo anns-password | vein console user add ann viewer && systemctl start vein-console'
wait_for 5 'console-login ann anns-password'
check "who can log in once it runs" 'console-login ann anns-password'
check "a new token of the node" 't=/var/lib/vein/controllertoken.secret; cp $t /root/token && rm $t && systemctl restart vein'
wait_for 10 "$console"
check "reaches the console" "! cmp -s /root/token /var/lib/vein/controllertoken.secret && $console"
check "the node stops and starts" 'vein service stop && ! systemctl is-active vein-console && vein service start'
wait_for 10 "$console"
check "and the console with it" "$console"
check "installing it again keeps the users and restarts it" "$console_pid"' >/root/pid && vein console install >/root/said && grep -q "users are those from before" /root/said &&
  ! grep -q password /root/said && [ "$('"$console_pid"')" != "$(cat /root/pid)" ] && '"$console"' && console-login ann anns-password'
check "a mistake in console.conf stops the install, and not the console" 'echo "{\"lisen\": []}" >/var/lib/vein-console/console.conf && ! vein console install 2>/root/said &&
  grep -q "console.conf: \"lisen\" is not a setting" /root/said && '"$console"'; r=$?; rm /var/lib/vein-console/console.conf; exit $r'
check "killed, without its token" "$kill_it; rm /var/lib/vein/controllertoken.secret"
wait_for 8 "$back $up"
check "a killed node comes back, still joined" "$back $up && $same"
wait_for 10 "$console"
check "and the console gets its new token" "$console"
check "and what it left in the route table is gone" '[ -z "$(ip route show proto 118)" ]'
docker restart -t 20 $box >/dev/null; boot
wait_for 10 "$up"
check "still joined after a reboot, as the same node" "$up && $same"
wait_for 10 "$console"
check "the console comes back too" "$console"
check "a new version installs" "$console_pid >/root/console_pid; cd /root && dpkg-deb -R pkg/vein_*_$arch.deb new && sed -i 's/^Version: .*/&.1/' new/DEBIAN/control &&
  dpkg-deb -b new new.deb && systemctl show vein -p MainPID --value >/root/pid && dpkg -i new.deb"
wait_for 5 "$back $up"
check "the upgrade restarted it, still joined" "$back $up && $same"
wait_for 10 "$console"
check "and the console, which keeps its users" "$console && console-login ann anns-password && [ \"\$($console_pid)\" != \"\$(cat /root/console_pid)\" ]"
check "an upgrade leaves services the user turned off alone" "vein console uninstall && systemctl disable --now vein && dpkg -i /root/new.deb &&
  ! systemctl is-active vein && ! systemctl is-enabled vein && ! systemctl is-active vein-console && ! systemctl is-enabled vein-console"
in_box 'systemctl enable --now vein' >/dev/null 2>&1
check "uninstalling the console kept its users" 'vein console user list | grep -q ^ann && vein console install | grep -q "users are those from before"'
wait_for 5 "$console"
check "a node in a directory of its own, with its console" 'vein --dir /srv/node service install && vein --dir /srv/node net new home 10.9.1.0/24 && vein --dir /srv/node console install'
wait_for 5 "$console"
check "stays there through an upgrade" "dpkg -i /root/new.deb && sleep 1 && vein --dir /srv/node status && systemctl show vein -p ExecStart | grep -q /srv/node && $console"
check "removes" 'dpkg -r vein && ! systemctl is-active vein && ! systemctl is-active vein-console && ! ip link show vein0 && ! [ -e /usr/bin/vein ]'
check "and both services" '! systemctl list-unit-files | grep vein && ! find /etc/systemd | grep vein && rm -r /srv/node'
check "the identity stays, and the users of the console" '[ -s /var/lib/vein/identity ] && [ -s /var/lib/vein-console/users.json ]'
check "installs again as the same node" "dpkg -i /root/new.deb && sleep 1 && $same && systemctl is-enabled vein"
wait_for 5 "$up"
check "with the console off, and its users for when it is on" '! systemctl is-enabled vein-console && vein console install | grep -q "users are those from before"'
wait_for 5 "$console"
check "purges" 'dpkg -P vein && ! [ -e /var/lib/vein ] && ! systemctl is-active vein-console'
unchanged "nothing is left behind"

echo "== install.sh"
sh_in="cd /root/vein-*-linux-$arch && ./install.sh"
in_box "tar -C /root -xzf /root/pkg/vein-*-linux-$arch.tar.gz"
check "a console without a node waits for one" 'install -m 755 /root/vein-*/vein /usr/local/bin/ && vein console install >/root/said && grep -q "waits for the node" /root/said &&
  sed -n "s/^password: //p" /root/said >/root/password && [ -s /root/password ] && head -n 1 /etc/systemd/system/vein-console.service | grep -q "Written by vein console install"'
check "installs" "$sh_in"
check "runs at once and at boot" "$running && systemctl is-enabled vein"
check "makes a network and joins it" "$start_network"
wait_for 10 "$console"
check "the console has found the node" "$console"
check "killed" "$kill_it"
wait_for 8 "$back $up"
check "a killed node comes back, still joined" "$back $up && $same"
docker restart -t 20 $box >/dev/null; boot
wait_for 10 "$up"
check "still joined after a reboot, as the same node" "$up && $same"
wait_for 10 "$console"
check "the console comes back too" "$console"
check "installing again restarts it, still joined" "systemctl show vein -p MainPID --value >/root/pid && $sh_in && sleep 1 && $back $up && $same"
wait_for 5 "$console"
check "and the console, which keeps its users" "$console"
check "stops and starts" 'vein service stop && ! systemctl is-active vein && vein service start && systemctl is-active vein'
check "a program that a user could replace does not become the service" "install -d -o 1000 /srv/user && cp /usr/local/bin/vein /srv/user/ &&
  ! /srv/user/vein service install 2>/root/said && grep -q 'other users can change /srv/user' /root/said && rm -r /srv/user && $running"
check "nor the one of the console" "install -d -o 1000 /srv/user && cp /usr/local/bin/vein /srv/user/ && ! /srv/user/vein console install 2>/root/said &&
  grep -q 'other users can change /srv/user' /root/said && rm -r /srv/user && cp /usr/local/bin/vein /root/ && ! /root/vein console install 2>/root/said &&
  grep -q 'cannot get to /root' /root/said && rm /root/vein && $console"
check "nor does a state directory that a user could swap" "install -d -o 1000 /srv/user && ! vein --dir /srv/user/state service install 2>/root/said &&
  grep -q 'other users can change /srv/user' /root/said && rm -r /srv/user && $running"
check "the console refuses such a directory too, and one that is not there" "install -d -o 1000 /srv/user/state && ! vein --dir /srv/user/state console install 2>/root/said &&
  grep -q 'other users can change /srv/user' /root/said && rm -r /srv/user && ! vein --dir /srv/user console install 2>/root/said && grep -q 'no node in /srv/user' /root/said && $console"
check "a unit that somebody else wrote stays" "vein console uninstall && u=/etc/systemd/system/vein-console.service && printf '[Service]\nExecStart=/bin/sleep 99\n' >\$u &&
  ! vein console install 2>/root/said && grep -q 'is not ours' /root/said && vein console uninstall && [ -e \$u ]; r=\$?; rm /etc/systemd/system/vein-console.service; exit \$r"
check "the console again, with its users" 'vein console install | grep -q "users are those from before"'
check "the package takes over from it" "dpkg -i /root/pkg/vein_*_$arch.deb && sleep 1 && $same && [ ! -e /etc/systemd/system/vein.service ] &&
  systemctl show vein -p ExecStart | grep -q /usr/bin/vein"
wait_for 5 "$console"
check "with the console" "$console && [ ! -e /etc/systemd/system/vein-console.service ] && systemctl show vein-console -p ExecStart | grep -q /usr/bin/vein"
check "install.sh does not touch a package" "! ($sh_in uninstall)"
check "back to install.sh, as the same node" "dpkg -r vein && rm -f /usr/local/bin/vein && $sh_in && $same"
check "the console again, with its users" 'vein console install | grep -q "users are those from before"'
wait_for 5 "$console"
check "an upgrade leaves a console alone that is off" "systemctl disable --now vein-console && $sh_in && ! systemctl is-active vein-console && ! systemctl is-enabled vein-console"
check "uninstalls" "$sh_in uninstall && ! systemctl is-active vein && ! ip link show vein0 && ! [ -e /usr/local/bin/vein ] && ! find /etc/systemd | grep vein"
check "the identity stays, and the users of the console" '[ -s /var/lib/vein/identity ] && [ -s /var/lib/vein-console/users.json ]'
check "a console that somebody ran by hand becomes the service, with its users" "rm -r /var/lib/vein-console /var/lib/private/vein-console && $sh_in &&
  echo hands-password | vein console user add hand && [ ! -L /var/lib/vein-console ] && vein console install && systemctl is-active vein-console && console-login hand hands-password"
check "purges" "$sh_in purge && ! [ -e /var/lib/vein ]"
in_box 'dpkg -P vein' >/dev/null 2>&1
unchanged "nothing is left behind"

rm -f "$before" "$after"
echo "$passed passed, $failed failed"
[ $failed = 0 ]
