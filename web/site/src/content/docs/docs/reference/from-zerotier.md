---
title: ZeroTier migration
description: Translate ZeroTier CLI commands, file paths and network settings when recreating a network in Vein.
---

Create a separate Vein network and join each machine to it. Vein and ZeroTier use different network protocols.
Keep your existing connection available until you verify the replacement.

<a id="the-words"></a>

## Terminology

| ZeroTier | Vein |
|---|---|
| Root server | Heart |
| Moon | Artery |
| Planet | Aorta |
| Orbit, deorbit | Graft, sever |

## Before you start

- Check [platform support](/docs/reference/limits/#unsupported-platforms-and-features) for every member.
- Choose a separate address range during the transition. Vein can withhold an IPv4 address if the subnet overlaps an existing network.
- [Create a network](/docs/start/first-network/) on your controller. Vein includes a common heart. You can also [run your own](/docs/hearts/run-a-heart/).

<a id="what-is-different"></a>

## Protocol differences

Vein uses port 9797 by default and creates separate interfaces. A node address has 16 characters, a network ID has 20.
Recreate membership and rules on the new controller. Keep the original credentials and state files separate.

## Commands

| Current operation | Vein command |
|---|---|
| `zerotier-cli info` | `vein status` or `vein info` |
| `zerotier-cli listpeers` | `vein peers` or `vein listpeers` |
| `zerotier-cli listnetworks` | `vein networks` or `vein listnetworks` |
| `zerotier-cli join ID` | `vein join INVITE`, or `vein join ID` if the node already knows how to reach the controller |
| `zerotier-cli leave ID` | `vein leave ID` |
| `zerotier-cli set ID allowDefault=1` | `vein set ID allowDefault=1` |
| `zerotier-cli get ID allowDNS` | `vein get ID allowDNS` |
| `zerotier-cli listmoons` | `vein arteries` or `vein listmoons` |
| `zerotier-cli orbit MOON SEED` | `vein graft ID KEY@HOST:PORT`, or `vein graft ID SEED` once a heart is known. Alias `vein orbit`. |
| `zerotier-cli deorbit MOON` | `vein sever ID` or `vein deorbit ID` |
| `zerotier-idtool initmoon identity.public` | `vein artery init HOST:PORT` |
| `zerotier-idtool genmoon moon.json` | `vein artery sign artery.json` |
| `-j` | `--json` on [supported commands](/docs/reference/commands/#options) |

## Files

These paths serve similar purposes. Copying an old identity or a controller directory does not migrate membership.

| Existing path | Vein path |
|---|---|
| `/var/lib/zerotier-one` | `/var/lib/vein` |
| `/Library/Application Support/ZeroTier/One` | `/Library/Application Support/Vein` |
| `C:\ProgramData\ZeroTier\One` | `C:\ProgramData\Vein` |
| `identity.secret`, `identity.public` | `identity` |
| `local.conf` | `vein.conf` |
| `moons.d/`, `planet` | `arteries.d/`, `aorta` |
| `authtoken.secret` | `authtoken.secret` for full access. See [token scopes](/docs/reference/api/#connection-and-authentication). |
| `controller.d/` | `hosted/` |

## Settings of a network

| Setting | Vein equivalent |
|---|---|
| Private or public | New networks require approval. Add `open` to `vein net new NAME SUBNET` to allow automatic admission. Inactive strangers expire after 30 days by default. |
| Managed routes | `vein net route NETWORK add TARGET via IP`. The network's own subnet is implicit. |
| IPv4 pool | The subnet defines the pool. Assign an individual address with `vein net approve NETWORK ADDRESS IP`. |
| RFC 4193 and 6PLANE addresses | Each member has a fixed IPv6 address derived from its key. |
| DNS | `vein net dns NETWORK DOMAIN [IP...]`. Omit server IPs to use the built-in resolver. |
| Active bridge | `vein net bridge NETWORK ADDRESS on` |
| Broadcast | `vein net broadcast NETWORK on` or `off`. There is no multicast limit setting. |
| Flow rules | Recreate rules using [Vein groups and selectors](/docs/network/rules/). Capabilities, `tee`, `redirect` and `watch` do not translate directly. |

## The local API

The [local API](/docs/reference/api/) uses `http://127.0.0.1:9797` and `X-Vein-Auth` in place of port 9993 and `X-ZT1-Auth`.
Update clients for the longer IDs, one IPv4 subnet per network, one IPv4 address per member and text rules.
Use `/artery` instead of `/moon`. Peer roles are `AORTA`, `ARTERY`, `HEART` and `NODE`.

<a id="when-everything-works"></a>

## Migration checks

Test the application using its Vein IP address and DNS name. Verify permitted and blocked traffic before removing the old client.
To reuse the previous range after removing it, [preview the subnet change](/docs/reach/names/#move-a-network-to-another-range).
