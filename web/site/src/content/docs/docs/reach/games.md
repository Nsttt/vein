---
title: LAN game discovery
description: Troubleshoot games that use broadcasts or multicast to find other players on a LAN.
---

Members of a network find each other as they would on one LAN. So a game that lists the others in the LAN can list those on your network, too.
The same goes for machines behind a [bridge](/docs/reach/bridge/).

Printers and media servers announce themselves by mDNS (Bonjour) and SSDP. That works without any setting.

<a id="if-a-game-does-not-list-the-others"></a>

## Troubleshoot game discovery

First look whether it lets you type an address. If so, type the IP address of the other member. You need nothing else.

Otherwise it probably calls out to everybody and names no interface. Windows and Linux send that only to the network that comes first, which is
your LAN. On the machine that looks for the others, put the Vein network first:

```sh
sudo vein set NETWORK preferForGames=1
```

On Windows this is also in the menu of the app, as *Prefer this network for games*. One network at a time can have it.

:::note
While it is on, such programs do not find what is in your own LAN. Turn it off when you are done, with `preferForGames=0`.
:::

## On a Mac

`preferForGames` does not work there. A game that asks at every network finds the others anyway, once you have allowed it the local network
when macOS asks. That fails on a Mac that [forwards packets](/docs/reach/routes/#2-let-the-gateway-forward-packets) for others.

## On a phone

The Android app cannot forward game discovery broadcasts. See [Android limitations](/docs/machine/android/#platform-limitations).
