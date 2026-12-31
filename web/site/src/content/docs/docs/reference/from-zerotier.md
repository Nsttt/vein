---
title: Moving from ZeroTier
description: The words, commands, files and settings side by side.
---

Vein cannot talk to ZeroTier nodes, so a network has to be made anew. Both can run on one machine meanwhile: they use
different ports (9797 and 9993) and different interfaces.

## The words

| ZeroTier | Vein |
|---|---|
| root server | heart |
| moon | artery |
| planet | aorta |
| orbit, deorbit | graft, sever |

Node, network, member, peer and controller mean the same in both.

## Before you start

- **You need no heart of your own,** as you need no moon. Vein comes with [a common one](/docs/hearts/#the-common-heart), in place of the planet. For now that is one server, where
  ZeroTier has several. A server with a public address can be [your own](/docs/hearts/run-a-heart/), and your machines then use that first.
- **You need a controller of your own.** ZeroTier Central has no counterpart here. [One container](/docs/network/console/) is a controller
  with a page in the browser, and any node can be one with `vein net`. If you run your own ZeroTier controller already, this is the same idea.
- **Take another address range while both run.** Vein sees ZeroTier's subnet as a network of this machine and does not take
  it over. `vein networks` then says that the interface got no IPv4 address. Once ZeroTier is gone you can use the old range,
  and `vein net approve NETWORK MEMBER IP` gives each machine its old address. `vein net subnet NETWORK SUBNET` moves a network to it.
- **Look at what is [not there yet](/docs/reference/limits/#not-there-yet),** such as iPhones and Intel Macs. ZeroTier also has years of use by many people
  behind it.

## What is different

| Feature | ZeroTier | Vein |
|---|---|---|
| Who runs the common servers | its company | you, or someone you trust |
| The page to manage networks | a website of the company, or a program from others | your own, in a container |
| Sessions | its own. In 1.x a key that leaks later can open old traffic | WireGuard's handshake: old keys are wiped, so it does not |
| Address of a node | 40 bits | 80 bits |
| Membership | each member has a certificate of its own | every member has [the certificates of all others](https://github.com/Nsttt/vein/blob/main/docs/CERTIFICATES.md), so whoever is revoked is out as soon as they hear of it. A network can also [hide its members](/docs/network/rules/#hide-machines-from-each-other), and then each has only those of the members that it may talk to |
| First contact with a moon, or artery | through the planet, or with a file that you copy | directly: `vein graft ID KEY@HOST:PORT` |
| Which server relays | the best by its measure, whoever runs it | your own before the common ones, also when they are farther away |
| Fixed addresses for each root, or heart | 32 | 8 |

## Commands

| ZeroTier | Vein |
|---|---|
| `zerotier-cli info` | `vein status`, or `vein info` |
| `zerotier-cli listpeers` | `vein peers`, or `vein listpeers` |
| `zerotier-cli listnetworks` | `vein networks`, or `vein listnetworks` |
| `zerotier-cli join ID` | `vein join INVITE`, or `vein join ID` once a heart is known |
| `zerotier-cli leave ID` | `vein leave ID` |
| `zerotier-cli set ID allowDefault=1` | `vein set ID allowDefault=1`. The four settings have the same names. `preferForGames` and `allowWake` are Vein's own. |
| `zerotier-cli get ID allowDNS` | `vein get ID allowDNS` |
| `zerotier-cli listmoons` | `vein arteries`, or `vein listmoons` |
| `zerotier-cli orbit MOON SEED` | `vein graft ID KEY@HOST:PORT`, or `vein graft ID SEED` once a heart is known. `vein orbit` works too. |
| `zerotier-cli deorbit MOON` | `vein sever ID`, or `vein deorbit ID` |
| `zerotier-idtool initmoon identity.public` | `vein artery init HOST:PORT` |
| `zerotier-idtool genmoon moon.json` | `vein artery sign artery.json` |
| `-j` | `--json` |
| my.zerotier.com, ztncui | [the container](/docs/network/console/), or `vein net ...` on the controller |
| ZeroTier in the menu bar or the tray | [the app](/docs/machine/app/) |

## Files

| ZeroTier | Vein |
|---|---|
| `/var/lib/zerotier-one` | `/var/lib/vein` |
| `/Library/Application Support/ZeroTier/One` | `/Library/Application Support/Vein` |
| `C:\ProgramData\ZeroTier\One` | `C:\ProgramData\Vein` |
| `identity.secret`, `identity.public` | `identity` |
| `local.conf` | `vein.conf`, with fewer settings |
| `moons.d/`, `planet` | `arteries.d/`, `aorta` |
| `authtoken.secret` | the same name. For people who are no administrators there is `vein app allow USER` |
| `controller.d/` | `hosted/` |

## Settings of a network

| ZeroTier | Vein |
|---|---|
| Private or public | private, or `vein net new NAME SUBNET open`. In an open one, machines that joined without approval are removed after 30 silent days: `vein net strangers` |
| Managed routes | `vein net route NETWORK add TARGET [via IP]`. The subnet is always there: do not add it |
| IPv4 pool | always the whole subnet, which `vein net subnet` changes. An address can be set for each member. |
| RFC 4193 and 6PLANE addresses | each member has one fixed IPv6 address from its key |
| DNS | `vein net dns NETWORK DOMAIN IP...`, or without an IP: then each node answers for the names of members itself |
| Active bridge | `vein net bridge NETWORK MEMBER on` |
| Broadcast | `vein net broadcast NETWORK on` or `off`. The multicast limit has no counterpart. |
| Flow rules | `vein net rules NETWORK FILE`. The language is smaller: no capabilities, no `tee`, `redirect` or `watch`. In place of tags there are groups: `vein net groups`. A list that ends with `drop` lets answers back by itself. |

## The local API

It is at `http://127.0.0.1:9797` with the token in `X-Vein-Auth`, where ZeroTier has port 9993 and `X-ZT1-Auth`. Most paths
and field names are ZeroTier's where the meaning is the same. `/moon` is `/artery`, and the roles of a peer are `AORTA`,
`ARTERY`, `HEART` and `NODE`. [The local API](/docs/reference/api/) has all of them.

A UI made for ZeroTier does not work unchanged: IDs are longer, a network has one subnet, a member has one IPv4 address, and rules are lines of
text.

## When everything works

Remove ZeroTier the way you installed it. Vein does not touch it or its files.
