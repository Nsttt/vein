#!/bin/bash
# What a large network costs whose members are hidden from each other: SIZES="1000 10000" lab/speed/large.sh. The members are laptops that may reach the servers
# and not each other. For each size: how long it takes until all of them are in. Then, if the rules change, if a laptop gets another name, if it is revoked and if a server comes: what
# the controller sends, when all whom that concerns have it, how long it works, and how much later it has heard from all of them that they do. At last what IDLE seconds cost in which
# nothing happens, how much memory the controller and a server need, how long a list of all members takes, and when all are back if the controller is killed and starts again.
# The controller is the heart too, and the servers and one laptop are real nodes. The other laptops run in one program on each of four machines (lab/checks/crowd), with a socket and a
# session of their own, and take 330 KB of memory each. Nothing limits the links in here. This measures, so it does not run beside others.
# With PROFILE=1 it also says in which functions the controller spends its time while they come, and when all of them get something new. That needs perf, as lab/speed/profile.sh does.
if [ -n "${PROFILE:-}" ]; then
  VEIN=/root/vein-named; (cd /root/vein-src && blood build veind.main --symbols -o $VEIN >/dev/null) || exit 1
  command -v perf >/dev/null || { apt-get update && apt-get install -y --no-install-recommends linux-perf; } >/dev/null 2>&1 || { echo "there is no perf" >&2; exit 1; }
fi
LAB=${LAB:-large}; . "$(dirname "$0")/../lib.sh"; trap finish EXIT
look() { # WHAT SECONDS
  [ -n "${PROFILE:-}" ] || return 0
  perf record -q -F 1000 -g -e cpu-clock -p "$PID_ctl" -o "$STATE/perf" -- sleep "$2" 2>/dev/null
  echo "--- the controller while $1: in the function, and with all that it calls"
  perf script -i "$STATE/perf" -F ip,sym 2>/dev/null | awk '
    function done(  f) { if (!depth) return; all++; own[first]++; for (f in here) in_all[f]++; delete here; depth = 0 }
    NF == 0 { done(); next }
    { name = $2; sub(/\$[0-9a-f]+$/, "", name); sub(/^blood\$/, "", name); if (!depth++) first = name; here[name] = 1 }
    END { done(); for (f in in_all) printf "%5.1f%% %5.1f%%  %s\n", 100 * own[f] / all, 100 * in_all[f] / all, f }' >"$STATE/looked"
  sort -rn "$STATE/looked" | head -12; echo "       ..."; sort -k2 -rn "$STATE/looked" | head -30
}
CROWD=${CROWD:-/root/vein-crowd}; IDLE=${IDLE:-120}
ulimit -n 16384
resident() { local p; eval "p=\$PID_$1"; awk '/^VmRSS/ {printf "%.1f", $2 / 1024}' /proc/"$p"/status; }
worked() { local p; eval "p=\$PID_$1"; cat /proc/"$p"/task/*/schedstat | awk '{s += $1} END {printf "%.0f", s / 1e6}'; }
sent() { in_ns ctl cat /sys/class/net/eth0/statistics/tx_bytes; }
clock() { date +%s%3N; }
of_network() { vein_in ctl net list --json | jq ".[] | select(.id == \"$NET\") | .$1"; }
# Whether all are let in and have what there is for them.
all_in() { # COUNT
  local n; for n in 1 2 3 4; do grep -q "^in " "$STATE/crowd$n" || return 1; done
  [ "$(of_network authorizedMembers)" = "$1" ] && node_has nas "$(of_network revision)"
}
node_has() { [ "$(network_says "$1" netconfRevision)" = "$2" ]; }
laptops_have() { local n; for n in 1 2 3 4; do grep -q "^$1 " "$STATE/crowd$n" || return 1; done; }
behind() { vein_in ctl net members "$NET" --json | jq '[.[] | select(.authorized and .mayMiss != 0)] | length'; }
# Waits until the controller has heard from all that they have what there is for them. Until then it tells them again with each change, and that would count for the next one.
settle() {
  local before start many; before=$(sent); start=$(clock); many=$(behind)
  until [ "$(behind)" = 0 ]; do [ $(($(clock) - start)) -lt 120000 ] || { check "the controller hears that all have it" false; break; }; sleep 1; done
  printf '%8d %-34s %10.2f MB %8.2f s, for %d members\n' "$size" "  until the controller knows that" "$(awk "BEGIN {print ($(sent) - $before) / 1e6}")" "$(awk "BEGIN {print ($(clock) - $start) / 1000}")" "$many"
}
measure() { # WHAT WHOM_IT_CONCERNS COMMAND...: these are nodes, and "laptops" for all that the crowds play
  local what=$1 whom=$2; shift 2
  local before work start new n at end=0 last="" looks=""
  if [ -n "${PROFILE:-}" ] && [[ $whom = *laptops* ]]; then look "$what" 10 >"$STATE/seen" & looks=$!; sleep 0.5; fi
  before=$(sent); work=$(worked ctl); start=$(clock)
  "$@" >/dev/null || check "$what" false
  new=$(of_network revision)
  for n in $whom; do
    if [ "$n" = laptops ]; then
      wait_for "${PATIENCE:-120}" laptops_have "$new" || check "all laptops have it: $what" false
      at=$(grep -h "^$new " "$STATE"/crowd? | awk '$2 > m {m = $2} END {printf "%.0f", m}')
    else
      wait_for "${PATIENCE:-120}" node_has "$n" "$new" || check "$n has it: $what" false
      at=$(clock)
    fi
    [ "$at" -le "$end" ] || { end=$at; last=$n; }
  done
  printf '%8d %-34s %10.2f MB %8.2f s %8d ms, %s last\n' "$size" "$what" "$(awk "BEGIN {print ($(sent) - $before) / 1e6}")" "$(awk "BEGIN {print ($end - $start) / 1000}")" $(($(worked ctl) - work)) "$last"
  [ -z "$looks" ] || { wait "$looks"; cat "$STATE/seen"; }
}
# Whether every member has asked the controller again since START, by its clock.
back() { # START
  wait_for 600 no_fewer_clients || return 1
  local tries
  for ((tries = 0; tries < 120; tries++)); do
    [ "$(vein_in ctl net members "$NET" --json | jq "[.[] | select(.authorized and .lastSeen >= $1)] | length")" -ge "$size" ] && return 0
    sleep 1
  done
  return 1
}
no_fewer_clients() { [ "$(vein_in ctl status --json | jq .clients)" -ge "$size" ]; }
for size in ${SIZES:-1000 10000}; do
  internet; public ctl 1; public nas 3; public web 4; public ada 5
  HEART="$(key_of ctl)@198.51.100.1:9797"
  node ctl --serve-heart; for n in nas web ada; do node $n --heart "$HEART"; done
  for n in ctl nas web ada; do wait_for 5 vein_in $n status; done
  NET=$(vein_in ctl net new large 10.80.0.0/17 open closed)
  vein_in ctl net rush "$NET" off >/dev/null
  vein_in ctl net groups "$NET" add servers >/dev/null
  printf '%s\n' 'accept icmp from @none to @servers' drop >"$STATE/rules"; vein_in ctl net rules "$NET" "$STATE/rules" >/dev/null
  for n in nas ada; do vein_in $n join "$NET" >/dev/null; wait_for 10 has_asked $n; done
  vein_in ctl net group "$NET" "$(address_of nas)" servers >/dev/null
  before=$(sent); work=$(worked ctl); start=$(clock)
  # One address may hold a quarter of an open network, so the laptops come from four.
  for n in 1 2 3 4; do
    public crowd$n $((10 + n)); background crowd$n crowd$n "$CROWD" stay "${HEART%@*}" 198.51.100.1:9797 "$NET" $(((size - 2 + n - 1) / 4))
  done
  [ -z "${PROFILE:-}" ] || { sleep "${AFTER:-10}"; look "they come" 5; }
  check "$size members are in" wait_for 600 all_in "$size"
  printf '%8d %-34s %10.2f MB %8.2f s %8d ms\n' "$size" "all of them come" "$(awk "BEGIN {print ($(sent) - $before) / 1e6}")" "$(awk "BEGIN {print ($(clock) - $start) / 1000}")" $(($(worked ctl) - work))
  settle
  printf '%s\n' 'accept icmp from @none to @servers' 'accept tcp from @none to @servers dport 443' drop >"$STATE/rules"
  measure "the rules change" "nas ada laptops" vein_in ctl net rules "$NET" "$STATE/rules"
  settle
  measure "a laptop gets another name" "nas ada" vein_in ctl net name "$NET" "$(address_of ada)" ada
  settle
  measure "it is revoked" nas vein_in ctl net revoke "$NET" "$(address_of ada)"
  settle
  vein_in ctl net expect "$NET" "$(address_of web)" web >/dev/null; vein_in web join "$NET" >/dev/null; wait_for 10 has_asked web; settle
  # Until then it was one of the laptops for the other server.
  measure "a server comes" "nas web laptops" vein_in ctl net group "$NET" "$(address_of web)" servers
  settle
  before=$(sent); work=$(worked ctl); sleep "$IDLE"
  printf '%8d %-34s %10.2f MB %8.2f s %8d ms\n' "$size" "nothing happens" "$(awk "BEGIN {print ($(sent) - $before) / 1e6}")" "$IDLE" $(($(worked ctl) - work))
  printf '%8d %-34s %s MB and %s MB, and what the server has is %s KB\n' "$size" "memory of controller and server" "$(resident ctl)" "$(resident nas)" "$(jq '.signed | length / 2000 | floor' "$STATE/nas/networks/$NET.json")"
  start=$(clock); vein_in ctl net members "$NET" --json >"$STATE/list"
  printf '%8d %-34s %10.2f MB %8.2f s\n' "$size" "the list of all of them" "$(awk "BEGIN {print $(stat -c %s "$STATE/list") / 1e6}")" "$(awk "BEGIN {print ($(clock) - $start) / 1000}")"
  crash ctl; before=$(sent); start=$(clock); node ctl --serve-heart
  check "all come back when the controller starts again" back "$start"
  printf '%8d %-34s %10.2f MB %8.2f s %8d ms\n' "$size" "the controller starts again" "$(awk "BEGIN {print ($(sent) - $before) / 1e6}")" "$(awk "BEGIN {print ($(clock) - $start) / 1000}")" "$(worked ctl)"
  settle
  measure "then a server gets another name" "nas laptops" vein_in ctl net name "$NET" "$(address_of nas)" files
  for p in "${PIDS[@]}"; do kill -9 "$p"; done 2>/dev/null; wait 2>/dev/null; PIDS=(); sweep; rm -rf "${STATE:?}"/*
done
complete
