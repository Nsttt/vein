#!/bin/bash
# A network with the range of a LAN. At home a member may not use the range, and is direct over the LAN all the same.
# Away it uses the range, and then no packet for the LAN address of a peer goes into the tunnel.
LAB=${LAB:-range}; . "$(dirname "$0")/../lib.sh"; trap finish EXIT
direct_at() { vein_in "$1" peers | grep "$(address_of "$2")" | grep -q "direct $3:"; }
v4_on() { in_ns "$1" ip -4 -o addr show dev vein0; }
withheld() { [ -n "$(v6_of "$1")" ] && [ -z "$(v4_on "$1")" ]; }
says_why() { vein_in "$1" networks | grep "its IPv4 range is not used"; }
# Pings each time it looks: a pair that says nothing looks for no path.
talks_at() { in_ns "$1" ping -c1 -W1 "$(v6_of "$2")" && direct_at "$1" "$2" "$3"; }
# Counts what a node sends from its own port into its own network.
watch_tunnel() { in_ns "$1" iptables -A OUTPUT -o vein0 -p udp --sport 9797 -j ACCEPT; }
looped() { in_ns "$1" iptables -nvxL OUTPUT | awk '/spt:9797/ { print $1 }'; }
none_looped() { local n; n=$(looped "$1"); echo "$n packets"; [ "$n" = 0 ]; }

backbone 192.168.11.0/24
nat gw1 11; nat gw2 12
behind alice gw1 2; behind bob gw1 3; behind carol gw2 5
for n in alice bob carol; do watch_tunnel $n; done
# Alice and carol get the address that they have at home, too.
admit alice 2; admit bob 9; admit carol 5
check "alice gets no IPv4 address, since the LAN has the range" wait_for 10 withheld alice
check "nor does bob" wait_for 10 withheld bob
check "she is told why" says_why alice
check "carol, who is away, gets hers" wait_for 10 has_addresses carol 5
check "alice reaches bob at his LAN address" wait_for 15 talks_at alice bob 192.168.11.3
check "bob reaches alice at hers" wait_for 10 talks_at bob alice 192.168.11.2
check "no ping is lost" lossless in_ns alice ping -c20 -i0.1 -W1 "$(v6_of bob)"
check "carol is direct through bob's router" wait_for 20 talks_at carol bob 198.51.100.11

# Alice leaves and carol comes home at the same time, since a node looks at its surroundings only every 30 s.
move alice gw2 4; move carol gw1 5
check "away from home alice uses the range" wait_for 50 has_addresses alice 2
check "she is direct through bob's router" wait_for 20 talks_at alice bob 198.51.100.11
check "and he through hers" wait_for 10 talks_at bob alice 198.51.100.12
check "at home carol gives the range up" wait_for 50 withheld carol
check "and reaches bob at his LAN address" wait_for 20 talks_at carol bob 192.168.11.3
check "bob reaches her at hers" wait_for 10 talks_at bob carol 192.168.11.5
check "alice's pings are not lost" lossless in_ns alice ping -c20 -i0.1 -W1 "$(v6_of bob)"
check "nor carol's" lossless in_ns carol ping -c20 -i0.1 -W1 "$(v6_of bob)"
for n in alice bob carol; do check "no packet of $n went into its own tunnel" none_looped $n; done
complete
