#!/bin/bash
# Two symmetric NATs cannot be punched. Traffic must keep flowing through the heart.
LAB=${LAB:-symm}; . "$(dirname "$0")/lib.sh"; trap finish EXIT
backbone
nat gw1 11 symmetric; nat gw2 12 symmetric
behind alice gw1 2; behind bob gw2 2
member alice 1; member bob 2
check "ping through the heart" in_ns alice ping -c5 -i0.2 -W3 10.77.0.2
sleep 6
check "still relayed after punching gave up" path_is alice bob relayed
check "full-size frames fit when relayed" in_ns alice ping -c3 -i0.2 -W3 -M do -s 1292 10.77.0.2
background iperf bob iperf3 -s
wait_for 5 listening bob 5201
check "TCP through the relay" in_ns alice iperf3 -c 10.77.0.2 -t 2 -f m
grep -E 'receiver' "$STATE/last"
complete
