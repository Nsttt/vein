# Bring a home LAN into a network

One machine at home can put its whole LAN on a Vein network, as if a cable led there. Then a laptop somewhere else finds the printer, the
media server and the games at home by itself, and they find the laptop. None of them needs Vein. That is a **bridge**.

If you only want to reach machines at home by their address, a route is simpler, and works on every system:
[Reach a whole LAN](GUIDE.md#reach-a-whole-lan). Nothing finds each other through a route.

## What it takes

- **A Linux machine at home that is always on, with a network cable.** Wi-Fi does not let a machine bridge. This guide is for Linux, where it is
  tested. Windows and macOS have bridges too, which are not tested with Vein yet.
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

On the machine at home, with its network card called `eth0`, its address 192.168.77.2 and Vein's interface `vein0`. `vein networks` says how that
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

The address moves from the network card to the bridge. If something else on the machine looks after the network card, such as NetworkManager, it may put it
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
A LAN has packets of up to 1500 bytes and a Vein network 1320, so a longer one goes over Vein in two pieces and is put together at the
other end. That works for UDP and everything else too. All members need a Vein that can do it, and `vein status` on the machine that
bridges says when frames were too long.

## Wake a machine

A machine at home that sleeps can be woken from the laptop, through the bridge:

```sh
vein wake save desktop 02:11:22:33:44:55     # the MAC address of its network card
vein wake desktop
```

This needs no bridge if another member is awake on that LAN. That one has to allow it once, with `vein set NETWORK allowWake=1`, and
then it is `vein wake desktop via MEMBER`. With `via MEMBER` after `vein wake save desktop MAC` the name alone is enough from then on.

What is saved is in the menu of [the app](APP.md) too, under *Wake a machine*.

The machine itself has to be ready for it:

- **It needs a network cable.** Most machines do not wake over Wi-Fi.
- **In its BIOS or UEFI** turn on what is called *Wake on LAN*, *Power on by PCI-E* or the like, and turn off *ErP* or *Deep sleep*, which
  cuts the power of the network card.
- **Windows:** in the Device Manager, in the properties of the network card, *Power Management*: allow the device to wake the computer, and
  only a magic packet. If it does not wake after *Shut down*, turn off *Fast startup* in the power options.
- **Linux:** `sudo ethtool eth0` has to say `Wake-on: g`. `sudo ethtool -s eth0 wol g` turns it on until the next start.
- **Mac:** *System Settings*, *Energy*: *Wake for network access*. A Mac wakes from sleep, and not when it is shut down.

The MAC address is that of the real network card, and not the one that Vein shows: `ip link` on Linux, `ipconfig /all` on Windows, and *System
Settings*, *Network*, *Details*, *Hardware* on a Mac. Look it up while the machine is on. `vein wake` says when nobody passes the
packet on. Whether the machine woke, only a ping can tell.

## See whether it works

From the laptop, somewhere else:

- `ping 192.168.77.1` reaches the router at home.
- A Mac lists printers under *Printers & Scanners*. On Linux, `avahi-browse -art` lists all that announces itself.
- For games, see [Games and other programs](GUIDE.md#games-and-other-programs-that-look-around): some take one more setting on the laptop.

If nothing at home answers:

1. `vein net members home` on the controller has to say that the machine at home may bridge.
2. `bridge link` on that machine has to list `eth0` and `vein0`.
3. `vein net broadcast home on`: a network without broadcasts finds nothing but by mDNS and SSDP.
