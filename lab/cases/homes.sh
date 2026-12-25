#!/bin/bash
# Homes whose routers give out the same range: members with the same address, and a stranger at the address of a peer.
LAB=${LAB:-homes}; . "$(dirname "$0")/../lib.sh"; trap finish EXIT
at() { vein_in "$1" peers | grep "$(address_of "$2")" | grep -q "direct $3:"; }
backbone
nat gw1 11 cone 1; nat gw2 12 cone 1
behind alice gw1 2; behind bob gw2 2; behind carol gw2 3
# A node that is on no network, where alice's own LAN has carol's address.
behind stranger gw1 3
node stranger --heart "$HEART"
wait_for 5 vein_in stranger status
member alice 1; member bob 2; member carol 3
check "alice and bob, both 192.168.1.2, are direct" wait_for 15 pings_to alice 10.77.0.2 direct bob
check "through bob's router" at alice bob 198.51.100.12
check "and alice's" at bob alice 198.51.100.11
check "no ping is lost" lossless in_ns alice ping -c20 -i0.1 -W1 10.77.0.2
check "the stranger is there" in_ns alice ping -c1 -W1 192.168.1.3
check "alice and carol are direct in spite of it" wait_for 15 pings_to alice 10.77.0.3 direct carol
check "through carol's router" at alice carol 198.51.100.12
check "and alice's" at carol alice 198.51.100.11
check "no ping is lost there either" lossless in_ns alice ping -c20 -i0.1 -W1 10.77.0.3
check "bob and carol find each other on their LAN" wait_for 15 pings_to bob 10.77.0.3 direct carol
check "at her address there" at bob carol 192.168.1.3
complete
