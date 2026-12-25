#!/bin/bash
# Hearts of one's own beside those that everybody uses: a near aorta, and an artery that is farther away. Everybody is behind a NAT that
# cannot be punched, so each heart counts what it passes on. Then a machine that uses only its own hearts, with everything it sends written down.
LAB=${LAB:-own}; . "$(dirname "$0")/../lib.sh"; trap finish EXIT
internet; public near 1; public ctl 2; public far 3
in_ns far tc qdisc add dev eth0 root netem delay 40ms

# Each list is made on its first heart.
list_of() { # NAME LAST [--aorta]
  mkdir -p "$STATE/$1.list"
  (cd "$STATE/$1.list" && "$VEIN" --dir "$STATE/$1" artery init ${3:-} "198.51.100.$2:9797" && "$VEIN" --dir "$STATE/$1" artery sign "$([ -e aorta.json ] && echo aorta.json || echo artery.json)") >/dev/null
}
list_of near 1 --aorta; list_of far 3
ARTERY=$(address_of far); SEED="$(key_of far)@198.51.100.3:9797"
common() { for n in "$@"; do mkdir -p -m 700 "$STATE/$n"; cp "$STATE/near.list/aorta" "$STATE/$n/aorta"; done; }
graft() { for n in "$@"; do wait_for 5 vein_in "$n" status; vein_in "$n" graft "$ARTERY" "$SEED" >/dev/null; done; }
has_artery() { vein_in "$1" arteries | grep -q "$ARTERY  ok"; }

common near ctl alice bob carol dave
mkdir -p "$STATE/far/arteries.d"; cp "$STATE/far.list/$ARTERY.artery" "$STATE/far/arteries.d/"
node near; node far; node ctl
graft ctl
NET=$(vein_in ctl net new lab "$RANGE")
i=11; for m in alice bob carol dave; do nat gw$m $i symmetric; behind $m gw$m 2; i=$((i + 1)); done

# Joins NAME, at address LAST. Its files say which hearts it has.
comes() { # NAME LAST
  wait_for 5 vein_in "$1" status
  vein_in "$1" join "$NET" >/dev/null
  wait_for 15 has_asked "$1"
  vein_in ctl net allow "$NET" "$(address_of "$1")" "${RANGE%.*}.$2" >/dev/null
  wait_for 15 has_addresses "$1" "$2"
}
node alice; node bob; node carol
graft alice bob
comes alice 1; comes bob 2; comes carol 3
passed_on() { vein_in "$1" status --json | jq .relayedBytes; }
# Whether heart NAME passes on next to nothing. Whoever has just joined opens a session with each of the others, and that takes about 3 kB for each.
rests() { local before; before=$(passed_on "$1"); sleep 0.5; [ $(($(passed_on "$1") - before)) -lt 500 ]; }
# Sends pings from FROM to ADDRESS, and passes if heart THIS passed them on and heart OTHER did not.
goes_by() { # THIS OTHER FROM ADDRESS
  wait_for 10 rests "$2" || return 1
  local this other; this=$(passed_on "$1"); other=$(passed_on "$2")
  in_ns "$3" ping -q -c10 -i0.1 -W2 -s 1000 "$4" || return 1
  this=$(($(passed_on "$1") - this)); other=$(($(passed_on "$2") - other))
  echo "$1 passed on $this bytes, and $2 $other"
  [ "$this" -gt 20000 ] && [ "$other" -lt 5000 ]
}
check "alice and bob, who both have the artery, use its heart, though the other one is nearer" wait_for 20 goes_by far near alice 10.77.0.2
check "both ways" goes_by far near bob 10.77.0.1
# Only alice has the artery, so its heart does not know carol.
check "alice and carol, who has not got it, meet at the heart that both have" wait_for 20 goes_by near far alice 10.77.0.3
graft carol; wait_for 10 has_artery carol
check "carol gets the artery, and the two move to its heart" wait_for 20 goes_by far near alice 10.77.0.3

stop() { local p; eval "p=\$PID_$1"; kill "$p"; wait "$p" 2>/dev/null; return 0; }
stop far
helps() { local before; before=$(passed_on near); in_ns alice ping -q -c5 -i0.2 -W2 -s 1000 10.77.0.2 && [ $(($(passed_on near) - before)) -gt 8000 ]; }
check "the heart of the artery is off, and the aorta's helps out" wait_for 30 helps
node far
check "it is back, and the pair goes back to it" wait_for 20 goes_by far near alice 10.77.0.2

# dave has the aorta like everybody, and does not want it. Everything that he sends on either of his two network cards is written down, from
# before his node starts.
nat gwdave2 20 symmetric; second_card dave wlan0 gwdave2 2
echo '{"ownHeartsOnly": true}' >"$STATE/dave/vein.conf"
background sniffer dave tcpdump -Z root -U -s0 -ni any -w "$STATE/dave.pcap"
background sniffer2 alice tcpdump -Z root -U -s0 -ni any -w "$STATE/alice.pcap"
to_near() { tcpdump -nr "$STATE/$1.pcap" 'host 198.51.100.1' 2>/dev/null | wc -l; }
none_to_near() { [ -s "$STATE/dave.pcap" ] || return 1; echo "$(to_near dave) packets"; tcpdump -nr "$STATE/dave.pcap" 'host 198.51.100.1' 2>/dev/null | head -3; [ "$(to_near dave)" = 0 ]; }
sleep 1
node dave
wait_for 5 vein_in dave status
check "dave's node says that it knows no heart, and why" eval 'vein_in dave status | tee /dev/stderr | grep -q "knows no heart.*ownHeartsOnly"'
graft dave
comes dave 4
check "with the artery he joins, and reaches alice through its heart" wait_for 20 goes_by far near dave 10.77.0.1
crash dave; node dave
check "after a restart too" wait_for 20 goes_by far near dave 10.77.0.1
check "he knows both ways out" eval 'vein_in dave status | grep -q "^ways out: eth0.*wlan0"'
in_ns gwdave iptables -I FORWARD -i lan -j DROP
check "one of them dies, and he goes on over the other" wait_for 20 goes_by far near dave 10.77.0.1
over_wlan0() { tcpdump -nr "$STATE/dave.pcap" 'src host 192.168.20.2 and dst host 198.51.100.3' 2>/dev/null | grep -q .; }
check "which is in the capture" over_wlan0
stop far
in_ns dave ping -q -c20 -i1 -W1 10.77.0.1 >/dev/null
tried_tcp() { tcpdump -nr "$STATE/dave.pcap" 'tcp and dst host 198.51.100.3' 2>/dev/null | grep -q .; }
check "without its heart he looks for that one alone, over TCP as well" tried_tcp
sleep 1
check "and in all that time nothing went to the heart of the aorta" none_to_near
check "while alice sent it $(to_near alice) packets" [ "$(to_near alice)" -gt 10 ]
complete
