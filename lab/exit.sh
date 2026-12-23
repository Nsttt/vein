#!/bin/bash
# Routes a network sets: a LAN behind a member, and all traffic through one, with allowDefault.
LAB=${LAB:-exit}; . "$(dirname "$0")/lib.sh"; trap finish EXIT
routes() { in_ns alice ip -4 route; }
has_route() { routes | grep -qF "$1"; }
lacks_route() { ! has_route "$1"; }
through_bob() { # The server sees alice come from bob's router.
  in_ns server timeout 4 tcpdump -ni eth0 -c1 icmp >"$STATE/seen" 2>/dev/null & local p=$!; sleep 0.5
  in_ns alice ping -c3 -i0.3 -W1 198.51.100.50 >/dev/null; wait $p; cat "$STATE/seen"; grep -q "198.51.100.12 >" "$STATE/seen"
}

backbone; public server 50; nat gw1 11; nat gw2 12; behind alice gw1 2; behind bob gw2 3
member alice 1; member bob 2
in_ns bob sysctl -qw net.ipv4.ip_forward=1; in_ns bob iptables -t nat -A POSTROUTING -o eth0 -j MASQUERADE
check "alice reaches bob directly" wait_for 15 pings_to alice 10.77.0.2 direct bob
vein_in ctl net route lab add 0.0.0.0/0 via 10.77.0.2 >/dev/null; vein_in ctl net route lab add 192.168.77.0/24 via 10.77.0.2 >/dev/null
check "a route to a private range is taken" wait_for 5 has_route "192.168.77.0/24 via 10.77.0.2 dev vein0"
check "the default route is not" lacks_route "0.0.0.0/1"
check "alice lets the network have it" vein_in alice set "$NET" allowDefault=1
check "it is there when set returns" has_route "0.0.0.0/1 via 10.77.0.2 dev vein0"
check "her own is still there" has_route "default via 192.168.11.1 dev eth0"
check "the root stays outside" has_route "198.51.100.1 via 192.168.11.1 dev eth0"
check "her traffic goes through bob" through_bob
sleep 6; check "bob is still direct" path_is alice bob direct
crash root; sleep 3; node root --serve-root
back() { vein_in alice status | grep -q "roots 1 of 1"; }
check "a root that restarts is found again" wait_for 20 back
check "alice takes it back" vein_in alice set "$NET" allowDefault=0
check "it is gone when set returns" lacks_route "0.0.0.0/1"
check "and so are the host routes" lacks_route "198.51.100.1 via"
check "the other route stays" has_route "192.168.77.0/24 via 10.77.0.2 dev vein0"
complete
