#!/bin/bash
# What machines behind a bridge get, whose segments are 1460 bytes long: each frame in two pieces, against segments made
# shorter so that one packet is enough. Also with 1% of all packets lost.
LAB=${LAB:-speed}; . "$(dirname "$0")/../lib.sh"; trap finish EXIT
SECS=${SECS:-3}
backbone
public pc 5; public nas 6
member pc 3; member nas 4
# The interface of a machine that may bridge takes 1500 bytes, so these two stand for machines behind a bridge.
for m in pc nas; do vein_in ctl net bridge "$NET" "$(address_of $m)" on >/dev/null; done
mtu_is() { [ "$(in_ns "$1" cat /sys/class/net/vein0/mtu)" = "$2" ]; }
wait_for 10 eval 'mtu_is pc 1500 && mtu_is nas 1500' || echo "the bridges have another MTU"
in_ns pc ping -c1 -W3 10.77.0.4 >/dev/null
wait_for 10 path_is pc nas direct || echo "not direct"
in_ns nas iperf3 -s -D >/dev/null
shorter() { in_ns pc iptables -t mangle "$1" OUTPUT -p tcp --tcp-flags SYN,RST SYN -j TCPMSS --set-mss 1280; in_ns nas iptables -t mangle "$1" OUTPUT -p tcp --tcp-flags SYN,RST SYN -j TCPMSS --set-mss 1280; }
lan() { # NAME [options for iperf3]
  local name=$1; shift
  echo "$name $(in_ns pc iperf3 -c 10.77.0.4 -t "$SECS" -J "$@" | jq '.end.sum_received.bits_per_second / 1e6 | floor')" >>"$STATE/results"
}
# Interleaved, so that a busy moment hits both.
for _round in 1 2 3 4; do lan pieces; shorter -A; lan shorter; shorter -D; done
# 20 ms each way. Ten connections at once say more about loss in the same time than one does.
for p in 5 6; do in_ns net tc qdisc add dev p$p root netem delay 20ms loss 1% limit 10000; done
for _round in 1 2 3 4; do lan pieces-1% -P 10 -O 1; shorter -A; lan shorter-1% -P 10 -O 1; shorter -D; done
for w in pieces shorter pieces-1% shorter-1%; do
  awk -v w="$w" '$1 == w {print $2}' "$STATE/results" | sort -n | awk -v w="$w" '
    {t[NR] = $1} END {printf "%-10s %6d Mbit/s median (%d to %d)\n", w, t[int((NR + 1) / 2)], t[1], t[NR]}'
done
echo "load $(cut -d' ' -f1-3 /proc/loadavg)"
complete
