#!/bin/bash
# Runs every lab, or those that are named, side by side and prints one line for each: lab/all.sh [LAB]...
# Each builds its own little internet, so they cannot meet. Fails if any lab fails, or leaves a namespace behind.
here=$(cd "$(dirname "$0")" && pwd)
labs=(basic symmetric rules revoke bridge loss failover secrecy hostile recovery cli exit tcp map conf tolls range homes dual lan6 both subnet crowd names discover wake uplinks own fresh quiet alone moved long groups mlkem slhdsa twins handover tickets quantum ends spare hidden stays)
# The others, like speed, measure what a neighbour would disturb.
for l in "$@"; do [[ " ${labs[*]} " = *" $l "* ]] || { echo "$l does not run beside others: run it alone, or all with SERIAL=1 lab/docker.sh" >&2; exit 2; }; done
[ $# = 0 ] || labs=("$@")
[ ${#labs[@]} -le 52 ] || { echo "at most 52 labs at a time: each has a letter" >&2; exit 2; }
# Lab names are at most five characters. Four from our process id keep two runs apart.
tag=$(printf '%04d' $(($$ % 10000)))
out=$(mktemp -d "/tmp/all.$tag.XXXX")
trap 'rm -rf "$out"' EXIT
# Each job is a shell that waits for `timeout`, which passes the signal on to its lab, which then cleans up.
trap 'for j in $(jobs -p); do pkill -TERM -P $j; done; wait; exit 1' INT TERM

run() { # LETTER SCRIPT
  local start=$SECONDS word=ok
  LAB=$tag$1 timeout -k 10 150 "$here/cases/$2.sh" >"$out/$1" 2>&1 || word=FAIL
  local line; line=$(tail -1 "$out/$1")
  printf '%-5s %-10s %-22s %3d s\n' $word "$2" "$line" $((SECONDS - start))
  [ $word = ok ] || { touch "$out/failed"; grep -A3 '^FAIL' "$out/$1" | sed 's/^/      /'; }
}

letters=({a..z} {A..Z})
for i in "${!labs[@]}"; do run "${letters[$i]}" "${labs[$i]}" & done
wait
left=$(ip netns list | grep "^$tag[a-zA-Z]-")
[ -z "$left" ] || { echo "FAIL  left behind: $left"; touch "$out/failed"; }
[ ! -e "$out/failed" ]
