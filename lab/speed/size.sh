#!/bin/bash
# What the size of a network costs: SIZES="10 100 1000" lab/speed/size.sh. For each size, what one change makes the controller send, how long it takes
# until all members have it, and how much memory a member and the controller need. The controller is the heart too, as in our container. alice is
# a real node. The others run in one program on each of four machines (lab/checks/crowd), with a socket and a session of their own. Nothing limits
# the links in here.
LAB=${LAB:-size}; . "$(dirname "$0")/../lib.sh"; trap finish EXIT
CROWD=${CROWD:-/root/vein-crowd}; CHANGES=${CHANGES:-3}
ulimit -n 4096
resident() { local p; eval "p=\$PID_$1"; awk '/^VmRSS/ {printf "%.1f", $2 / 1024}' /proc/"$p"/status; }
worked() { local p; eval "p=\$PID_$1"; cat /proc/"$p"/task/*/schedstat | awk '{s += $1} END {printf "%.0f", s / 1e6}'; }
sent() { in_ns ctl cat /sys/class/net/eth0/statistics/tx_bytes; }
revision() { vein_in ctl net list --json | jq ".[] | select(.id == \"$NET\") | .revision"; }
members() { vein_in ctl net list --json | jq ".[] | select(.id == \"$NET\") | .authorizedMembers"; }
all_in() { [ "$(members)" = "$1" ]; }
have() { local n; for n in 1 2 3 4; do [ ! -e "$STATE/crowd$n" ] || grep -q "^$1 " "$STATE/crowd$n" || return 1; done; [ "$(network_says alice netconfRevision)" = "$1" ]; }
printf '%8s %12s %10s %14s %14s %12s %12s\n' members "change, MB" "config, KB" "all have it, s" "controller, ms" "member, MB" "controller"
for size in ${SIZES:-10 100 1000}; do
  internet; public ctl 1; public alice 3
  HEART="$(key_of ctl)@198.51.100.1:9797"
  node ctl --serve-heart; node alice --heart "$HEART"
  for n in ctl alice; do wait_for 5 vein_in $n status; done
  NET=$(vein_in ctl net new size 10.80.0.0/20 open)
  vein_in alice join "$NET" >/dev/null; wait_for 10 has_asked alice
  # One address may hold a quarter of an open network, so the others come from four.
  for n in 1 2 3 4; do
    count=$(((size - 1 + n - 1) / 4)); [ $count -gt 0 ] || continue
    public crowd$n $((10 + n)); background crowd$n crowd$n "$CROWD" stay "${HEART%@*}" 198.51.100.1:9797 "$NET" $count
  done
  check "$size members are in" wait_for 90 all_in "$size"
  check "and all have the same config" wait_for 60 eval 'have $(revision)'
  sleep 3
  for i in $(seq "$CHANGES"); do
    # What a change of nothing costs in the same time is not taken off: some KB a second for each hundred members.
    before=$(sent); work=$(worked ctl); start=$(date +%s%3N)
    vein_in ctl net name "$NET" "$(address_of alice)" "alice-$i" >/dev/null; new=$(revision)
    wait_for 120 have "$new" || check "all have change $i" false
    last=$(grep -h "^$new " "$STATE"/crowd? | awk '$2 > m {m = $2} END {print m}')
    echo "$((last - start)) $(($(sent) - before)) $(($(worked ctl) - work))" >>"$STATE/changes"
  done
  config=$(jq '.signed | length / 2' "$STATE/alice/networks/$NET.json")
  middle() { sort -n -k"$1" "$STATE/changes" | awk -v k="$1" '{v[NR] = $k} END {print v[int((NR + 1) / 2)]}'; }
  printf '%8d %12.2f %10.1f %14.2f %14d %12s %12s\n' "$size" "$(middle 2 | awk '{print $1 / 1e6}')" "$(jq -n "$config / 1000")" \
    "$(middle 1 | awk '{print $1 / 1000}')" "$(middle 3)" "$(resident alice)" "$(resident ctl)"
  for p in "${PIDS[@]}"; do kill -9 "$p"; done 2>/dev/null; wait 2>/dev/null; PIDS=(); sweep; rm -rf "${STATE:?}"/*
done
complete
