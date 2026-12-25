#!/bin/bash
# The only heart that everybody uses moves to another server, while one machine is off. When it comes back, its list has only a heart that is gone. It gets
# the new list from a member that it reached before. Each list is signed with another key, so it needs the one between as well.
LAB=${LAB:-moved}; . "$(dirname "$0")/../lib.sh"; trap finish EXIT
internet; public old 1; public new 3; public ctl 2; nat gw1 11; behind alice gw1 2; public bob 12
mkdir -p "$STATE/list"
sign() { (cd "$STATE/list" && "$VEIN" --dir "$STATE/old" artery sign aorta.json) >/dev/null; }
(cd "$STATE/list" && "$VEIN" --dir "$STATE/old" artery init --aorta 198.51.100.1:9797) >/dev/null; sign
give() { for n in "$@"; do mkdir -p -m 700 "$STATE/$n"; cp "$STATE/list/aorta" "$STATE/$n/aorta"; done; }
give old new ctl alice bob
for m in old new ctl alice bob; do node $m; done
for m in ctl alice bob; do wait_for 5 vein_in $m status; done
online() { vein_in "$1" status | grep -q ONLINE; }
check "everybody uses the one heart there is" wait_for 10 eval 'online ctl && online alice && online bob'
NET=$(vein_in ctl net new lab "$RANGE")
for m in "alice 1" "bob 2"; do
  set -- $m; vein_in "$1" join "$NET" >/dev/null; wait_for 10 has_asked "$1"
  vein_in ctl net allow "$NET" "$(address_of "$1")" "10.77.0.$2" >/dev/null; wait_for 10 has_addresses "$1" "$2"
done
check "alice and bob are direct" wait_for 15 pings_to alice 10.77.0.2 direct bob
stop() { local p; eval "p=\$PID_$1"; kill "$p"; wait "$p" 2>/dev/null; return 0; }
stop alice
check "she has written down where bob is" grep -q '198.51.100.12:' "$STATE/alice/places.json"

# As docs/ARTERIES.md says: first both, then only the new one. Each node asks for a newer list every ten minutes, or when its session opens anew.
key_entry() { jq --arg k "$(key_of new)" "$1" "$STATE/list/aorta.json" >"$STATE/list/next.json" && mv "$STATE/list/next.json" "$STATE/list/aorta.json"; sign; }
key_entry '.hearts += [{"identity": $k, "stableEndpoints": ["198.51.100.3:9797"]}]'
stop old; give old new; node old
stop new; node new
says_heart() { vein_in "$1" status --json | jq -e .isHeart; }
check "the new server is a heart as well" wait_for 10 says_heart new
version() { sha256sum <"$STATE/$1/aorta"; }
same_list() { [ "$(version "$1")" = "$(sha256sum <"$STATE/list/aorta")" ]; }
for m in ctl bob; do stop $m; node $m; done
check "those who are there hear of it by themselves" wait_for 20 eval 'same_list ctl && same_list bob'
cp "$STATE/list/aorta" "$STATE/list/second"
key_entry '.hearts |= map(select(.identity == $k))'
stop new; give new; node new
for m in ctl bob; do stop $m; node $m; done
check "and that the old one is not on the list any more" wait_for 20 eval 'same_list ctl && same_list bob'
stop old
check "they go on with the new one" wait_for 20 eval 'online ctl && online bob'
check "alice still has the first list" fails same_list alice
signer() { tail -c +21 "$1" | head -c 32 | sha256sum; }
check "three lists, three keys: she cannot take the last one alone" [ "$(for f in "$STATE/alice/aorta" "$STATE/list/second" "$STATE/list/aorta"; do signer "$f"; done | sort -u | wc -l)" = 3 ]

# Bob calls her before she is back, through his heart and straight to her old place. The heart is nearer than she is, and says at once that it does not know her.
in_ns gw1 tc qdisc add dev lan root netem delay 20ms
background calls bob ping -i0.5 10.77.0.1
sleep 2
START=$(seconds)
node alice
check "she comes back, and gets the new list from bob" wait_for 5 same_list alice
echo "      after $(since "$START") s"
check "then the new heart answers her" wait_for 20 online alice
check "and she reaches bob" wait_for 10 in_ns alice ping -c1 -W1 10.77.0.2
complete
