---
title: Default gateway
description: Route IPv4 and IPv6 internet traffic through a member and check which traffic still uses the local network.
---

A machine can use the internet through another member, as if it were there. That helps on the Wi-Fi of a hotel, or when something answers only
at home.

Only machines that allow it do this. Adding the route changes nothing for the others.

## Before you start

- A member with a good line that is always on. This page calls it the **gateway**.
- On the gateway, do steps 2 to 4 of [LAN routing](/docs/reach/routes/#2-let-the-gateway-forward-packets). It has to forward packets, put its own
  address on them, and let them through its firewall.

## 1. Add the routes

On the controller, with the addresses that the gateway has on your network:

```sh
vein net route home add 0.0.0.0/0 via IP       # IPv4
vein net route home add ::/0 via IP6           # IPv6
```

![IPv4 and IPv6 both go from the laptop to the gateway, and from there to the internet.](../../../../assets/docs/exit-1.svg "With both routes, all traffic goes through the gateway.")
![IPv4 goes through the gateway, and IPv6 goes from the laptop straight to the internet.](../../../../assets/docs/exit-2.svg "With the first one alone, IPv6 goes past it.")

:::caution[Warning]
Add both. With the first one alone, a machine that has IPv6 goes on using that directly, past the gateway.
:::

For IPv6 the gateway has to translate addresses too. A route on its router is not enough, since the IPv6 addresses of a network are private.
On Linux:

```sh
sudo ip6tables -t nat -A POSTROUTING -s NETWORK_IPV6_RANGE -o eth0 -j MASQUERADE
```

`NETWORK_IPV6_RANGE` is the /48 that the IPv6 addresses of all members begin with.

<a id="2-turn-it-on-where-you-want-it"></a>

## 2. Enable default routes on each client

On each machine that is to use the gateway, turn on *Send all internet traffic through the network* in the menu of the app, or run:

```sh
sudo vein set NETWORK allowDefault=1
```

NETWORK is the ID of the network, which `sudo vein networks` shows. `allowDefault=0` turns it off again.

Vein leaves the old route in place, and still reaches hearts and direct peers through that.

## See whether it works

Open a page that shows your IP address. It has to show that of the gateway, for IPv4 and for IPv6.

<a id="what-does-not-go-through-the-gateway"></a>

## Routing exceptions

- **Your own LAN,** so you still reach your printer there.
- **Questions for names, if your router answers them.** That is so in most homes. The router then still sees which names you look up, and asks
  for them over your own line.
- **Perhaps those to a name server on the internet.** The route leads through the gateway, but some systems ask over the network card that the
  name server was set for. A DNS leak test shows where your questions come out.

Whoever runs the gateway sees where your traffic goes, as an internet provider does.
