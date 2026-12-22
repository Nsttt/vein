#!/bin/bash
# Two machines behind separate NATs: join, find a direct path, and use it like a LAN.
LAB=${LAB:-basic}; . "$(dirname "$0")/lib.sh"; trap finish EXIT
backbone
nat gw1 11; nat gw2 12
behind alice gw1 2; behind bob gw2 2
member alice 1; member bob 2
check "alice has her address" in_ns alice ip -4 addr show dev plx0 to 10.77.0.1
check "ping across two NATs" in_ns alice ping -c3 -i0.2 -W3 10.77.0.2
check "the path becomes direct" wait_for 10 path_is alice bob direct
check "and direct the other way" wait_for 10 path_is bob alice direct
V6=$(in_ns bob ip -6 -o addr show dev plx0 scope global | awk '{print $4}' | cut -d/ -f1)
check "ping over the derived IPv6 address" in_ns alice ping -6 -c3 -i0.2 -W3 "$V6"
check "full-size frames, no fragmentation" in_ns alice ping -c3 -i0.2 -W3 -M do -s 1292 10.77.0.2
check "arping gets bob's derived MAC" in_ns alice arping -c2 -w3 -I plx0 10.77.0.2
in_ns bob iperf3 -s -1 -D >/dev/null
check "TCP carries a stream" wait_for 5 in_ns alice iperf3 -c 10.77.0.2 -t 2 -f m
grep -E 'receiver' "$STATE/last"
