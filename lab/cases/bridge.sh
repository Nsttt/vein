#!/bin/bash
# Bob bridges an office LAN into the network. Machines there know nothing about vein, and get their
# addresses from a DHCP server at alice's, on the other side of the internet.
LAB=${LAB:-bridg}; . "$(dirname "$0")/../lib.sh"; trap finish EXIT
backbone
nat gw1 11; nat gw2 12; nat gw3 13
behind alice gw1 2; behind bob gw2 2; behind carol gw3 2
member alice 1; member bob 2; member carol 3

# The office: a switch, two machines, and bob's second port.
space office
in_ns office ip link add sw type bridge
in_ns office ip link set sw up
for m in pc printer bob; do
  [ $m = bob ] && port=eth1 || { space $m; port=eth0; }
  wire $m $port office "to-$m"
  in_ns office ip link set "to-$m" master sw
done
# The bridge takes over vein0's address and MAC, as it would on any machine with a bridged port.
MAC=$(in_ns bob cat /sys/class/net/vein0/address)
V6=$(in_ns bob ip -6 -o addr show dev vein0 scope global | awk '{print $4}')
in_ns bob ip link add br0 address "$MAC" type bridge
in_ns bob ip link set eth1 master br0
in_ns bob ip link set vein0 master br0
in_ns bob ip addr flush dev vein0
in_ns bob ip addr add 10.77.0.2/24 dev br0
in_ns bob ip addr add "$V6" dev br0 nodad
in_ns bob ip link set br0 up

# Without --no-ping it looks for 3 s whether somebody has an address before it offers it, and lets everybody else wait meanwhile. With two that ask,
# and ask again at random moments, that took 6 s at best, and now and then too long.
background dnsmasq alice dnsmasq --keep-in-foreground --conf-file=/dev/null --pid-file= --user=root --log-facility=- --log-dhcp \
  --port=0 --no-ping --interface=vein0 --bind-interfaces --dhcp-range=10.77.0.100,10.77.0.150,255.255.255.0,1h \
  --dhcp-option=26,1320 --dhcp-leasefile="$STATE/leases"

# dhclient, with a script that only sets the address: the usual one would rewrite this machine's resolv.conf.
echo 'request subnet-mask, interface-mtu; timeout 20; initial-interval 1;' >"$STATE/dhclient.conf"
cat >"$STATE/dhclient.sh" <<'S'
#!/bin/bash
case $reason in
  PREINIT) ip link set "$interface" up ;;
  BOUND) ip link set "$interface" mtu "$new_interface_mtu"; ip addr add "$new_ip_address/$new_subnet_mask" dev "$interface" ;;
esac
S
chmod +x "$STATE/dhclient.sh"
lease() { # NAME SECONDS
  in_ns "$1" timeout "$2" dhclient -4 -1 -d -cf "$STATE/dhclient.conf" -sf "$STATE/dhclient.sh" -lf "$STATE/$1.lease" -pf "$STATE/$1.pid" eth0 >"$STATE/$1.dhcp" 2>&1 &
  PIDS+=($!)
}
ip_of() { in_ns "$1" ip -4 -o addr show dev eth0 | awk '{print $4}' | cut -d/ -f1; }
has_ip() { [ -n "$(ip_of "$1")" ]; }

D=$(network_says bob dropped)
lease pc 4
sleep 4
refute "before bob may bridge, the office gets no lease" has_ip pc
check "bob's node refused its frames" [ "$(network_says bob dropped)" -gt "$D" ]
check "the controller lets bob bridge" vein_in ctl net bridge "$NET" "$(address_of bob)" on
lease pc 55; lease printer 55
leased() { wait_for 15 has_ip "$1" || { tail -12 "$STATE/$1.dhcp"; return 1; }; }
START=$(seconds)
check "the pc gets a lease" leased pc
echo "      $(ip_of pc), $(since "$START") s after asking"
check "so does the printer" leased printer
check "the server gave them out" [ "$(cut -d' ' -f3 "$STATE/leases" | sort | xargs)" = "$(printf '%s\n' "$(ip_of pc)" "$(ip_of printer)" | sort | xargs)" ]
pings() { in_ns "$1" ping -c3 -i0.2 -W2 "$2"; }
check "the pc pings alice" pings pc 10.77.0.1
check "alice pings the pc" pings alice "$(ip_of pc)"
check "carol, an ordinary member, pings the printer" pings carol "$(ip_of printer)"
check "the pc pings bob, who bridges" pings pc 10.77.0.2
check "alice pings bob on his bridge" pings alice 10.77.0.2
check "the pc pings the printer" pings pc "$(ip_of printer)"
check "full-size frames from the office" in_ns pc ping -c3 -i0.2 -W2 -M do -s 1292 10.77.0.1
check "alice sees the pc's own MAC" bash -c "ip netns exec $(ns alice) ip neigh show $(ip_of pc) | grep -i $(in_ns pc cat /sys/class/net/eth0/address)"
background iperf alice iperf3 -s
wait_for 5 listening alice 5201
check "TCP from the pc to alice" in_ns pc iperf3 -c 10.77.0.1 -t 2 -f m
grep receiver "$STATE/last"
check "the controller takes bridging away" vein_in ctl net bridge "$NET" "$(address_of bob)" off
sleep 0.5
refute "the office is cut off" pings pc 10.77.0.1
check "bob is not" pings bob 10.77.0.1
complete
