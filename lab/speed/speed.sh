#!/bin/bash
# Throughput and latency between two namespaces on one machine: vein against the kernel's WireGuard, and
# against no tunnel. All three share the CPUs, so compare them with each other and not with other machines.
# Then what machines behind a bridge get, whose segments are 1460 bytes long: each frame in two pieces, against segments made
# shorter so that one packet is enough. Also with 1% of all packets lost.
LAB=${LAB:-speed}; . "$(dirname "$0")/../lib.sh"; trap finish EXIT
SECS=${SECS:-3}
backbone
public alice 3; public bob 4; public pc 5; public nas 6
member alice 1; member bob 2; member pc 3; member nas 4
in_ns alice ping -c1 -W3 10.77.0.2 >/dev/null
wait_for 10 path_is alice bob direct || echo "not direct"
for n in alice bob; do in_ns $n ip link add wg0 type wireguard; in_ns $n sh -c "umask 077; wg genkey > $STATE/$n.wg"; in_ns $n wg set wg0 private-key "$STATE/$n.wg" listen-port 51820; done
in_ns alice wg set wg0 peer "$(wg pubkey <"$STATE/bob.wg")" allowed-ips 10.88.0.0/24 endpoint 198.51.100.4:51820
in_ns bob wg set wg0 peer "$(wg pubkey <"$STATE/alice.wg")" allowed-ips 10.88.0.0/24 endpoint 198.51.100.3:51820
in_ns alice ip addr add 10.88.0.1/24 dev wg0; in_ns bob ip addr add 10.88.0.2/24 dev wg0
for n in alice bob; do in_ns $n ip link set wg0 mtu 1320 up; done
# The interface of a machine that may bridge takes 1500 bytes, so these two stand for machines behind a bridge.
for m in pc nas; do vein_in ctl net bridge "$NET" "$(address_of $m)" on >/dev/null; done
mtu_is() { [ "$(in_ns "$1" cat /sys/class/net/vein0/mtu)" = "$2" ]; }
wait_for 10 eval 'mtu_is pc 1500 && mtu_is nas 1500' || echo "the bridges have another MTU"
in_ns pc ping -c1 -W3 10.77.0.4 >/dev/null
wait_for 10 path_is pc nas direct || echo "not direct"
for n in bob nas; do in_ns $n iperf3 -s -D >/dev/null; done
shorter() { in_ns pc iptables -t mangle "$1" OUTPUT -p tcp --tcp-flags SYN,RST SYN -j TCPMSS --set-mss 1280; in_ns nas iptables -t mangle "$1" OUTPUT -p tcp --tcp-flags SYN,RST SYN -j TCPMSS --set-mss 1280; }
lan() { # NAME [options for iperf3]
  local name=$1; shift
  echo "$name $(in_ns pc iperf3 -c 10.77.0.4 -t "$SECS" -J "$@" | jq '.end.sum_received.bits_per_second / 1e6 | floor') 0" >>"$STATE/results"
}
measure() { # NAME ADDRESS
  local tcp rtt
  # A kernel without WireGuard gets no numbers for it, and costs no time.
  tcp=$(in_ns alice iperf3 -c "$2" -t "$SECS" --connect-timeout 2000 -J | jq '.end.sum_received.bits_per_second / 1e6 | floor')
  rtt=$(in_ns alice ping -q -c200 -i0.002 "$2" | awk -F/ '/^rtt/ {print $5}')
  echo "$1 $tcp $rtt" >>"$STATE/results"
}
# Interleaved, so that a busy moment hits all of them.
for _round in 1 2 3 4; do
  measure wireguard 10.88.0.2
  measure vein 10.77.0.2
  lan pieces; shorter -A; lan shorter; shorter -D
done
measure bare 198.51.100.4
# 20 ms each way. Ten connections at once say more about loss in the same time than one does.
for p in 5 6; do in_ns net tc qdisc add dev p$p root netem delay 20ms loss 1% limit 10000; done
for _round in 1 2 3 4; do lan pieces-1% -P 10 -O 1; shorter -A; lan shorter-1% -P 10 -O 1; shorter -D; done
for w in bare wireguard vein pieces shorter pieces-1% shorter-1%; do
  awk -v w="$w" '$1 == w {printf "%s %s\n", $2, $3}' "$STATE/results" | sort -n | awk -v w="$w" '
    {t[NR] = $1; r[NR] = $2} END {printf "%-10s %6d Mbit/s median (%d to %d)   ping %s ms\n", w, t[int((NR + 1) / 2)], t[1], t[NR], r[int((NR + 1) / 2)]}'
done
echo "load $(cut -d' ' -f1-3 /proc/loadavg)"
complete
