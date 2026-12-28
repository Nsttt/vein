#!/bin/bash
# What a heart writes down about the machines that use it: nothing. It serves a network that it does not know. Members come and go, over UDP and TCP, are
# relayed, and one is blocked. Then the log and the disk of the heart are searched. https://vein.nstlopez.com/docs/hearts/what-a-heart-learns/ is what this holds the program to.
LAB=${LAB:-quiet}; . "$(dirname "$0")/../lib.sh"; trap finish EXIT
RANGE=10.231.77.0/24
backbone
nat gw1 111 symmetric; nat gw2 122 symmetric; nat gw3 133
behind alice gw1 7; behind bob gw2 7; behind carol gw3 7
# Carol's network lets only TCP out.
in_ns gw3 iptables -I FORWARD -i lan -p udp -j DROP
member alice 1; member bob 2; member carol 3
check "alice reaches bob through the heart" wait_for 15 pings_to alice 10.231.77.2 relayed bob
check "and carol, who has no UDP" wait_for 20 pings_to alice 10.231.77.3 relayed carol
tcp() { vein_in carol status --json | jq -e .tcpFallbackActive; }
check "carol is on TCP" tcp
crash alice; node alice --heart "$HEART"
check "alice comes back" wait_for 30 pings_to alice 10.231.77.2 relayed bob
# The heart is gone for a moment, and everybody comes back to it.
crash heart; node heart --serve-heart
check "so does everybody when the heart starts again" wait_for 40 pings_to alice 10.231.77.3 relayed carol
public evil 99; node evil --heart "$HEART"
wait_for 10 eval 'vein_in evil status | grep -q ONLINE'
vein_in heart peers >"$STATE/peers.seen"; vein_in heart status >"$STATE/status.seen"
kill "$PID_evil"

WHO=(); for m in alice bob carol ctl evil; do WHO+=("$(address_of $m)" "$(key_of $m)"); done
WHERE=(198.51.100.2 198.51.100.111 198.51.100.122 198.51.100.133 198.51.100.99 192.168. 10.231.)
NAMES=("$NET" lab alice bob carol)
# Prints each of WORDS that is in FILE.
finds() { local f=$1 w; shift; for w in "$@"; do grep -qaF -- "$w" "$f" && echo "$(basename "$f"): $w"; done; }
none() { local out; out=$(finds "$@"); [ -z "$out" ] || { echo "$out"; return 1; }; }
check "the search works: the owner sees the clients that are there now" eval '[ "$(finds "$STATE/peers.seen" "${WHO[@]}" "${WHERE[@]}" | wc -l)" -ge 8 ]'
check "but not in the totals: $(grep '^heart' "$STATE/status.seen")" none "$STATE/status.seen" "${WHO[@]}" "${WHERE[@]}" "${NAMES[@]}"
check "the log of the heart names none of them: $(wc -l <"$STATE/heart.log") lines" none "$STATE/heart.log" "${WHO[@]}" "${WHERE[@]}" "${NAMES[@]}"
# In hex or in base32, and as raw bytes. The heart's own identity is a file like the others.
disk() {
  local f bad=0
  while read -r f; do none "$f" "${WHO[@]}" "${WHERE[@]}" "${NAMES[@]}" || bad=1; done < <(find "$STATE/heart" -type f)
  python3 - "$STATE/heart" 198.51.100.{2,111,122,133,99} <<'P' || bad=1
import pathlib, socket, sys
bad = [(f.name, a) for f in pathlib.Path(sys.argv[1]).rglob("*") if f.is_file() for a in sys.argv[2:] if socket.inet_aton(a) in f.read_bytes() or socket.inet_aton(a).hex().encode() in f.read_bytes()]
print(bad or ""); sys.exit(bool(bad))
P
  return $bad
}
check "nor does its disk: $(find "$STATE/heart" -type f -printf '%f ')" disk
check "a member's own disk does have the network, so the search would find it" eval '! none "$(find "$STATE/bob/networks" -type f | head -1)" "$NET"'
complete
