#!/bin/bash
# Two machines on one LAN talk over it, not through their gateway, and keep talking when it goes offline.
LAB=${LAB:-lan}; . "$(dirname "$0")/../lib.sh"; trap finish EXIT
backbone
nat gw1 11 symmetric
behind alice gw1 2; behind bob gw1 3
member alice 1; member bob 2
on_lan() { vein_in "$1" peers | grep "$(address_of "$2")" | grep -q "direct $3:"; }
check "ping" in_ns alice ping -c3 -i0.2 -W3 10.77.0.2
check "alice reaches bob at his LAN address" wait_for 10 on_lan alice bob 192.168.11.3
check "bob reaches alice at hers" wait_for 10 on_lan bob alice 192.168.11.2
in_ns gw1 ip link set eth0 down
# Longer than the 15 s an unconfirmed direct path lives.
check "no ping lost in 18 s without internet" lossless in_ns alice ping -c90 -i0.2 -W1 10.77.0.2
sed 's/^/      /' "$STATE/last"
check "still on the LAN" on_lan alice bob 192.168.11.3
complete
