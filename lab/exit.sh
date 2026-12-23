#!/bin/bash
# Routes a network sets: a LAN behind a member, and all traffic through one, with allowDefault.
LAB=${LAB:-exit}; . "$(dirname "$0")/lib.sh"; trap 'rm -rf "/etc/netns/$(ns alice)"; finish' EXIT
routes() { in_ns alice ip -4 route; }
has_route() { routes | grep -qF "$1"; }
lacks_route() { ! has_route "$1"; }
through_bob() { # The server sees alice come from bob's router.
  in_ns server timeout 4 tcpdump -ni eth0 -c1 icmp >"$STATE/seen" 2>/dev/null & local p=$!; sleep 0.5
  in_ns alice ping -c3 -i0.3 -W1 198.51.100.50 >/dev/null; wait $p; cat "$STATE/seen"; grep -q "198.51.100.12 >" "$STATE/seen"
}

backbone; public server 50; nat gw1 11; nat gw2 12; behind alice gw1 2; behind bob gw2 3
# The rest of alice's LAN: more than a /24, IPv6, and a name server somewhere behind the router.
in_ns alice ip addr add 10.20.0.5/20 dev eth0; in_ns alice ip addr add fd99:1:2:3::5/64 dev eth0 nodad
mkdir -p "/etc/netns/$(ns alice)"; echo 'nameserver 10.60.0.53' >"/etc/netns/$(ns alice)/resolv.conf"
member alice 1; member bob 2
in_ns bob sysctl -qw net.ipv4.ip_forward=1; in_ns bob iptables -t nat -A POSTROUTING -o eth0 -j MASQUERADE
check "alice reaches bob directly" wait_for 15 pings_to alice 10.77.0.2 direct bob
vein_in ctl net route lab add 0.0.0.0/0 via 10.77.0.2 >/dev/null; vein_in ctl net route lab add 192.168.77.0/24 via 10.77.0.2 >/dev/null
check "a route to a private range is taken" wait_for 5 has_route "192.168.77.0/24 via 10.77.0.2 dev vein0"
check "the default route is not" lacks_route "0.0.0.0/1"
for r in 10.20.14.0/24 10.20.0.0/16 fd99:1:2:3::/64 fd99:1:2:3::1/128 10.60.0.0/16 10.61.0.0/16 fd99:1:2:4::/64; do vein_in ctl net route lab add $r >/dev/null; done
both() { in_ns alice ip route; in_ns alice ip -6 route; }
all_six() { both | grep "dev vein0" | grep -F "$1"; }
check "a private range beside hers is taken" wait_for 5 all_six 10.61.0.0/16
check "an IPv6 one too" wait_for 5 all_six fd99:1:2:4::/64
check "nothing on her own LAN is" fails all_six 10.20.
check "not with IPv6 either" fails all_six fd99:1:2:3:
check "nor the range of her name server" fails all_six 10.60.0.0/16
check "alice lets the network answer names" vein_in alice set "$NET" allowDNS=1
check "then it is" all_six 10.60.0.0/16
vein_in alice set "$NET" allowDNS=0 >/dev/null
check "alice lets the network have it" vein_in alice set "$NET" allowDefault=1
check "it is there when set returns" has_route "0.0.0.0/1 via 10.77.0.2 dev vein0"
check "her own is still there" has_route "default via 192.168.11.1 dev eth0"
check "the heart stays outside" has_route "198.51.100.1 via 192.168.11.1 dev eth0"
check "her traffic goes through bob" through_bob
sleep 6; check "bob is still direct" path_is alice bob direct
crash heart; sleep 3; node heart --serve-heart
back() { vein_in alice status | grep -q "hearts 1 of 1"; }
check "a heart that restarts is found again" wait_for 20 back
check "alice takes it back" vein_in alice set "$NET" allowDefault=0
check "it is gone when set returns" lacks_route "0.0.0.0/1"
check "and so are the host routes" lacks_route "198.51.100.1 via"
check "the other route stays" has_route "192.168.77.0/24 via 10.77.0.2 dev vein0"
complete
