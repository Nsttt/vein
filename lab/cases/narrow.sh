#!/bin/bash
# A way that carries only 1380 bytes, behind two routers that say nothing when a packet is too long for it, as behind some tunnels of providers. A full frame
# needs 1404. What is small passes, so the path counts as good, and nobody notices but those whose downloads hang.
LAB=${LAB:-narrow}; . "$(dirname "$0")/../lib.sh"; trap finish EXIT
backbone
nat gw1 11; nat gw2 12; nat gw3 13
# alice - home - (1380) - gw1 - the internet
behind home gw1 2
in_ns gw1 ip link set h2 mtu 1380; in_ns gw1 ip link set lan mtu 1380; in_ns home ip link set eth0 mtu 1380
space alice; wire alice eth0 home inner
in_ns home ip addr add 192.168.50.1/24 dev inner; in_ns alice ip addr add 192.168.50.2/24 dev eth0; in_ns alice ip route add default via 192.168.50.1
in_ns home sysctl -qw net.ipv4.ip_forward=1
in_ns home iptables -t nat -A POSTROUTING -o eth0 -j MASQUERADE
for g in home gw1; do in_ns $g iptables -I OUTPUT -p icmp --icmp-type fragmentation-needed -j DROP; done
behind bob gw2 2; behind carol gw3 2
# A Linux that has this on finds out by itself that long packets do not come through. Most have it off.
for m in alice bob; do in_ns $m sysctl -qw net.ipv4.tcp_mtu_probing=0; done
member alice 1; member bob 2; member carol 3
check "alice and bob are direct" wait_for 15 pings_to alice 10.77.0.2 direct bob
check "small packets pass" in_ns alice ping -q -c3 -i0.2 -W1 10.77.0.2
full() { in_ns "$1" ping -q -M do -s 1292 -c5 -i0.2 -W1 "$2"; } # FROM ADDRESS
check "and full ones, from alice" full alice 10.77.0.2
check "and from bob" full bob 10.77.0.1
head -c 2000000 /dev/urandom >"$STATE/file"
fetch() { # FROM ADDRESS
  background file "$1" socat -u TCP-LISTEN:7000,reuseaddr "OPEN:$STATE/got,creat,trunc"; local receiver=$LAST_PID
  wait_for 3 listening "$1" 7000
  in_ns "$2" timeout 15 socat -u "OPEN:$STATE/file" "TCP:$3:7000" && wait "$receiver" && cmp "$STATE/file" "$STATE/got"
}
check "a file from alice to bob" fetch bob alice 10.77.0.2
check "a file from bob to alice" fetch alice bob 10.77.0.1
complete
