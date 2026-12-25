#!/bin/bash
# Two offices with ordinary machines, which send packets of 1500 bytes, and a network that carries 1320. Alice and bob bridge
# them together. Long frames cross in two pieces, on a direct path and through the heart. Carol has no office.
LAB=${LAB:-long}; . "$(dirname "$0")/../lib.sh"; trap finish EXIT
backbone
nat gw1 11; nat gw2 12; nat gw3 13
behind alice gw1 2; behind bob gw2 2; behind carol gw3 2
member alice 1; member bob 2; member carol 3
mtu_of() { in_ns "$1" cat "/sys/class/net/$2/mtu"; }
mtu_is() { [ "$(mtu_of "$1" "$2")" = "$3" ]; }
check "the network's own MTU is on every interface" eval 'mtu_is alice vein0 1320 && mtu_is bob vein0 1320 && mtu_is carol vein0 1320'

office() { # MEMBER MACHINE LAST
  space "$2"
  wire "$2" eth0 "$1" eth1
  in_ns "$1" ip link add br0 type bridge
  in_ns "$1" ip link set eth1 master br0
  in_ns "$1" ip link set vein0 master br0
  in_ns "$1" ip link set br0 up
  in_ns "$2" ip addr add "10.77.0.$3/24" dev eth0
  in_ns "$2" ip link add link eth0 name eth0.5 type vlan id 5
  in_ns "$2" ip addr add "10.55.0.$3/24" dev eth0.5
  in_ns "$2" ip link set eth0.5 up
}
office alice pc 101; office bob nas 102
for m in alice bob; do vein_in ctl net bridge "$NET" "$(address_of $m)" on >/dev/null; done
check "those of the two that bridge take the frames of a LAN" wait_for 10 eval 'mtu_is alice vein0 1500 && mtu_is bob vein0 1500'
check "carol's stays" mtu_is carol vein0 1320

pings() { in_ns "$1" ping -c3 -i0.2 -W2 -M do -s "$3" "$2"; } # FROM ADDRESS BYTES
send() { # FROM TO ADDRESS BYTES
  head -c "$4" /dev/urandom >"$STATE/$1.sent"
  background "$1.receiver" "$2" socat -u TCP-LISTEN:7000,reuseaddr "OPEN:$STATE/$1.got,creat,trunc"
  local receiver=$LAST_PID start
  wait_for 3 listening "$2" 7000
  start=$(seconds)
  in_ns "$1" timeout 30 socat -u "OPEN:$STATE/$1.sent" "TCP:$3:7000" && wait "$receiver"
  echo "$1 to $2: $(since "$start") s" >>"$STATE/took"
}
same() { cmp "$STATE/$1.sent" "$STATE/$1.got"; }
offices_talk() { # HOW BYTES
  check "$1: 1500 bytes from the pc to the nas" pings pc 10.77.0.102 1472
  check "$1: and back" pings nas 10.77.0.101 1472
  check "$1: the same with a VLAN tag" pings pc 10.55.0.102 1472
  rm -f "$STATE"/*.got "$STATE/took"
  send pc nas 10.77.0.102 "$2" & local a=$!
  send nas pc 10.77.0.101 "$2" & wait $a $!
  check "$1: $2 bytes from the pc to the nas" same pc
  check "$1: $2 bytes from the nas to the pc at the same time" same nas
  sed 's/^/      /' "$STATE/took"
}
reach() { pings pc 10.77.0.102 56; path_is alice bob "$1"; }
check "alice and bob are direct" wait_for 15 reach direct
offices_talk direct 20000000
# Carol's own interface has 1320, and what is longer reaches her all the same.
check "1500 bytes from the pc to carol" pings pc 10.77.0.3 1472
check "nobody dropped a long frame" eval '! vein_in alice status | grep -q "longer than" && ! vein_in bob status | grep -q "longer than"'

for g in gw1 gw2; do in_ns $g iptables -I FORWARD -p udp ! -d 198.51.100.1 -o eth0 -j DROP; done
check "without a direct path they use the heart" wait_for 20 reach relayed
offices_talk relayed 4000000

# An office with even longer frames. Somebody has to say why they are gone.
in_ns alice ip link set vein0 mtu 1600; in_ns alice ip link set eth1 mtu 1600; in_ns alice ip link set br0 mtu 1600; in_ns pc ip link set eth0 mtu 1600
refute "1600 bytes do not cross" pings pc 10.77.0.102 1572
check "and alice's status says why" bash -c "$(printf '%q ' ip netns exec "$(ns alice)" "$VEIN" --dir "$STATE/alice" status) | grep 'longer than 1500 bytes'"
complete
