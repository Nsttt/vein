#!/bin/bash
# Machines that sleep are woken from another network: through a member on their LAN, and through a member who bridges.
LAB=${LAB:-wake}; . "$(dirname "$0")/../lib.sh"; trap finish EXIT
here=$(cd "$(dirname "$0")" && pwd)
backbone
nat gw1 11; nat gw2 12; nat gw3 13; nat gw4 14
behind alice gw1 2; behind bob gw2 2; behind carol gw3 2; behind dave gw4 2
# A machine that is off has no address and answers nothing. Only its network card listens. One is on bob's LAN, one on his second LAN, and
# one on a LAN behind dave.
asleep() { space "$1"; wire "$1" eth0 "$2" "$3"; background "off-$1" "$1" python3 -I "$here/magic.py" sleep eth0; }
asleep pc gw2 h50; in_ns gw2 ip link set h50 master lan
asleep shed bob eth1; in_ns bob ip addr add 172.31.5.1/24 dev eth1
asleep nas dave eth1
mac() { in_ns "$1" cat /sys/class/net/eth0/address; }
PC=$(mac pc) SHED=$(mac shed) NAS=$(mac nas)
admit alice 1; admit bob 2; admit carol 3; admit dave 4
for m in "alice 1" "bob 2" "carol 3" "dave 4"; do wait_for 15 has_addresses $m; done
# Whether a packet for bob's LAN comes by on the network, at carol's.
background off-tap carol python3 -I "$here/magic.py" sleep vein0 "$PC"
for m in pc shed nas tap; do wait_for 5 grep -q asleep "$STATE/off-$m"; done
woken() { sleep 0.3; [ "$(grep -c woken "$STATE/off-$1")" = "$2" ]; } # NAME TIMES
says() { local want=$1 code; shift; "$@" >"$STATE/said" 2>&1; code=$?; cat "$STATE/said"; grep -qF -- "$want" "$STATE/said" && [ $code = "$CODE" ]; }

CODE=1
check "bob has not allowed it, and alice hears how he can" says "vein set $NET allowWake=1" vein_in alice wake "$PC" via bob
check "nothing was woken" eval "woken pc 0 && woken shed 0"
check "bob allows it" vein_in bob set "$NET" allowWake=1
CODE=0
check "alice wakes the machine on bob's LAN" says "bob sent the packet on 2 LANs" vein_in alice wake "$PC" via bob
check "it heard the packet, and the other one did not take it for its own" eval "woken pc 1 && woken shed 0"
check "she gives the other one a name" vein_in alice wake save shed "${SHED//:/-}"
check "and wakes it by that, with bob's address on the network" says "bob sent" vein_in alice wake shed via 10.77.0.2
check "on bob's second LAN" woken shed 1
crash bob; node bob --heart "$HEART"; crash alice; node alice --heart "$HEART"
wait_for 10 vein_in alice status; wait_for 10 vein_in bob status; wait_for 15 has_addresses alice 1; wait_for 15 has_addresses bob 2
check "after both were restarted the name is there" says "$SHED" vein_in alice wake list
known() { vein_in alice peers | grep -q "$(address_of bob)"; }; wait_for 10 known
check "and so is what bob allows" says "bob sent" vein_in alice wake shed via bob
check "it is woken again" woken shed 2
check "she saves who wakes it, too" says "and bob wakes it" vein_in alice wake save shed "$SHED" via bob
check "then its name is enough" says "bob sent" vein_in alice wake shed
check "and it is woken" woken shed 3
check "the network itself carried no packet" woken tap 0
in_ns alice python3 -I "$here/magic.py" wake "$PC" 10.77.0.255
check "one that a tool sends into it is seen there, and does not reach bob's LAN" eval "woken tap 1 && woken pc 1"
often() { for _ in 1 2 3 4 5 6; do vein_in carol wake "$PC" via bob >"$STATE/said" 2>&1 || break; done; cat "$STATE/said"; grep -q "try again in ten seconds" "$STATE/said"; }
check "carol may wake five at once, and is then told to wait" often
check "the machine heard those five" woken pc 6

CODE=1
check "without a bridge nobody passes it on, and she is told what to do" says "via MEMBER" vein_in alice wake "$NAS"
check "nor does a member who allows nothing" says "allowWake=1" vein_in alice wake "$NAS" via dave
vein_in ctl net bridge "$NET" "$(address_of dave)" on >/dev/null
OWN=$(in_ns dave cat /sys/class/net/vein0/address)
in_ns dave ip link add br0 address "$OWN" type bridge
in_ns dave ip link set eth1 master br0; in_ns dave ip link set vein0 master br0; in_ns dave ip link set br0 up
bridges() { [ "$(network_says alice netconfRevision)" = "$(vein_in ctl net list --json | jq '.[0].revision')" ]; }; wait_for 10 bridges
CODE=0
check "dave bridges, and she wakes the machine behind him, which takes no leave" says "the LAN behind dave" vein_in alice wake "$NAS"
check "it heard the packet, and bob's LAN did not" eval "woken nas 1 && woken pc 6"
in_ns alice python3 -I "$here/magic.py" wake "$NAS" 10.77.0.255
check "an ordinary Wake-on-LAN tool that sends to the subnet wakes it too" woken nas 2
vein_in ctl net broadcast "$NET" off >/dev/null; wait_for 10 bridges
CODE=1
check "a network without broadcasts passes nothing, and says so" says "carries no broadcasts" vein_in alice wake "$NAS"
check "the machine sleeps on" woken nas 2
CODE=0
check "the way through bob's LAN needs none" says "bob sent" vein_in alice wake "$PC" via bob
check "and works" woken pc 7
CODE=1
crash bob
T=$(seconds)
check "a member that is off is said not to answer" says "does not answer" vein_in alice wake "$PC" via bob
check "within 16 s" [ "$(since "$T" | cut -d. -f1)" -lt 16 ]
complete
