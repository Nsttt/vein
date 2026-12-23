#!/bin/sh
# Runs tap_echo in its own network namespace and checks it from the kernel's side.
# Needs Linux, root, iproute2 and python3. Usage: tap_check.sh PATH_TO_TAP_ECHO
set -eu
bin=$1
here=$(cd "$(dirname "$0")" && pwd)
ns=sysio-$$
log=$(mktemp)
ip netns add "$ns"
trap 'ip netns del "$ns"; rm -f "$log"' EXIT
in_ns() { timeout 30 ip netns exec "$ns" "$@"; }

# IPv6 off by default, as in many containers: configure_link must turn it on.
in_ns sysctl -qw net.ipv6.conf.default.disable_ipv6=1
in_ns "$bin" vein0 2>"$log" &
pid=$!
for _ in $(seq 50); do grep -q ready "$log" && break; sleep 0.1; done
grep -q ready "$log" || { cat "$log"; exit 1; }

got=$(in_ns ip -o addr show dev vein0 scope global | awk '{print $3, $4, $5, $6}' | sort)
want="inet 10.7.0.2/24 brd 10.7.0.255
inet6 fd01:203:405:607:809:a0b:c0d:e0f/48 scope global"
[ "$got" = "$want" ] || { echo "addresses differ:"; echo "$got"; exit 1; }
in_ns ip link show vein0 | grep -q 'UP.* mtu 1320 ' || { echo "not up with MTU 1320"; exit 1; }
[ "$(in_ns cat /sys/class/net/vein0/address)" = 02:11:22:33:44:55 ] || { echo "wrong MAC"; exit 1; }
echo "link: addresses, MTU, MAC and state are right"

# A second process cannot take the interface, and says so.
if in_ns "$bin" vein0 2>"$log.2"; then echo "opened twice"; exit 1; fi
cat "$log.2"; grep -q "another process has it open" "$log.2"; rm -f "$log.2"

in_ns python3 "$here/tap_check.py" vein0
in_ns ip link del vein0
wait $pid
cat "$log"
grep -q 'alive false' "$log"
grep -q 'allocations after the first frame: 0' "$log"
