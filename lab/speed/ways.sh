#!/bin/bash
# How fast a machine is: Mbit/s both ways, the round trip without and under load, and the processor time of the nodes for each GB. For no tunnel,
# the kernel's WireGuard, and Vein: directly, through a heart, and through a heart over TCP. All of it is inside one machine, whose processors
# do the work of every end. So compare the lines with each other. docs/SPEED.md has results.
LAB=${LAB:-ways}; . "$(dirname "$0")/../lib.sh"; trap finish EXIT
ROUNDS=${ROUNDS:-5}; here=$(cd "$(dirname "$0")" && pwd)
[ "$(nproc)" -ge 4 ] || { echo "this needs 4 processors" >&2; exit 2; }
# Each node keeps to one processor, as in lab/speed/compare.sh, which says why. The kernel's WireGuard takes as many as it likes.
declare -A CPU=([alice]=0 [carol]=0 [erin]=0 [bob]=1 [heart]=2)
SERVER=3 CLIENT=$(($(nproc) > 4 ? 4 : 3))
internet; public heart 1; public alice 3; public bob 4; public carol 5; public erin 6
in_ns carol iptables -A OUTPUT -d 198.51.100.4 -j DROP; in_ns carol iptables -A INPUT -s 198.51.100.4 -j DROP
in_ns erin iptables -A OUTPUT -o eth0 -p udp -j DROP
pinned() { node "$@"; eval "taskset -acp ${CPU[$1]} \$PID_$1" >/dev/null; }
HEART="$(key_of heart)@198.51.100.1:9797"
pinned heart --serve-heart; wait_for 5 vein_in heart status
NET=$(vein_in heart net new lab "$RANGE" open)
for n in alice bob carol erin; do pinned $n --heart "$HEART"; wait_for 5 vein_in $n status; vein_in $n join "$NET" >/dev/null; done
address_in() { in_ns "$1" ip -4 -o addr show dev vein0 up | awk '{sub("/.*", "", $4); print $4}' | grep .; }
for n in alice bob carol erin; do check "$n has an address" wait_for 20 address_in $n; done
BOB=$(address_in bob)
check "alice is direct" wait_for 20 pings_to alice "$BOB" direct bob
check "carol needs the heart" wait_for 20 pings_to carol "$BOB" relayed bob
check "erin needs it over TCP" wait_for 20 pings_and erin "$BOB" eval 'vein_in erin status --json | jq -e .tcpFallbackActive'

# Some systems let wg read a key from this directory only.
mkdir -p /etc/wireguard
for n in alice bob; do
  k=/etc/wireguard/$LAB-$n; (umask 077; wg genkey >$k); wg pubkey <$k >"$STATE/$n.pub"
  in_ns $n ip link add wg0 type wireguard; in_ns $n wg set wg0 private-key $k listen-port 51820; rm $k
done
in_ns alice wg set wg0 peer "$(cat "$STATE/bob.pub")" allowed-ips 10.88.0.0/24 endpoint 198.51.100.4:51820
in_ns bob wg set wg0 peer "$(cat "$STATE/alice.pub")" allowed-ips 10.88.0.0/24 endpoint 198.51.100.3:51820
in_ns alice ip addr add 10.88.0.1/24 dev wg0; in_ns bob ip addr add 10.88.0.2/24 dev wg0
for n in alice bob; do in_ns $n ip link set wg0 mtu 1320 up; done
check "WireGuard works" wait_for 10 in_ns alice ping -c1 -W1 10.88.0.2
[ "$FAILED" = 0 ] || exit 1

background serve bob taskset -c $SERVER python3 "$here/load.py" serve; wait_for 5 listening bob 7001
ways=(bare 198.51.100.4 "$(ns alice)" wireguard 10.88.0.2 "$(ns alice)" direct "$BOB" "$(ns alice),$PID_alice,$PID_bob"
  heart "$BOB" "$(ns carol),$PID_carol,$PID_bob,$PID_heart" TCP "$BOB" "$(ns erin),$PID_erin,$PID_bob,$PID_heart")
# WireGuard works in the kernel, where nobody writes down how long.
idle() { echo "$1 $(in_ns "$2" taskset -c $CLIENT ping -q -c100 -i0.01 "$3" | awk -F/ '/^rtt/ {print $5}')" >>"$STATE/idle"; }
idle bare alice 198.51.100.4; idle wireguard alice 10.88.0.2; idle direct alice "$BOB"; idle heart carol "$BOB"; idle TCP erin "$BOB"
for _ in $(seq "$ROUNDS"); do for to in out in; do
  taskset -c $CLIENT python3 "$here/load.py" turns $to "${ways[@]}" >"$STATE/one" || { echo "could not measure" >&2; exit 1; }
  sed "s/^/$to /" "$STATE/one" >>"$STATE/results"
done; done
check "nobody changed the way" eval 'path_is alice bob direct && path_is carol bob relayed && path_is erin bob relayed'
middle() { awk -v to="$1" -v w="$2" -v k="$3" '$2 == w && (to == "" || $1 == to) {print $k}' "$STATE/results" | sort -n | awk '{v[NR] = $1} END {print v[int((NR + 1) / 2)]}'; }
printf '\n%-10s %12s %12s %10s %16s %20s\n' "" "out, Mbit/s" "in, Mbit/s" "ping, ms" "under load, ms" "processor, s per GB"
for w in bare wireguard direct heart TCP; do
  cost=$(middle "" $w 4); [ "$cost" != 0.0000 ] || cost=-
  printf '%-10s %12.0f %12.0f %10.2f %16.2f %20.4s\n' $w "$(middle out $w 3)" "$(middle in $w 3)" "$(awk -v w=$w '$1 == w {print $2}' "$STATE/idle")" "$(middle "" $w 5)" "$cost"
done
memory() { eval "awk '/^VmRSS/ {printf \"%.1f\", \$2 / 1024}' /proc/\$PID_$1/status"; }
echo "memory after that: alice $(memory alice) MB, bob $(memory bob) MB, heart $(memory heart) MB"
echo "$(uname -m), $(nproc) processors, Linux $(uname -r | cut -d- -f1), load $(cut -d' ' -f1-3 /proc/loadavg)"
complete
