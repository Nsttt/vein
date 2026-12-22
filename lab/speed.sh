#!/bin/bash
# Throughput and latency between two namespaces on one machine: plexus against the kernel's WireGuard, and
# against no tunnel. All three share the CPUs, so compare them with each other and not with other machines.
LAB=${LAB:-speed}; . "$(dirname "$0")/lib.sh"; trap finish EXIT
SECS=${SECS:-3}
backbone
public alice 3; public bob 4
member alice 1; member bob 2
in_ns alice ping -c1 -W3 10.77.0.2 >/dev/null
wait_for 10 path_is alice bob direct || echo "not direct"
for n in alice bob; do in_ns $n ip link add wg0 type wireguard; in_ns $n sh -c "umask 077; wg genkey > $STATE/$n.wg"; in_ns $n wg set wg0 private-key "$STATE/$n.wg" listen-port 51820; done
in_ns alice wg set wg0 peer "$(wg pubkey <"$STATE/bob.wg")" allowed-ips 10.88.0.0/24 endpoint 198.51.100.4:51820
in_ns bob wg set wg0 peer "$(wg pubkey <"$STATE/alice.wg")" allowed-ips 10.88.0.0/24 endpoint 198.51.100.3:51820
in_ns alice ip addr add 10.88.0.1/24 dev wg0; in_ns bob ip addr add 10.88.0.2/24 dev wg0
for n in alice bob; do in_ns $n ip link set wg0 mtu 1320 up; done
in_ns bob iperf3 -s -D >/dev/null
measure() { # NAME ADDRESS
  local tcp rtt
  tcp=$(in_ns alice iperf3 -c "$2" -t "$SECS" -J | jq '.end.sum_received.bits_per_second / 1e6 | floor')
  rtt=$(in_ns alice ping -q -c200 -i0.002 "$2" | awk -F/ '/^rtt/ {print $5}')
  echo "$1 $tcp $rtt" >>"$STATE/results"
}
# Interleaved, so that a busy moment hits all of them.
for _round in 1 2 3 4; do
  measure wireguard 10.88.0.2
  measure plexus 10.77.0.2
done
measure bare 198.51.100.4
for w in bare wireguard plexus; do
  awk -v w="$w" '$1 == w {printf "%s %s\n", $2, $3}' "$STATE/results" | sort -n | awk -v w="$w" '
    {t[NR] = $1; r[NR] = $2} END {printf "%-10s %6d Mbit/s median (%d to %d)   ping %s ms\n", w, t[int((NR + 1) / 2)], t[1], t[NR], r[int((NR + 1) / 2)]}'
done
echo "load $(cut -d' ' -f1-3 /proc/loadavg)"
complete
