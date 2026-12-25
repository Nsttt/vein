# Bring a home LAN into a network

One machine at home can put its whole LAN on a Vein network, as if a cable led there. Then a laptop somewhere else finds the printer, the
media server and the games at home by itself, and they find the laptop. None of them needs Vein. That is a **bridge**.

If you only want to reach machines at home by their address, a route is simpler, and works on every system:
[Reach a whole LAN](../README.md#more-you-can-do). Nothing finds each other through a route.

## What it takes

- **A Linux machine at home that is always on, with a network cable.** Wi-Fi does not let a machine bridge. This guide is tested on Linux.
  Windows and macOS can bridge too, but nobody has tried that with Vein.
- **Trust.** Everybody on the network then reaches every device at home, and every device at home reaches them. A device at home can also
  say that it has any address that no member has. Use a network of its own for this, and let in only who may come into your home.
- **One home for each network.** Two homes with a router each would give out addresses to each other's machines.

## Addresses

Devices announce the address that they have at home, and many answer only to their own range. So **give the network the range of the
home LAN**, and each member an address from it that the router does not give out.

1. Look up the range at home, and which part of it the router gives out by DHCP. This guide takes 192.168.77.0/24, a router at
   192.168.77.1, and a router that gives out .20 to .199.
2. If your LAN has a range that many others have, such as 192.168.0.0/24 or 192.168.1.0/24, change it in the router first. A laptop in a
   place with the same range gets no IPv4 address on the network there, since it could not tell the two apart.
3. Make the network with that range, on the controller:

   ```sh
   vein net new home 192.168.77.0/24
   ```

4. **Say which address each member gets, before or when you let it in.** Otherwise Vein takes the lowest that is free in its own list, and it
   does not know who is at home. That would be 192.168.77.1, the address of the router. Then the laptop does not reach the router, and
   devices at home may take the laptop for it and lose the internet.

   ```sh
   vein net allow home LAPTOP 192.168.77.201
   vein net allow home BRIDGE 192.168.77.2      # the address that this machine has at home
   vein net bridge home BRIDGE on
   ```

   On the page of the container, *Allow* picks one in the same way. So use the command for this network.

`vein networks` on the machine that bridges says that the IPv4 range of the network is not used. That is right: the machine has its address
at home already.

## The bridge

On the machine at home, with its card called `eth0`, its address 192.168.77.2 and Vein's interface `vein0`. `vein networks` says how that
one is called. Do this at the machine itself, or have a way to restart it: if you make a mistake, it is off the network.

To try it until the next restart, as root:

```sh
ip link add br0 type bridge
ip link set eth0 master br0
ip link set vein0 master br0
ip addr del 192.168.77.2/24 dev eth0
ip addr add 192.168.77.2/24 dev br0
ip link set br0 up
ip route add default via 192.168.77.1
```

The address moves from the card to the bridge. If something else on the machine looks after the card, such as NetworkManager, it may put it
back.

To keep it, on a system where systemd-networkd looks after the network, make these files in `/etc/systemd/network/`, take out the file that
gave `eth0` its address, and restart:

```ini
# 10-br0.netdev
[NetDev]
Name=br0
Kind=bridge
```

```ini
# 11-ports.network
[Match]
Name=eth0 vein0

[Network]
Bridge=br0
```

```ini
# 12-br0.network
[Match]
Name=br0

[Network]
Address=192.168.77.2/24
Gateway=192.168.77.1
DNS=192.168.77.1
```

`vein0` goes away when Vein stops. This puts it back into the bridge when it comes again.

**If Docker runs on that machine,** its firewall also looks at what goes through a bridge, and drops it. Let it pass:
`iptables -I DOCKER-USER -i br0 -o br0 -j ACCEPT`.

## The size of packets

Web pages, files and print jobs go over TCP, which finds the right size by itself, so there is nothing to set on the devices.
<!-- #16 changes the next sentence. -->
A Vein network carries packets of up to 1320 bytes and a LAN 1500, so what a device at home sends by UDP in one piece of more than 1292 bytes
may not arrive.
Announcements are nearly always shorter. The machine that bridges sends packets of at most 1320 bytes too, which costs it little.

## See whether it works

From the laptop, somewhere else:

- `ping 192.168.77.1` reaches the router at home.
- A Mac lists printers under *Printers & Scanners*. On Linux, `avahi-browse -art` lists all that announces itself.
- For games, see [Games and other programs](../README.md#more-you-can-do) in the README: some take one more setting on the laptop.

If nothing at home answers:

1. `vein net members home` on the controller has to say that the machine at home may bridge.
2. `bridge link` on that machine has to list `eth0` and `vein0`.
3. `vein net broadcast home on`: a network without broadcasts finds nothing but by mDNS and SSDP.
