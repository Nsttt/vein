---
title: Network permissions
description: Control which addresses, routes and DNS settings a network can apply and what the node reports.
---

When you join a network, whoever runs it picks the addresses on your interface there. Everything beyond that is up to you, and this page has all
of it. It also says what your machine tells others about itself.

A network never gets your own LAN or your router, and your name servers only if you allow it to answer for names.

<a id="what-you-can-allow"></a>

## Permission settings

Open the network in the menu of the app, or use a command. These settings count for this machine only, and for everybody who uses it:

```sh
sudo vein set NETWORK allowDNS=1       # allow it. 0 takes it back
sudo vein get NETWORK allowDNS         # see how it is
```

| setting | in the app | at first | what it does |
|---|---|---|---|
| `allowManaged` | Assign an address and private routes | on | the network sets addresses and routes in private ranges. Without it, this machine has no IPv4 address there |
| `allowDNS` | Use the network's DNS names | off | names in the domain of the network lead to its members, or to what its name server says if it has one |
| `allowDefault` | Send all internet traffic through the network | off | the network may [take all your traffic](/docs/reach/exit/). The member at the other end sees where it goes |
| `allowGlobal` | Use public IP ranges | off | also addresses and routes outside private ranges. Whoever runs the network could draw in traffic for public addresses that they pick |
| `allowWake` | | off | members may have this machine [wake others](/docs/reach/wake/) in its LANs |
| `preferForGames` | Prefer this network for games, on Windows | off | [games](/docs/reach/games/) that call out to everybody do so on this network. One network at a time, and not on a Mac |
| `on` | On | on | whether the network is up here. Off, nothing is sent for it, and nobody on it sees this machine. It keeps its settings |

[The protocol](https://github.com/Nsttt/vein/blob/main/docs/SPEC.md#what-a-controller-can-do-to-a-members-routing) has the details.

:::note[Important]
Join only networks whose operator you trust. A bad one can pick a range that you use for something else.
:::

<a id="what-your-machine-tells-others"></a>

## Shared metadata

**Whoever runs the network** hears these when you ask to join:

- the first part of the machine's host name
- its system, and its version of Vein
- which newer settings of a network it can read

To send another name, set `machineName` in [`vein.conf`](/docs/reference/settings/#veinconf). An empty one sends no name, no system and no version:

```json
{ "machineName": "" }
```

**The other members** hear where your machine can be reached, so that they can find a direct path. That includes its addresses in your LAN, so
they learn the range of that. They also hear which multicast groups it listens to. [Network architecture](/docs/inside/how-it-works/#metadata-visible-to-members)
has the full list.

See [Heart metadata](/docs/hearts/what-a-heart-learns/) for the connection details a heart can observe and retain.

<a id="reports-that-you-can-turn-off"></a>

## Optional reports

| in `vein.conf` | what stops |
|---|---|
| `"reports": false` | if a route of the network leads through this machine, it no longer tells the controller whether its system forwards packets. This turns off the next one too |
| `"reportLinks": false` | if the network asks for it, this machine no longer tells which members it talks to, and how it reaches them |

The second kind is off unless whoever runs the network asks for it. `sudo vein networks` tells you when one does.
