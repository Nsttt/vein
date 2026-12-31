---
title: Vein documentation
description: Connect machines on different networks, manage access and troubleshoot encrypted connections.
next:
  label: Getting Started - Install Vein
  link: /docs/start/install/
---

**Have an invite?** [Install Vein](/docs/start/install/) and [join the network](/docs/machine/app/#join-a-network).

**Setting up a network?** [Connect two machines](/docs/start/first-network/) or [set up SSH to a server](/docs/start/laptop-to-server/).

**Coming from Tailscale?** [Compare Tailscale and Vein](/docs/reference/from-tailscale/) to map a tailnet, access policy, MagicDNS and SSH to Vein.

**Can't connect?** [Troubleshoot connections](/docs/start/troubleshooting/) by matching the CLI output to a symptom.

## What you can do with it

- Run coding agents on several servers, and work with all of them from your laptop.
- Connect T3 Code, Orca or another agent development environment (ADE) to your machines.
- [Connect your homelab](/docs/reach/routes/), with the devices in it that cannot run Vein.
- [Share a service](/docs/network/service/) with the network that you control, and nobody else.

<a id="three-words"></a>

## Key concepts

| Term | Role |
|---|---|
| Node | A machine running Vein. A node that belongs to a network is a member. |
| Controller | The node that signs membership and traffic rules for a network. You manage it through the console or the CLI. |
| Heart | A node that introduces peers and relays encrypted traffic if a direct path is unavailable. Vein includes a common heart. |

<a id="inside"></a>

<a id="how-vein-works"></a>

## Concepts and labs

| Page | Topic |
|---|---|
| [Network architecture](/docs/inside/how-it-works/) | How nodes find each other, exchange traffic and verify membership. |
| [Security model](/docs/inside/security/) | Trust boundaries and local controls. |
| [Linux namespace lab](/docs/inside/try/) | Run a heart and two nodes on one Linux machine. |

For implementation details, see the [protocol specification](https://github.com/Nsttt/vein/blob/main/docs/SPEC.md),
[threat model](https://github.com/Nsttt/vein/blob/main/docs/THREATS.md) and [test guide](https://github.com/Nsttt/vein/blob/main/docs/TESTING.md).

<a id="start"></a>

<a id="get-started"></a>

## Getting started

| Guide | Outcome |
|---|---|
| [Install Vein](/docs/start/install/) | Install, verify, update or remove Vein on Linux, macOS or Windows. |
| [Create a network](/docs/start/first-network/) | Approve a laptop and server and ping the assigned IP address. |
| [Connect over SSH](/docs/start/laptop-to-server/) | Use `web.work.internal` and verify private access before closing the public SSH port. |
| [Troubleshooting](/docs/start/troubleshooting/) | Check membership, paths, DNS, routes and the console. |

<a id="on-your-machine"></a>

## Apps and permissions

| Guide | Outcome |
|---|---|
| [Desktop app](/docs/machine/app/) | Join, disable or leave a network. See [desktop screenshots](/docs/machine/app/#desktop-screenshots) for macOS, Windows and Linux. |
| [Android app](/docs/machine/android/) | Join networks on a phone or tablet. |
| [UniFi gateways](/docs/machine/unifi/) | Route traffic to LANs behind a UniFi gateway. |
| [TrueNAS](/docs/machine/truenas/) | Connect a NAS using the TrueNAS app interface. |
| [Network permissions](/docs/machine/permissions/) | Check what a network can configure and which details the node reports. |

<a id="reach-more"></a>

<a id="routing-dns-and-discovery"></a>

## Routing and discovery

| Guide | Outcome |
|---|---|
| [LAN routing](/docs/reach/routes/) | Reach machines without Vein by IP through a gateway. |
| [Default gateway](/docs/reach/exit/) | Route public IPv4 and IPv6 traffic through a member. |
| [LAN bridging](/docs/reach/bridge/) | Extend Ethernet discovery to a wired LAN. |
| [DNS and IP addresses](/docs/reach/names/) | Resolve member names, assign fixed addresses or change the subnet. |
| [LAN game discovery](/docs/reach/games/) | Troubleshoot games that rely on broadcast discovery. |
| [Wake-on-LAN](/docs/reach/wake/) | Wake a sleeping machine through a member on its LAN. |

<a id="run-a-network"></a>

## Network administration

| Guide | Outcome |
|---|---|
| [Controller and console](/docs/network/console/) | Run the Docker services, configure remote access and manage console users. |
| [Controller screenshots](/docs/network/controller-screenshots/) | Find pending machines, inspect network settings and test a traffic rule in the console. |
| [Members and invites](/docs/network/members/) | Issue invites, approve machines, set expiry dates and revoke access. |
| [Rules and groups](/docs/network/rules/) | Test SSH access in both directions and control member visibility. |
| [Controller recovery](/docs/network/lost-controller/) | Prepare a backup and handover key, then choose the right recovery method. |
| [Docker services](/docs/network/service/) | Join one service to a network. |
| [Custom console UI](/docs/network/own-page/) | Serve your own UI with console authentication. |

<a id="hearts"></a>

<a id="hearts-and-connectivity"></a>

## Peer connectivity

| Guide | Topic |
|---|---|
| [Hearts and arteries](/docs/hearts/) | How nodes choose a heart and when they use an artery, a signed list of hearts. |
| [Heart deployment](/docs/hearts/run-a-heart/) | Set up a server and monitor its capacity. |
| [Heart metadata](/docs/hearts/what-a-heart-learns/) | Metadata exposure and retention. |

<a id="look-it-up"></a>

## Reference

| Page | Contents |
|---|---|
| [CLI commands](/docs/reference/commands/) | Arguments, privileges and output formats. |
| [Node configuration](/docs/reference/settings/) | `vein.conf` defaults and state directories. |
| [Local HTTP API](/docs/reference/api/) | Token scopes, endpoints, response fields and errors. |
| [Limits](/docs/reference/limits/) | Network capacity and platform restrictions. |
| [Tailscale comparison](/docs/reference/from-tailscale/) | Compare administration, policies, SSH, routing and CLI operations. |
| [AI assistants](/docs/reference/ai-assistants/) | Markdown exports, the Vein skill and [setup prompts](/agents/). |
