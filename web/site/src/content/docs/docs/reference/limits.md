---
title: Limits
description: Check capacity limits, platform support and restrictions on routing and connectivity.
---

For connection problems, see [Troubleshooting](/docs/start/troubleshooting/).

<a id="numbers"></a>

## Capacity limits

| Resource | Maximum |
|---|---|
| Members of a network where all see all | 1024 |
| Members of a network that [hides its members](/docs/network/rules/#hide-machines-from-each-other) | 16,384, as long as each sees 1024 others on average |
| Rules of a network | 256 |
| Networks that one machine is on | 128 |
| Controllers of a network | 1 |
| Hearts on one list | 4, with 8 addresses each |
| Clients of a heart | 4096, or up to 65,536 with `maxClients` |

<a id="not-there-yet"></a>

## Unsupported platforms and features

- iPhones, FreeBSD, Intel Macs, and Windows on ARM.
- NAS systems other than [TrueNAS](/docs/machine/truenas/), and an app in its catalog.
- More than one path at once for the same connection.
- Capabilities in rules, and single sign-on.
- Signed installers.

## Networks and their controller

**While the controller is off,** the network goes on, but you can add or remove nobody. If it is lost for good, you need what you
[prepared for that](/docs/network/lost-controller/). Whoever steals its key controls its networks until another member takes over.

**A change reaches everybody who is on at once.** Others ask every 60 seconds. A member that cannot reach the controller hears of changes from other members. In
a network that hides its members, new members are the exception: only the controller can tell of those.

**A member that reaches nobody** keeps the list that it has, for as long as that takes, or until the
[limit of the network](/docs/network/lost-controller/#configure-the-offline-limit).

**A Vein that is too old** for a setting of a network turns that network off and says so, or leaves alone the one member that it cannot understand. It does not go
on with half of the rules.

**Whoever runs a network picks the addresses** on your interface there. A bad one can pick a range that you use for something else, so join only networks whose
operator you trust.

**Strangers can ask to join** any network whose ID they know. The controller keeps 1024 requests, beside as many members as there can be. After that a new one
replaces the oldest.

**An open network lets strangers in by itself,** in one change every three seconds. Those from one IPv4 address or IPv6 /56 hold at most a quarter of the places, so
somebody with more than four can still fill it. The page and `vein net members` say how many it turned away. `vein net rush` and `vein net strangers`
[help against that](/docs/network/members/#open-networks).

## Connections

- **A heart sees who talks to whom,** when, and how much. It does not see what. See [Heart metadata](/docs/hearts/what-a-heart-learns/) for details.
- **Two routers that pick a new port for every connection** cannot be opened, unless one of them maps ports when asked. That traffic stays on the heart.
- **Without UDP** all traffic goes through a heart, over TCP. TCP inside TCP is slow when packets get lost.
- **A second network card** helps only if the system has a default route over it too. On Linux, `rp_filter` must be 0 or 2 for it. With 1 the system drops the answers
  that come in there.
- **With another VPN that takes all traffic,** Vein goes through that, and uses no other network card.
- **One thread moves all the packets** of a node.
- **The ML-KEM in Vein is our own code,** and nobody outside has reviewed it. It passes the test vectors of NIST and agrees with OpenSSL. If it is wrong, a session is as
  safe as one of WireGuard without it.

## In a LAN

- **A LAN with the same range as a network:** the machine gets no IPv4 address on that network, only the IPv6 one. If it moves to such a LAN, or away from one, it
  notices within about 35 seconds.
- **A LAN with IPv6 alone:** nodes find each other only if they have an address there besides the one that starts with `fe80`. Most routers give them one.
- **Games and programs that call out to everybody** may need [a setting](/docs/reach/games/), and some do not work on a Mac.
- **Behind a bridge,** a machine that announces itself in one UDP packet of more than 1292 bytes may not be found.
- **`vein wake`** works in LANs with IPv4. The call also goes to other virtual networks of the member who passes it on.

## On Android

There is one VPN at a time, broadcasts and multicasts of other apps do not reach a network, and nobody may get through to a phone that sleeps.
See [Android limitations](/docs/machine/android/#platform-limitations) for details.

<a id="the-page"></a>

## Console limitations

- It manages the networks of one controller, and cannot make another machine join or leave.
- Its own HTTPS is meant for a LAN. On the open internet, [put a web server in front](/docs/network/console/#https-reverse-proxy).
