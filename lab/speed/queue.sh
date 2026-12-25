#!/bin/bash
# What waits in a slow link of the sender's own while a file goes up, and what a ping through the tunnel takes meanwhile. For research, so
# lab/all.sh leaves it out: queue.sh "VERSIONS" "KINDS" [ROUNDS] [SECS]
# VERSIONS are programs in $BINS, which get a small internet each and are loaded in turns. KINDS are RATE/SHAPER/QUEUE, such as
# 100mbit/htb/pfifo or 100mbit/htb/pfifo_limit125, or RATE/none/none for a link without a limit. OFFER=300mbit limits the file.
BINS=${BINS:-/lin}; here=$(cd "$(dirname "$0")" && pwd)
export TOP=$(mktemp -d); base=q$RANDOM
VEIN=$BINS/${1%% *} LAB=$base; . "$here/../lib.sh"
done_all() { { for p in "${ALL[@]}"; do kill -9 $p; done; wait; } 2>/dev/null; for v in $VS; do LAB=$base$v; sweep; done; rm -rf "$TOP"; }; VS=$1; trap done_all EXIT; ALL=()
up() { # everything of one version
  LAB=$base$1; STATE=$TOP/$1; mkdir -p $STATE; VEIN=$BINS/$1; PIDS=()
  { backbone; public alice 3; public bob 4; member alice 1; member bob 2; in_ns alice ping -c1 -W3 10.77.0.2; wait_for 10 path_is alice bob direct || echo "$1 NOT DIRECT" >&2; } >$STATE/log
  ip netns exec $(ns bob) iperf3 -s -D >/dev/null; echo "$1=$(ns alice):$PID_alice" >>$TOP/sides; }
for v in $VS; do up $v; ALL+=("${PIDS[@]}"); done
python3 "$here/queue.py" ${3:-2} ${4:-2} "$2" $(cat $TOP/sides)
