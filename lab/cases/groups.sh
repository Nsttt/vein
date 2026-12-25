#!/bin/bash
# Multicast goes to those who listen. Alice sends to groups that one of the others has joined: a stream, mDNS, one of IPv6 and one
# that is not IP. The others get nothing of it. Dave may bridge, so he gets everything.
LAB=${LAB:-group}; here=$(cd "$(dirname "$0")" && pwd); . "$here/../lib.sh"; trap finish EXIT
backbone
public alice 11; public bob 12; public carol 13; public dave 14
member alice 1; member bob 2; member carol 3; member dave 4
vein_in ctl net bridge "$NET" "$(address_of dave)" on >/dev/null
tool() { local n=$1; shift; in_ns "$n" python3 "$here/groups.py" "$@"; }
# A program in MACHINE that listens to a group, once it does.
joins() { background "join.$1.$LINKS.$RANDOM" "$1" python3 -u "$here/groups.py" "$2" vein0 "$3"; sleep 0.3; }
for m in bob carol dave; do background "watch.$m" $m python3 -u "$here/groups.py" watch vein0 "$STATE/$m.got"; done
got() { grep -c " $2\$" "$STATE/$1.got"; } # MACHINE TEXT
send() { tool alice send vein0 "$1" "$2" "${3:-100}" 0.01; sleep 0.5; } # MAC TEXT [COUNT]
heard() { # TEXT BOB CAROL DAVE
  echo "$1: bob $(got bob "$1"), carol $(got carol "$1"), dave $(got dave "$1")"
  [ "$(got bob "$1")" = "$2" ] && [ "$(got carol "$1")" = "$3" ] && [ "$(got dave "$1")" = "$4" ]
}
STREAM=01:00:5e:01:02:03 MDNS=01:00:5e:00:00:fb SIX=33:33:00:00:12:34 LLDP=01:80:c2:00:00:0e
joins bob join4 239.1.2.3; joins bob joinmac $LLDP; joins carol join4 224.0.0.251; joins carol join6 ff15::1234

send ff:ff:ff:ff:ff:ff broadcast 20
check "a broadcast reaches all three" heard broadcast 20 20 20
# Those frames have opened the sessions in which each says what it wants.
sleep 1.5
SENT=$(in_ns alice cat /sys/class/net/eth0/statistics/tx_packets)
send $STREAM stream
SENT=$(($(in_ns alice cat /sys/class/net/eth0/statistics/tx_packets) - SENT))
check "a stream reaches bob, who joined it, and not carol" heard stream 100 0 100
check "100 frames left alice in $SENT packets, and not in 400" [ "$SENT" -lt 250 ]
send $MDNS mdns
check "mDNS reaches carol, who listens, and not bob" heard mdns 0 100 100
send $SIX six
check "so does a group of IPv6" heard six 0 100 100
send $LLDP lldp
check "a group that is not IP reaches bob, who joined it, and not carol" heard lldp 100 0 100

background late alice python3 "$here/groups.py" send vein0 $STREAM late 400 0.01
sleep 0.5
START=$(seconds)
joins carol join4 239.1.2.3
check "carol joins the stream while it runs" wait_for 3 grep -q ' late$' "$STATE/carol.got"
WAIT=$(awk -v s="$START" '/ late$/ { printf "%.2f", $1 - s; exit }' "$STATE/carol.got")
check "and has it $WAIT s later" awk -v w="$WAIT" 'BEGIN { exit !(w != "" && w < 1) }'

# A program that joins a group and asks in it at once, as many do that look for others. The answer goes to the group as well, and is there
# before the word that the program has joined.
background answers bob python3 -u "$here/groups.py" answer vein0 18
wait_for 5 grep -q ready "$STATE/answers"; sleep 1.5
ANSWERED=$(tool alice ask vein0 18)
check "whoever joins a group and asks there at once is answered: $ANSWERED" [ "$ANSWERED" = "18 of 18" ]

# Whoever looks at an interface sees what passes on the network, as on a LAN.
in_ns bob ip link set vein0 promisc on
sleep 1.5
send $SIX watched
check "with somebody watching his interface, bob gets everything" heard watched 100 100 100
complete
