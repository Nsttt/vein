---
title: Tailscale comparison
description: Compare a tailnet with a Vein network, map common CLI tasks and see how SSH access changes.
---

Both systems connect machines across different networks over encrypted paths. Tailscale gives devices IP connectivity in a
[tailnet](https://tailscale.com/docs/concepts/tailnet). Vein gives each member a virtual Ethernet interface on a network you
control. On desktops and servers, applications can use IP, Ethernet broadcasts and multicast discovery. [Android has discovery restrictions](/docs/machine/android/#platform-limitations).

The Vein client cannot join a tailnet or import a tailnet policy. Create a separate network and enroll each machine.
If you use identity-based policies, decide which machines should have access and how each service will authenticate its users.

## Network and administration

| Question | Tailscale | Vein |
|---|---|---|
| Who manages the network? | The admin console manages a tailnet. The [coordination server](https://tailscale.com/docs/reference/coordination-server-down) distributes keys and policy. | You run one [controller](/docs/network/console/) per network. A node can control multiple networks. The web console is optional. |
| How does a machine join? | Sign in or provision a server with an [auth key](https://tailscale.com/docs/how-to/set-up-servers). Device approval can apply. | Use an [invite](/docs/network/members/#add-a-machine). On a private network, verify the machine's address before approval or issue a pre-approved invite. |
| What identifies a machine? | The tailnet associates devices with users or [tags](https://tailscale.com/docs/features/tags). | The node's keys determine its 16-character address. An **Owner** entry records who is responsible for a machine. It grants no permissions. |
| Which path carries traffic? | [Direct UDP, a peer relay or a DERP server](https://tailscale.com/docs/reference/connection-types). | A [heart](/docs/hearts/) introduces nodes and relays encrypted traffic if a direct path is unavailable. Use the common heart or run your own. |
| How do names resolve? | [MagicDNS](https://tailscale.com/docs/features/magicdns) assigns device names within the tailnet. | [Built-in DNS](/docs/reach/names/) uses the member and network names, such as `web.work.internal`. Each client must enable `allowDNS`. |

Tailscale hosts the default coordination service. Tailscale clients can also use a
[custom coordination server](https://tailscale.com/docs/how-to/set-up-custom-coordination-server).
In Vein, the controller signs membership and rules. A heart alone cannot approve a member or change those rules.

## Example · SSH from developer laptops

Suppose developers need SSH access to a server called `web`.
A Tailscale [grant](https://tailscale.com/docs/features/access-control/grants) can select a group of users as the source
and tagged servers as the destination. This fragment assumes the group and tag already exist.

```json
{
  "grants": [
    { "src": ["group:developers"], "dst": ["tag:server"], "ip": ["tcp:22"] }
  ]
}
```

This grants network access to TCP port 22. Check the rest of the tailnet policy for other permissions.
[Tailscale SSH](https://tailscale.com/docs/features/tailscale-ssh) can also manage SSH authentication and authorization.

Vein groups contain **machines**. Assign approved developer laptops to `laptops` and `web` to `servers`.
For a dedicated network that only needs SSH between those groups, use the following rules.

```text
accept tcp from @laptops to @servers dport 22
drop
```

Vein applies the first matching rule. The final `drop` blocks other new connections. Without it, unmatched traffic is allowed. A new private Vein network requires approval but permits traffic between members until you restrict it.
[Preview and test the rules](/docs/network/rules/) before saving them. Replacing an existing policy affects every member.

:::caution[Warning]
Every user on an approved laptop can attempt to reach the server. Vein does not authenticate SSH users.
If you rely on Tailscale SSH, configure the server's own SSH service, accounts and authorized keys and verify a new login
over Vein before removing the old access path.
:::

A change to an identity provider group does not update Vein membership. When a developer leaves, review the member machines
and revoke access where appropriate. Apply any required user restrictions on the SSH server as well.

## Common CLI tasks

Run the Vein commands with administrator privileges where required. The commands below answer related questions and may
produce different output.

| Task | [Tailscale CLI](https://tailscale.com/docs/reference/tailscale-cli) | [Vein CLI](/docs/reference/commands/) |
|---|---|---|
| Check connectivity | `tailscale status` | `vein status` for this node and `vein peers` for peer paths |
| Find a local IPv4 address | `tailscale ip -4` | `vein networks` shows assigned addresses by network |
| Check the path to `web` | `tailscale ping web` sends probes | `vein path web` reports the observed path. Generate traffic first with SSH or ping. |
| Read status in a script | `tailscale status --json` | `vein status --json` and `vein peers --json` use the [local API](/docs/reference/api/) schema |
| Disconnect temporarily | `tailscale down` | `vein set NETWORK on=0` disables one membership locally. Use `on=1` to resume. |

## Routes, gateways and discovery

| Goal | Tailscale | Vein |
|---|---|---|
| Reach a private subnet | A [subnet router](https://tailscale.com/docs/features/subnet-routers) advertises a route. Source NAT is enabled by default. | Add a [route](/docs/reach/routes/) on the controller. Configure forwarding on the gateway and use source NAT or a return route on the LAN router. |
| Route public internet traffic | Select an [exit node](https://tailscale.com/docs/features/exit-nodes). | Configure IPv4 and IPv6 [default routes](/docs/reach/exit/) and enable `allowDefault` on each participating machine. Check DNS separately. |
| Reach a printer or game on a LAN | Use the subnet route for IP access. | Use a route for IP access or a [wired Linux bridge](/docs/reach/bridge/) when applications need LAN discovery. |

## Before switching networks

Keep an independent way to reach the server. Choose a subnet that does not overlap your LANs or other VPN routes.
Check [platform support](/docs/reference/limits/), especially for phones. Avoid advertising competing default routes
or changing DNS on every machine during a trial.

Start with [one laptop and one server](/docs/start/laptop-to-server/). Use the server's Vein IP address first, then its
Vein DNS name. Verify a fresh SSH login, test a connection that should be blocked and check `vein path web`.
A working login over the old tailnet does not verify the new network. Keep the existing access path until both tests pass.
