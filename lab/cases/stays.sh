#!/bin/bash
# What others have built on vein0 outlives the node: a container with a macvlan on a VLAN of it, as Docker makes one, and a bridge that vein0 is a port of.
# While no node runs, the interface leads nowhere, and nothing goes into it. It is gone once the machine has left the network, and after an uninstall.
LAB=${LAB:-stays}; . "$(dirname "$0")/../lib.sh"; trap finish EXIT
backbone
nat gw1 11; behind alice gw1 2; behind bob gw1 3; behind carol gw1 4
member alice 1; member bob 2
for m in alice bob; do vein_in ctl net bridge "$NET" "$(address_of $m)" on >/dev/null; done
for m in alice bob; do in_ns $m ip link add link vein0 name vein0.5 type vlan id 5; in_ns $m ip link set vein0.5 up; done
in_ns alice ip addr add 10.55.0.1/24 dev vein0.5
space box
in_ns bob ip link add link vein0.5 name mv type macvlan mode bridge
in_ns bob ip link set mv netns "$(ns box)" name eth0
in_ns box ip addr add 10.55.0.9/24 dev eth0; in_ns box ip link set eth0 up

has() { in_ns "$1" ip link show "$2"; } # NAME INTERFACE
into() { in_ns "$1" ip route get "$2" | grep "dev vein0"; } # NAME ADDRESS
addresses() { in_ns "$1" ip -o addr show dev vein0 scope global | grep .; }
index() { in_ns "$1" cat /sys/class/net/vein0/ifindex; }
# The node first: after a crash the addresses of the last run are there until it has started.
up_again() { node "$1" --heart "$HEART"; wait_for 5 vein_in "$1" status && wait_for 10 has_addresses "$1" "$2"; } # NAME LAST

echo "--- A container on a VLAN"
check "the container reaches alice" wait_for 10 pings box 10.55.0.1
FIRST=$(index bob)
stop bob
check "it has its card while bob's node is off" has box eth0
refute "bob's interface has no address then" addresses bob
refute "and packets to members do not go into it" into bob 10.77.0.1
check "bob's node starts again" up_again bob 2
check "with the same interface" [ "$FIRST" = "$(index bob)" ]
check "the container reaches alice again" wait_for 5 pings box 10.55.0.1
crash bob
check "it has its card after a crash" has box eth0
# The kernel looks at the carrier of its interfaces once a second.
check "then packets to members do not go into the interface either" wait_for 3 fails into bob 10.77.0.1
check "bob's node starts again after that, with its IPv4 address" up_again bob 2
check "and the container reaches alice" wait_for 5 pings box 10.55.0.1
check "bob does too" wait_for 5 pings bob 10.77.0.1

echo "--- A bridge"
in_ns alice ip link add br0 type bridge; in_ns alice ip link set br0 up; in_ns alice ip link set vein0 master br0
port() { in_ns alice ip -o link show dev vein0 | grep "master br0"; }
stop alice; up_again alice 1
check "vein0 is still its port after a restart" port
crash alice; up_again alice 1
check "and after a crash" port

echo "--- What goes away"
check "bob leaves" vein_in bob leave "$NET"
refute "his interface is gone" has bob vein0
refute "and the container's card" has box eth0
check "nothing is made again by the next start" eval 'stop bob; node bob --heart "$HEART"; wait_for 5 vein_in bob status && sleep 1 && ! has bob vein0'
stop alice; rm "$STATE/alice/networks/$NET.json"; node alice --heart "$HEART"; wait_for 5 vein_in alice status
refute "nor does one stay of a network that the machine is not on any more" has alice vein0
in_ns carol ip tuntap add dev vein0 mode tap
member carol 3
check "one that somebody has made before Vein is used" has_addresses carol 3
crash carol
check "also after a crash, with its IPv4 address" up_again carol 3
check "carol leaves" vein_in carol leave "$NET"
check "and it is still there" has carol vein0
refute "without the addresses" addresses carol
stop carol; in_ns carol ip link del vein0; node carol --heart "$HEART"; wait_for 5 vein_in carol status
vein_in carol join "$NET" >/dev/null
check "carol joins again" wait_for 10 has_addresses carol 3
vein_in carol take-back >/dev/null
check "an uninstall takes nothing from a node that runs" has_addresses carol 3
stop carol
check "her interface stays when she stops" has carol vein0
# Every uninstaller runs this.
check "an uninstall" vein_in carol take-back
refute "removes it" has carol vein0
complete
