#!/bin/bash
# IPv4 and IPv6 at once: a machine that has both reaches peers that have only one of them, whichever way it talks to its
# heart, and one that loses either goes on with the other.
LAB=${LAB:-dual}; . "$(dirname "$0")/../lib.sh"; trap finish EXIT

# The internet is 2001:db8::/64 as well, and the LAN behind the gateway at 198.51.100.N is 2001:db8:N::/64. Nothing
# translates IPv6, but the gateway only lets answers in, as home routers do.
six() { in_ns "$1" ip -6 addr add "$2" dev "${3:-eth0}" nodad; }
SIX_LANS=()
six_nat() { # GW
  local n=${LAN_OF[$1]} other
  six "$1" "2001:db8::$n/64"; six "$1" "2001:db8:$n::1/64" lan
  in_ns "$1" sysctl -qw net.ipv6.conf.all.forwarding=1
  in_ns "$1" ip6tables -A FORWARD -i lan -j ACCEPT
  in_ns "$1" ip6tables -A FORWARD -m state --state ESTABLISHED,RELATED -j ACCEPT
  in_ns "$1" ip6tables -P FORWARD DROP
  in_ns heart ip -6 route add "2001:db8:$n::/64" via "2001:db8::$n"
  for other in "${SIX_LANS[@]}"; do
    in_ns "$1" ip -6 route add "2001:db8:${LAN_OF[$other]}::/64" via "2001:db8::${LAN_OF[$other]}"
    in_ns "$other" ip -6 route add "2001:db8:$n::/64" via "2001:db8::$n"
  done
  SIX_LANS+=("$1")
}
six_behind() { local n=${LAN_OF[$2]}; six "$1" "2001:db8:$n::$3/64"; in_ns "$1" ip -6 route add default via "2001:db8:$n::1"; } # NAME GW H

backbone
six heart 2001:db8::1/64
nat gw1 11; nat gw2 12; nat gw3 13; nat gw4 14
six_nat gw1; six_nat gw3; six_nat gw4
behind alice gw1 2; six_behind alice gw1 2
behind bob gw2 2
behind carol gw3 2; six_behind carol gw3 2
behind dave gw4 2; six_behind dave gw4 2
in_ns dave ip -4 addr flush dev eth0
# A router needs a moment before it passes IPv6 on.
for m in alice carol dave; do wait_for 10 in_ns $m ping -6 -c1 -W1 2001:db8::1; done

# The aorta lists both places of the heart, and a node starts with the first. There are two versions of it, so that each
# family is the first for somebody.
aorta() { (cd "$STATE" && "$VEIN" --dir "$STATE/heart" artery "$@") >>"$STATE/aorta.log" 2>&1; }
aorta init --aorta '[2001:db8::1]:9797' 198.51.100.1:9797; aorta sign aorta.json
for m in alice bob carol dave; do mkdir -m 700 "$STATE/$m"; done
cp "$STATE/aorta" "$STATE/alice/aorta"; cp "$STATE/aorta" "$STATE/dave/aorta"
jq '.hearts[0].stableEndpoints |= reverse' "$STATE/aorta.json" >"$STATE/turned" && cat "$STATE/turned" >"$STATE/aorta.json"; aorta sign aorta.json
cp "$STATE/aorta" "$STATE/bob/aorta"; cp "$STATE/aorta" "$STATE/carol/aorta"
OVER4=$HEART; OVER6="${HEART%@*}@[2001:db8::1]:9797"
member alice 1 "$OVER6"; member bob 2 "$OVER4"; member carol 3 "$OVER4"; member dave 4 "$OVER6"
heart_over() { vein_in "$1" peers | grep AORTA | grep -qF "$2"; } # NAME ADDRESS
check "alice and dave talk to the heart over IPv6, bob and carol over IPv4" eval \
  'heart_over alice "[2001:db8::1]" && heart_over dave "[2001:db8::1]" && heart_over bob 198.51.100.1 && heart_over carol 198.51.100.1'

START=$(seconds)
check "alice is direct with bob, who has only IPv4" wait_for 8 pings_to alice 10.77.0.2 direct bob
echo "      after $(since "$START") s"
check "both ways" wait_for 3 path_is bob alice direct
START=$(seconds)
check "carol is direct with dave, who has only IPv6" wait_for 8 pings_to carol 10.77.0.4 direct dave
echo "      after $(since "$START") s"
check "both ways" wait_for 3 path_is dave carol direct
check "alice and carol, who have both, are direct" wait_for 8 pings_to alice 10.77.0.3 direct carol
check "bob and dave have nothing in common but the heart" wait_for 8 pings_to bob 10.77.0.4 relayed dave

# Pings that run until told to stop, one for each second machine.
start_ping() { background "alice-$1" alice ping -D -i0.1 "$2"; eval "PING_$1=$LAST_PID"; } # TO ADDRESS
stop_ping() { local p; eval "p=\$PING_$1"; kill -INT "$p"; wait "$p"; }
stop4() { in_ns gw1 iptables "$1" FORWARD -j DROP; } # -I or -D
stop6() { in_ns gw1 ip6tables "$1" FORWARD -j DROP; }

check "alice is direct with dave" wait_for 8 pings_to alice 10.77.0.4 direct dave
start_ping dave 10.77.0.4
sleep 0.5
stop4 -I
check "IPv4 stops at alice, and she reaches bob through the heart" wait_for 15 pings_to alice 10.77.0.2 relayed bob
sleep 5
stop_ping dave
check "alice and dave noticed nothing" unbroken "$STATE/alice-dave"
sed 's/^/      /' "$STATE/last"
check "she still talks to the heart over IPv6" heart_over alice "[2001:db8::1]"
START=$(seconds)
stop4 -D
check "IPv4 is back, and alice and bob are direct again" wait_for 30 pings_to alice 10.77.0.2 direct bob
echo "      after $(since "$START") s"

start_ping bob 10.77.0.2
sleep 0.5
START=$(seconds)
stop6 -I
check "IPv6 stops at alice, and she talks to the heart over IPv4" wait_for 15 heart_over alice 198.51.100.1
echo "      after $(since "$START") s"
check "she reaches dave through the heart" wait_for 15 pings_to alice 10.77.0.4 relayed dave
stop_ping bob
check "alice and bob noticed nothing" unbroken "$STATE/alice-bob"
sed 's/^/      /' "$STATE/last"
stop6 -D

# No aorta here: both places come from the name.
nat gw5 15; six_nat gw5; behind erin gw5 2; six_behind erin gw5 2
wait_for 10 in_ns erin ping -6 -c1 -W1 2001:db8::1
mkdir -p "/etc/netns/$(ns erin)"; printf '198.51.100.1 heart.lab\n2001:db8::1 heart.lab\n' >"/etc/netns/$(ns erin)/hosts"
member erin 5 "${HEART%@*}@heart.lab:9797"
check "erin knows the heart by a name with both, and is direct with bob" wait_for 8 pings_to erin 10.77.0.2 direct bob
check "and with dave" wait_for 8 pings_to erin 10.77.0.4 direct dave
rm -r "/etc/netns/$(ns erin)"
complete
