---
title: LAN routing
description: Use a gateway to reach machines on a remote LAN by IP address without installing Vein on each machine.
---

One member can lead the others to the LAN that it is in. Then your laptop reaches the printer or the camera there by its IP address, though
neither has Vein. That is a **route**.

A route works on every system, but nothing finds each other through it. For that, use a [bridge](/docs/reach/bridge/):

| | route | bridge |
|---|---|---|
| Reach a machine by its IP address | yes | yes |
| Printers, media servers and games show up by themselves | no | yes |
| Machines on the LAN can open connections to yours | only if their router has a route back | yes |
| Runs on | Linux, macOS, Windows | Linux, with a network cable |

![A laptop and a gateway are on your network, 10.77.0.0/24. The gateway and a printer are on the LAN, 192.168.7.0/24.](../../../../assets/docs/route.svg "A route: the gateway is on both, and leads from one to the other. The printer keeps the address that it has.")
![A laptop, a bridge and a printer are all on one network, 192.168.77.0/24. The printer tells the laptop that it is there.](../../../../assets/docs/bridge.svg "A bridge: the LAN becomes a part of the network, so they share one range, and the printer can say that it is there.")

## Before you start

- A member in that LAN that is always on. This page calls it the **gateway**.
- The range of the LAN, such as `192.168.7.0/24`. It has to be another one than that of your network.
- Administrator rights on the gateway, and on the machine that controls the network.

## 1. Add the route

On the controller. `10.77.0.5` is the address of the gateway on your network:

```sh
vein net route home add 192.168.7.0/24 via 10.77.0.5
```

You can also do this in the settings of the network on the page, under *Routes*. All members get the route within seconds.

## 2. Let the gateway forward packets

A system does not pass on packets for others until you tell it to. IPv4 and IPv6 have a setting each.

**Linux.** To keep it after a restart, put `net.ipv4.ip_forward=1`, and the same for IPv6, into `/etc/sysctl.d/99-forward.conf`:

```sh
sudo sysctl -w net.ipv4.ip_forward=1
sudo sysctl -w net.ipv6.conf.all.forwarding=1
```

**macOS.** To keep it after a restart, put `net.inet.ip.forwarding=1`, and the same for IPv6, into `/etc/sysctl.conf`:

```sh
sudo sysctl -w net.inet.ip.forwarding=1
sudo sysctl -w net.inet6.ip6.forwarding=1
```

**Windows,** in PowerShell as administrator. It keeps this after a restart:

```powershell
Set-NetIPInterface -AddressFamily IPv4 -Forwarding Enabled
Set-NetIPInterface -AddressFamily IPv6 -Forwarding Enabled
```

:::caution[Warning]
A Linux machine that forwards IPv6 stops listening to its own router. If it gets its IPv6 address from there, also set
`net.ipv6.conf.eth0.accept_ra=2`, with the name of the interface that leads to the router.
:::

<a id="3-give-the-answers-a-way-back"></a>

## 3. Configure source NAT or a return route

The printer gets a packet from `10.77.0.2`, and does not know where that is. Do one of these two:

![The laptop sends a packet from 10.77.0.2. After the gateway it says that it comes from 192.168.7.5, the gateway. The answer goes back the same way.](../../../../assets/docs/back-1.svg "The gateway puts its own address on the packets. The printer answers it, and it passes the answer on.")
![The answer of the printer goes to the router of the LAN, from there to the gateway, and then to the laptop.](../../../../assets/docs/back-2.svg "Or the router of the LAN knows that your network is behind the gateway, and sends the answers there.")

- **On the gateway,** have it put its own address on the packets. On Linux, with `eth0` as the interface that leads to the LAN:

  ```sh
  sudo iptables -t nat -A POSTROUTING -s 10.77.0.0/24 -o eth0 -j MASQUERADE
  ```

- **On the router of the LAN,** add a route to `10.77.0.0/24` through the address that the gateway has in the LAN. Then machines there
  can also open connections to yours.

<a id="4-let-it-through-the-firewall"></a>

## 4. Allow forwarding through the firewall

The firewall of the gateway has to let these packets pass. On Linux, ufw and Docker may both stop them.

## See whether it works

From another member, somewhere else:

```sh
ping 192.168.7.1
```

If nothing answers, look at these in turn:

1. `sudo vein networks` on your own machine lists the routes that it does not use, and why.
2. `sudo vein status` on the gateway says so if its system does not forward. Whoever runs the network sees that beside the route on their
   page, too.
3. Vein cannot see steps 3 and 4. If the first two are right, it is one of those.

## Related

- [Default gateway](/docs/reach/exit/) covers internet traffic.
- [LAN bridging](/docs/reach/bridge/) enables Ethernet discovery.
- [Rules and groups](/docs/network/rules/): who may use the route.
