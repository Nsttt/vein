#!/bin/bash
# LANs with IPv4 and IPv6: two machines take the faster one, also when it comes later.
LAB=${LAB:-both}; . "$(dirname "$0")/../lib.sh"; trap finish EXIT

six() { local n=$1 a=$2; shift 2; in_ns "$n" ip -6 addr add "$a" dev eth0 "$@"; } # NAME ADDRESS [more for ip]
# Delays what a machine sends over IPv4 (ip) or IPv6 (ipv6).
slow() { # NAME ip|ipv6
  in_ns "$1" tc qdisc add dev eth0 root handle 1: prio
  in_ns "$1" tc qdisc add dev eth0 parent 1:3 netem delay 20ms
  in_ns "$1" tc filter add dev eth0 parent 1: protocol "$2" u32 match u32 0 0 flowid 1:3
}
at() { vein_in "$1" peers | grep "$(address_of "$2")" | grep -qF "direct $3:"; } # FROM TO ADDRESS
talks_at() { in_ns "$1" ping -c1 -W1 "10.77.0.$2" && at "$1" "$3" "$4"; } # FROM LAST TO ADDRESS

backbone
nat gw2 12; nat gw3 13
# On the first LAN IPv4 is slow, and IPv6 comes later. On the second IPv6 is slow, and there from the start.
for m in "carol gw2 2 ip" "dave gw2 3 ip" "erin gw3 2 ipv6" "frank gw3 3 ipv6"; do
  set -- $m
  behind "$1" "$2" "$3"; slow "$1" "$4"
done
six erin fd00:13::2/64 nodad; six frank fd00:13::3/64 nodad
member carol 3; member dave 4; member erin 5; member frank 6
check "carol is direct with dave over IPv4, which is slow" wait_for 15 talks_at carol 4 dave 192.168.12.3
six carol fd00:12::2/64; six dave fd00:12::3/64
START=$(seconds)
check "both get IPv6, which is fast, and carol moves to it" wait_for 20 talks_at carol 4 dave '[fd00:12::3]'
echo "      after $(since "$START") s"
check "so does dave" wait_for 20 talks_at dave 3 carol '[fd00:12::2]'
crash carol; node carol --heart "$HEART"
check "with both from the start, carol takes IPv6" wait_for 20 talks_at carol 4 dave '[fd00:12::3]'
check "erin and frank, whose IPv6 is slow, take IPv4" wait_for 15 talks_at erin 6 frank 192.168.13.3
check "both ways" wait_for 10 talks_at frank 5 erin 192.168.13.2
# Most of them, and not their mean: a busy machine may hold up one ping for longer than the slow way takes for all.
quick() { in_ns "$1" ping -c10 -i0.1 "$2" | tee /dev/stderr | awk -F'time=' 'NF > 1 && $2 + 0 < 15 { n++ } END { exit !(n >= 7) }'; } # NAME ADDRESS
check "carol's pings take the fast way" quick carol 10.77.0.4
check "and erin's" quick erin 10.77.0.6

# IPv6 dies between carol and dave without a word. First both ways, then only towards dave.
six_dies() { for m in "$@"; do in_ns "$m" ip6tables -I INPUT -i eth0 -p udp -j DROP; done; }
six_lives() { for m in "$@"; do in_ns "$m" ip6tables -D INPUT -i eth0 -p udp -j DROP; done; }
gap_when() { # COMMAND...
  background ping carol ping -D -i0.1 10.77.0.4; local p=$LAST_PID start
  sleep 1; start=$(seconds); "$@"; sleep 4
  kill -INT $p; wait $p
  GAP=$(longest_gap "$STATE/ping" "$start")
}
short() { awk -v g="$GAP" 'BEGIN { exit !(g > 0 && g < 1) }'; }
second() { vein_in "$1" peers --json | jq -e --arg a "$(address_of "$2")" --arg p "$3" 'any(.[]; .address == $a and any(.paths[]; .preferred == false and (.address | contains($p))))'; }
check "carol has IPv4 as a second path" wait_for 20 second carol dave 192.168.12.3
gap_when six_dies carol dave
check "IPv6 dies, and pings go over IPv4 after $GAP s" short
check "carol and dave are direct there" eval 'at carol dave 192.168.12.3 && at dave carol 192.168.12.2'
six_lives carol dave
check "IPv6 is back, and is the second path now" wait_for 25 second carol dave '[fd00:12::3]'
in_ns carol ping -c20 -i0.1 10.77.0.4 >/dev/null
crash carol; node carol --heart "$HEART"
check "carol starts again, and takes IPv6" wait_for 20 talks_at carol 4 dave '[fd00:12::3]'
check "with IPv4 as a second path" wait_for 20 second carol dave 192.168.12.3
check "and dave has one too" wait_for 20 second dave carol 192.168.12.2
gap_when six_dies dave
check "IPv6 dies in one direction, and pings go over IPv4 after $GAP s" short
complete
