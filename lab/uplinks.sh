#!/bin/bash
# A machine with two ways to the internet, behind two routers. The one in use dies without a word, in both directions or in one,
# and comes back. Then the same with a card that is for emergencies only, and a cable that is pulled.
LAB=${LAB:-uplnk}; . "$(dirname "$0")/lib.sh"; trap finish EXIT
backbone
nat gw1 11; nat gw2 12; nat gw3 13; nat gw4 14; nat gw5 15
behind alice gw1 2; behind bob gw2 2; behind carol gw4 2

# Another network card for NAME, behind GW. The system prefers the first, since this one has a higher metric.
second_card() { # NAME CARD GW H
  local n=${LAN_OF[$3]}
  wire "$1" "$2" "$3" "h$4"
  in_ns "$3" ip link set "h$4" master lan
  in_ns "$1" ip addr add "192.168.$n.$4/24" dev "$2"
  in_ns "$1" ip route add default via "192.168.$n.1" dev "$2" metric 600
  # As most distributions have it. With 1 the system drops answers that come in on a card it would not use itself.
  for i in all eth0 "$2"; do in_ns "$1" sysctl -qw "net.ipv4.conf.$i.rp_filter=2"; done
}
second_card alice wlan0 gw3 2
mkdir -p "$STATE/carol"; echo '{"interfacePrefixEmergency": ["wwan"]}' >"$STATE/carol/vein.conf"
second_card carol wwan0 gw5 2
member alice 1; member bob 2; member carol 3

# The router of an uplink stops passing packets on, in the directions named: up, down or both. No interface goes down.
kills() { case $2 in up | both) in_ns "$1" iptables -I FORWARD -i lan -j DROP ;; esac; case $2 in down | both) in_ns "$1" iptables -I FORWARD -o lan -j DROP ;; esac; }
heals() { while in_ns "$1" iptables -D FORWARD -i lan -j DROP 2>/dev/null || in_ns "$1" iptables -D FORWARD -o lan -j DROP 2>/dev/null; do :; done; }
over() { vein_in "$1" peers --json | jq -e --arg a "$(address_of "$2")" --arg c "$3" 'any(.[]; .address == $a and .paths[0].card == $c)'; } # FROM TO CARD, or "" for that of the system
second() { vein_in "$1" peers --json | jq -e --arg a "$(address_of "$2")" --arg c "$3" 'any(.[]; .address == $a and any(.paths[]; .preferred == false and .card == $c))'; }
start_ping() { background "$1-$2" "$1" ping -D -i0.1 "$3"; eval "PING_$1=$LAST_PID"; } # FROM TO ADDRESS
stop_ping() { local p; eval "p=\$PING_$1"; kill -INT "$p"; wait "$p"; }
gap() { longest_gap "$STATE/$1" "$2"; } # FILE FROM
below() { awk -v g="$1" -v m="$2" 'BEGIN { exit !(g >= 0 && g < m) }'; }
sent_over() { in_ns "$1" cat "/sys/class/net/$2/statistics/tx_packets"; }

check "alice knows both ways out" eval 'vein_in alice status | grep -q "^ways out: eth0 (used by the system), wlan0$"'
check "carol knows that one of hers is for emergencies" eval 'vein_in carol status | grep -q "^ways out: eth0 (used by the system), wwan0 (for emergencies only)$"'
check "alice is direct with bob over the card that the system uses" wait_for 15 eval 'pings_to alice 10.77.0.2 direct bob && over alice bob ""'
check "and has a second path over the other" wait_for 25 pings_and alice 10.77.0.2 second alice bob wlan0
check "carol is direct too" wait_for 15 pings_to carol 10.77.0.2 direct bob
start_ping alice bob 10.77.0.2
start_ping carol bob 10.77.0.2
start_ping bob alice 10.77.0.1
sleep 12
check "nothing but the ARP of the system went over carol's card for emergencies: $(sent_over carol wwan0) packets" [ "$(sent_over carol wwan0)" -lt 25 ]

for way in both up down; do
  # Not in the moment in which they have just come back: a node that has moved follows nobody for 2 s, and then the gap is about twice as long.
  sleep 3
  START=$(seconds); CUT=$START; kills gw1 $way
  [ $way = both ] && kills gw4 both
  sleep 5
  G=$(gap alice-bob "$START"); H=$(gap bob-alice "$START")
  check "alice's uplink dies ($way): her pings stop for $G s" below "$G" 1
  check "and those of bob to her for $H s" below "$H" 1
  check "she is direct with bob over the other" over alice bob wlan0
  START=$(seconds); heals gw1
  if [ $way = both ]; then
    check "carol's dies too, and she goes on over the one for emergencies" wait_for 10 over carol bob wwan0
    G=$(gap carol-bob "$CUT")
    check "after $G s" below "$G" 5
    START2=$(seconds); heals gw4
  fi
  check "it is back, and so is she before long" wait_for 75 over alice bob ""
  check "without a second gap: $(gap alice-bob "$START") s" below "$(gap alice-bob "$START")" 0.5
  if [ $way = both ]; then
    check "carol is back on hers" wait_for 60 over carol bob ""
    check "without a gap: $(gap carol-bob "$START2") s" below "$(gap carol-bob "$START2")" 0.5
  fi
done
stop_ping carol
complete
