#!/bin/bash
# A LAN without IPv4: two machines talk over it, with and without the internet, and go on when one of them gets another address.
# And a machine names no address that is of no use to others.
LAB=${LAB:-lan6}; . "$(dirname "$0")/../lib.sh"; trap finish EXIT

six() { local n=$1 a=$2; shift 2; in_ns "$n" ip -6 addr add "$a" dev "${IF:-eth0}" "$@"; } # NAME ADDRESS [more for ip]
# The LAN of a gateway is fd00:N::/64 as well. The gateway translates it, so what the heart sees is of no use on the LAN.
six_nat() { # GW
  local n=${LAN_OF[$1]}
  six "$1" "2001:db8::$n/64" nodad; IF=lan six "$1" "fd00:$n::1/64" nodad
  in_ns "$1" sysctl -qw net.ipv6.conf.all.forwarding=1
  in_ns "$1" ip6tables -t nat -A POSTROUTING -o eth0 -j MASQUERADE
  in_ns "$1" ip6tables -A FORWARD -i lan -j ACCEPT
  in_ns "$1" ip6tables -A FORWARD -m state --state ESTABLISHED,RELATED -j ACCEPT
  in_ns "$1" ip6tables -P FORWARD DROP
  in_ns "$1" ip6tables -A INPUT -i eth0 -p udp -m state --state NEW -j DROP
}
at() { # GW
  local n=${LAN_OF[$1]}
  six "$1" "2001:db8::$n/64" nodad; IF=lan six "$1" "fd00:$n::1/64" nodad
  in_ns "$1" sysctl -qw net.ipv6.conf.all.forwarding=1
  in_ns "$1" ip6tables -t nat -A POSTROUTING -o eth0 -j MASQUERADE
  in_ns "$1" ip6tables -A FORWARD -i lan -j ACCEPT
  in_ns "$1" ip6tables -A FORWARD -m state --state ESTABLISHED,RELATED -j ACCEPT
  in_ns "$1" ip6tables -P FORWARD DROP
  in_ns "$1" ip6tables -A INPUT -i eth0 -p udp -m state --state NEW -j DROP
}
# Delays what a machine sends over IPv4 (ip) or IPv6 (ipv6).
slow() { # NAME ip|ipv6
  in_ns "$1" tc qdisc add dev eth0 root handle 1: prio
  in_ns "$1" tc qdisc add dev eth0 parent 1:3 netem delay 20ms
  in_ns "$1" tc filter add dev eth0 parent 1: protocol "$2" u32 match u32 0 0 flowid 1:3
}
at() { vein_in "$1" peers | grep "$(address_of "$2")" | grep -qF "direct $3:"; } # FROM TO ADDRESS
talks_at() { in_ns "$1" ping -c1 -W1 "10.77.0.$2" && at "$1" "$3" "$4"; } # FROM LAST TO ADDRESS

backbone
six heart 2001:db8::1/64 nodad
OVER6="${HEART%@*}@[2001:db8::1]:9797"
nat gw1 11; six_nat gw1
for m in "alice 2" "bob 3"; do
  set -- $m
  behind "$1" gw1 "$2"; in_ns "$1" ip -4 addr flush dev eth0
done
in_ns alice sysctl -qw net.ipv6.conf.eth0.use_tempaddr=1
six alice fd00:11::2/64 nodad mngtmpaddr; six bob fd00:11::3/64 nodad
for m in alice bob; do in_ns $m ip -6 route add default via fd00:11::1; done
# One more that lasts, and then those that alice must keep to herself.
six alice fd00:11::2a/64 nodad
six alice fd00:11::d/64 nodad preferred_lft 0 valid_lft 3600
# The gateway has this one already.
IF=lan six gw1 fd00:11::9/64 nodad; six alice fd00:11::9/64
in_ns alice ip link add vpn0 type dummy; in_ns alice ip link set vpn0 up; IF=vpn0 six alice fd00:99::1/64 nodad
mkdir -m 700 "$STATE/alice"; echo '{"interfacePrefixBlacklist": ["vpn"]}' >"$STATE/alice/vein.conf"
wait_for 5 eval 'in_ns alice ip -6 -o addr show dev eth0 dadfailed | grep -q fd00:11::9/'
TEMPORARY=$(in_ns alice ip -6 -o addr show dev eth0 temporary | awk '{print $4}' | cut -d/ -f1)
for m in alice bob; do wait_for 10 in_ns $m ping -6 -c1 -W1 2001:db8::1; done

# Alice is in a network that bob knows nothing of, so he cannot tell its addresses from others. One is on a bridge, as when she
# brings in a LAN.
node alice --heart "$OVER6"
wait_for 5 vein_in alice status
OTHER=$(vein_in ctl net new other 10.78.0.0/24)
vein_in alice join "$OTHER" >/dev/null
wait_for 10 eval 'vein_in ctl net members "$OTHER" | grep -q "$(address_of alice)"'
vein_in ctl net allow "$OTHER" "$(address_of alice)" >/dev/null
INNER=
inner() { INNER=$(in_ns alice ip -6 -o addr show dev vein0 scope global | awk '{print $4}' | cut -d/ -f1); [ -n "$INNER" ]; }
wait_for 10 inner
in_ns alice ip link add br9 type bridge; in_ns alice ip link set br9 up; IF=br9 six alice "$INNER/48" nodad

# What bob sends to each of them. He tries every address that he is told.
count() { in_ns bob ip6tables -A OUTPUT -p udp -d "$1" -j ACCEPT; }
sent() { in_ns bob ip6tables -nvxL OUTPUT | awk -v a="$1" '$0 ~ a "([ /]|$)" { print $1; exit }'; }
unsent() { local n; n=$(sent "$1"); echo "$n packets"; [ "$n" = 0 ]; }
for a in fd00:11::2a "$TEMPORARY" fd00:11::d fd00:11::9 fd00:99::1 "$INNER"; do count "$a"; done

node bob --heart "$OVER6"
wait_for 5 vein_in bob status
for m in alice bob; do vein_in $m join "$NET" >/dev/null; wait_for 10 has_asked $m; done
vein_in ctl net allow "$NET" "$(address_of alice)" 10.77.0.1 >/dev/null
vein_in ctl net allow "$NET" "$(address_of bob)" 10.77.0.2 >/dev/null
START=$(seconds)
check "without IPv4, alice reaches bob at his LAN address" wait_for 15 talks_at alice 2 bob '[fd00:11::3]'
echo "      after $(since "$START") s"
check "and bob reaches alice at one of hers" wait_for 5 eval 'at bob alice "[fd00:11::2]" || at bob alice "[fd00:11::2a]"'
check "bob was told of alice's second address" eval '[ "$(sent fd00:11::2a)" -gt 0 ]'
check "alice has a temporary address" [ -n "$TEMPORARY" ]
check "bob was not told of it" unsent "$TEMPORARY"
check "nor of one on its way out" unsent fd00:11::d
check "nor of one that another machine has" unsent fd00:11::9
check "nor of one on an interface that she excluded" unsent fd00:99::1
check "alice has an address in another network ($INNER)" [ -n "$INNER" ]
check "bob was not told of it" unsent "$INNER"
in_ns alice ip -6 addr del fd00:11::2a/64 dev eth0

# --- Another address ---
FEW=5
start_ping() { background "$1" "$2" ping -D -i0.1 "$3"; PING=$LAST_PID; } # FILE FROM ADDRESS
stop_ping() { kill -INT "$PING"; wait "$PING"; }
renumber() { in_ns alice ip -6 addr del "$1/64" dev eth0; six alice "$2/64"; } # OLD NEW
answers() { tr -d '[]' <"$STATE/$1" | awk -v t="$2" '/ time=/ && $1 > t { n++ } END { print n + 0 }'; } # FILE FROM
short() { # FILE FROM
  local gap; gap=$(longest_gap "$STATE/$1" "$2"); echo "silent for $gap s"
  [ "$(answers "$1" "$2")" -gt 20 ] && awk -v g="$gap" -v f=$FEW 'BEGIN { exit !(g <= f) }'
}
changes() { # FILE OLD NEW WORDS
  start_ping "$1" bob 10.77.0.1
  sleep 1
  START=$(seconds)
  renumber "$2" "$3"
  check "$4, and bob finds the new one" wait_for 15 at bob alice "[$3]"
  echo "      after $(since "$START") s"
  sleep 3
  stop_ping
  check "the break was at most $FEW s" short "$1" "$START"
  sed 's/^/      /' "$STATE/last"
}
check "bob is at alice's first address" wait_for 15 talks_at bob 1 alice '[fd00:11::2]'
changes first fd00:11::2 fd00:11::22 "alice gets another address"
in_ns gw1 ip link set eth0 down
check "no ping lost in 18 s without internet" lossless in_ns alice ping -c90 -i0.2 -W1 10.77.0.2
sed 's/^/      /' "$STATE/last"
check "still on the LAN" at alice bob '[fd00:11::3]'
changes second fd00:11::22 fd00:11::23 "she gets another one while there is no internet"
complete
