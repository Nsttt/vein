---
title: DNS and IP addresses
description: Resolve members by name, assign static IPv4 addresses and change the network subnet.
---

The machine `nas` in the network `home` is `nas.home.internal`. You need no name server for that: each node answers its own machine, from the
signed list of members.

## Turn names on

A network may not change how a machine looks up names until you allow it there. In the menu of the app, open the network and turn on *Use the
network's DNS names*. Or run:

```sh
sudo vein set NETWORK allowDNS=1
```

Then try it:

```sh
ping nas.home.internal
```

If the name is not found but the IP address answers, see [A name is not found](/docs/start/troubleshooting/#a-name-is-not-found).

## Name a machine

On the page of the network, or on the controller:

```sh
vein net name home ADDRESS nas
```

Names are made fit for DNS. Capital letters count as small ones, accents go, and everything but letters and digits becomes a `-`. So
`Ana's Büro PC` is `anas-buro-pc`. No two members can have the same name.

## Use another domain

```sh
vein net dns home home.example               # each node still answers for the members
vein net dns home home.example 10.77.0.1     # a name server of your own answers
vein net dns home off                        # no names
```

## Give a member a fixed address

A member keeps its assigned IPv4 address. To change it, substitute the member's 16-character node address for `ADDRESS` on the controller.

```sh
vein net approve home ADDRESS 10.77.0.50
```

Each member also has an IPv6 address that follows from its key. Nobody can change it.

## Move a network to another range

Do this when two networks have the same range, or when a /24 is full. First see what would change:

```sh
vein net subnet home 10.9.0.0/16
```

This changes nothing yet. It prints the command that does it. When you run that:

- Every member keeps the last part of its address, and has the new one within seconds.
- IPv6 addresses stay, so nothing that uses those is interrupted.
- Routes, name servers and rules that name members follow them.

If a route or a rule names something that Vein cannot place, nothing changes, and it says what to do first.
