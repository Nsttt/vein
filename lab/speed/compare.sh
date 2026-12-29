#!/bin/bash
# Which of two programs is faster, $OLD_VEIN or $NEW_VEIN? tools/compare.sh builds the two and runs this.
#
# There are two small internets that look the same. In each round one has the old program and the other the new one, all nodes start anew with
# new keys, and the two are loaded in turns, a quarter of a second each (lab/speed/load.py). The next round swaps the internets. So whatever a
# machine does meanwhile, and whatever is special about one internet or one start of a node, hits both alike.
#
# Ends with 3 if something got worse, and with 1 or 2 if it could not measure.
#
# Each node stays on a processor of its own, and the load on others. Without that the system moves them around, and the numbers of one program
# differ by a quarter from one second to the next. With it, by 3%.
LAB=${LAB:-cmp}; : "${OLD_VEIN:?}" "${NEW_VEIN:?}"; VEIN=$NEW_VEIN; . "$(dirname "$0")/../lib.sh"
# With fewer than 12 rounds nothing could count as more than chance, and an odd number would favour one internet.
ROUNDS=${ROUNDS:-14}
[ $((ROUNDS % 2)) = 0 ] && [ "$ROUNDS" -ge 12 ] && [ "$ROUNDS" -le 18 ] || { echo "ROUNDS has to be even, from 12 to 18" >&2; exit 2; }
[ "$(nproc)" -ge 4 ] || { echo "this needs 4 processors" >&2; exit 2; }
# The senders take turns, so they can share one. With 4 processors the two ends of the load share one, too.
declare -A CPU=([alice]=0 [carol]=0 [erin]=0 [bob]=1 [heart]=2 [server]=3 [client]=$(($(nproc) > 4 ? 4 : 3)))
here=$(cd "$(dirname "$0")" && pwd); base=$LAB; top=$STATE; results=$top/results

# Everything in lib.sh works on the internet that LAB and STATE name.
internet_of() { LAB=$base$1; STATE=$top/$1; }
# `wait` without a number would wait for the servers, too.
silence() { [ ${#PIDS[@]} -gt 0 ] || return 0; for p in "${PIDS[@]}"; do kill -9 "$p"; done; wait "${PIDS[@]}"; PIDS=(); } 2>/dev/null
over() { silence; kill "${SERVERS[@]}" 2>/dev/null; for i in a b; do internet_of $i; sweep; done; rm -rf "$top"; }
SERVERS=(); trap over EXIT

# alice and bob are direct. No packet passes between carol and bob, so they need the heart. No UDP leaves erin's machine.
for i in a b; do
  internet_of $i; sweep; mkdir -p "$STATE"; internet
  public heart 1; public alice 3; public bob 4; public carol 5; public erin 6
  in_ns carol iptables -A OUTPUT -d 198.51.100.4 -j DROP; in_ns carol iptables -A INPUT -s 198.51.100.4 -j DROP
  in_ns erin iptables -A OUTPUT -o eth0 -p udp -j DROP
  in_ns bob taskset -c ${CPU[server]} python3 "$here/load.py" serve & SERVERS+=($!)
done

declare -A PIDS_OF BOB
pinned() { local n=$1 p; node "$@"; eval "p=\$PID_$n"; taskset -acp "${CPU[$n]}" "$p" >/dev/null; PIDS_OF[$i]+=" $p"; }
start() { # INTERNET PROGRAM
  i=$1
  internet_of "$1"; VEIN=$2; rm -rf "${STATE:?}"/*; PIDS_OF[$1]=
  # What the nodes before have left. Its address would pass for that of the next.
  local m; for m in heart alice bob carol erin; do in_ns $m ip link del vein0 2>/dev/null; done
  HEART="$(key_of heart)@198.51.100.1:9797"
  pinned heart --serve-heart
  wait_for 5 vein_in heart status
  local n; NET=$(vein_in heart net new lab "$RANGE" open)
  for n in alice bob carol erin; do pinned $n --heart "$HEART"; done
  for n in alice bob carol erin; do wait_for 5 vein_in $n status; vein_in $n join "$NET" >/dev/null; done
}
address_in() { in_ns "$1" ip -4 -o addr show dev vein0 up 2>/dev/null | awk '{sub("/.*", "", $4); print $4}' | grep .; }
ready() { # INTERNET NAME direct|relayed: waits until NAME reaches bob that way
  internet_of "$1"
  wait_for 20 address_in bob && BOB[$1]=$(address_in bob) && wait_for 20 address_in "$2" && wait_for 20 pings_to "$2" "${BOB[$1]}" "$3" bob ||
    { echo "$2 does not reach bob $3" >&2; tail -5 "$STATE/$2.log" >&2; exit 2; }
}

side() { local i=${!1}; internet_of "$i"; echo "$1 ${BOB[$i]} $(ns "$2")$(printf ',%s' ${PIDS_OF[$i]})"; } # old|new NAME: what load.py wants to know
measure() { # ROUND WAY NAME out|in
  # Who goes first takes turns, too.
  local first=old second=new; [ $(($1 / 2 % 2)) = 0 ] || { first=new second=old; }
  taskset -c ${CPU[client]} python3 "$here/load.py" turns "$4" $(side $first "$3") $(side $second "$3") >"$top/one" || exit 2
  sed "s/^\(...\) /$1 \1 $2 $4 /" "$top/one" >>"$results"
}

for r in $(seq "$ROUNDS"); do
  silence
  if [ $((r % 2)) = 1 ]; then old=a new=b; else old=b new=a; fi
  start $old "$OLD_VEIN"; start $new "$NEW_VEIN"
  # erin comes last, since she waits 5 s before she tries TCP.
  for way in "direct alice direct" "heart carol relayed" "TCP erin relayed"; do
    set -- $way; ready $old "$2" "$3"; ready $new "$2" "$3"
    for to in out in; do measure "$r" "$1" "$2" $to; done
  done
done
echo "$ROUNDS rounds in $SECONDS s, load $(cut -d' ' -f1-3 /proc/loadavg)"
[ -z "${RAW:-}" ] || cat "$results"
python3 "$here/compare.py" "$results"
