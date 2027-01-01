#!/bin/bash
# A heart with two addresses on one network card. Whoever asks at either has to get the answer from there: a home router lets nothing
# else in.
LAB=${LAB:-addresses}; . "$(dirname "$0")/../lib.sh"; trap finish EXIT
backbone
in_ns heart ip addr add 198.51.100.50/24 dev eth0
for a in 1 50; do in_ns heart ip -6 addr add 2001:db8::$a/64 dev eth0 nodad; done
nat gw1 11; nat gw2 12; nat gw3 13
behind alice gw1 2; behind bob gw2 2; behind erin gw3 2
# These two have no router, but a firewall that lets in only answers.
for m in "carol 21" "dave 22"; do
  set -- $m; public $1 $2; in_ns $1 ip -6 addr add 2001:db8::$2/64 dev eth0 nodad
  in_ns $1 ip6tables -A INPUT -i lo -j ACCEPT; in_ns $1 ip6tables -A INPUT -p icmpv6 -j ACCEPT
  in_ns $1 ip6tables -A INPUT -m state --state ESTABLISHED,RELATED -j ACCEPT; in_ns $1 ip6tables -P INPUT DROP
done
KEY=${HEART%@*}
over_udp() { vein_in "$1" peers | grep HEART | grep -qF "direct $2:"; } # NAME ADDRESS
member alice 1 "$KEY@198.51.100.1:9797"; member bob 2 "$KEY@198.51.100.50:9797"; member erin 3 "$KEY@198.51.100.1:9797"
node carol --heart "$KEY@[2001:db8::1]:9797"; node dave --heart "$KEY@[2001:db8::50]:9797"
for m in carol dave; do wait_for 5 vein_in $m status; done
sleep 12
check "alice talks to the first address of the heart over UDP" over_udp alice 198.51.100.1
check "bob talks to the second over UDP" over_udp bob 198.51.100.50
check "carol talks to the first over IPv6 and UDP" over_udp carol '[2001:db8::1]'
check "dave talks to the second over IPv6 and UDP" over_udp dave '[2001:db8::50]'
check "alice and erin are direct" wait_for 20 pings_to alice 10.77.0.3 direct erin
check "alice and bob are direct" wait_for 20 pings_to alice 10.77.0.2 direct bob
# The one that bob asks goes away while everybody talks, and comes back. Nobody else notices.
in_ns heart ip addr del 198.51.100.50/24 dev eth0
check "the others go on" in_ns alice ping -q -c5 -i0.2 -W1 10.77.0.3
# `peers` goes on showing where a heart was last.
online() { vein_in "$1" status --json | jq -e .online; }
check "bob notices that it is gone" wait_for 70 fails online bob
in_ns heart ip addr add 198.51.100.50/24 dev eth0
check "and is back over UDP when it is back" wait_for 60 eval 'online bob && over_udp bob 198.51.100.50'
complete
