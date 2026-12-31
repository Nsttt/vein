---
title: Troubleshooting
description: Use the CLI to diagnose a failed join, an unreachable member, slow connections, DNS or routing problems.
---

On the affected machine, run these checks. On Windows, omit `sudo` and use PowerShell as administrator.

```sh
sudo vein status
sudo vein networks
```

`vein status` checks the node and its connections to hearts. `vein networks` shows the status, assigned IP addresses and interface
for each joined network. Find the row for the affected network.

| Symptom | Check |
|---|---|
| The join is pending, denied or has no IPv4 address | [Membership and addresses](/docs/start/troubleshooting/#a-machine-cannot-join) |
| The network is up but SSH or another service fails | [Path, rules and firewall](/docs/start/troubleshooting/#a-member-is-not-reached) |
| A member responds slowly | [Direct and relayed paths](/docs/start/troubleshooting/#a-connection-is-slow) |
| The IP address works but the name fails | [DNS](/docs/start/troubleshooting/#a-name-is-not-found) |
| A member responds but its LAN does not | [Routes and bridges](/docs/start/troubleshooting/#a-route-does-not-work) |
| The console is unavailable or a container fails to start | [Docker Compose](/docs/start/troubleshooting/#the-container) |
| Two machines repeatedly disconnect each other | [Duplicate identity](/docs/start/troubleshooting/#duplicate-node-identity) |
| A network requires a newer version | [Update the node](/docs/start/troubleshooting/#incompatible-versions) |

## A machine cannot join

The join command can print `joined` before the controller approves the machine. Check the **STATUS** column in `vein networks`
and the messages in `vein status`.

| Message | What to do |
|---|---|
| `waiting for approval` | Run `sudo vein id`. Ask the operator to compare the 16-character address with the pending request and [approve the machine](/docs/network/members/#approve-a-machine). |
| `looking for the controller` | Check that the controller is running. On the Docker host run `docker compose exec node vein status`. |
| `denied` | Ask the operator to review the request or revoked membership. A new invite cannot override denial or revocation. |
| `no heart answers` | Verify internet access and outbound UDP on port 9797. The common heart also supports TCP on ports 9797 and 443. |
| `turned off here` | Enable the network in the app, or run `sudo vein set NETWORK on=1` using the ID from `vein networks`. |
| `no interface` | Read the rest of the message for the system error. Check that the Vein service has permission to create the interface. |

**Invalid invite.** A pre-approved invite can expire, be revoked or have already been used. Ask the operator to approve the pending
request or issue a new invite. If the invite specifies a different aorta, check [which hearts the invite requires](/docs/hearts/#invites-name-a-heart).

**Missing IPv4 address.** Read the reason after `ok`. Check [local permissions](/docs/machine/permissions/) and whether the subnet
overlaps a LAN or another network, or includes a required name server or heart. Use the assigned IPv6 address if available.
For overlapping ranges, have the operator [preview a subnet change](/docs/reach/names/#move-a-network-to-another-range).

Repeat `sudo vein networks`. Confirm the network shows `ok` and has the address you need.

## A member is not reached

On the connecting machine, try the service again, then inspect the path. Replace `web` with the peer's name,
16-character address or assigned IPv4 address.

```sh
sudo vein path web
```

If the result includes `is not connected`, run `sudo vein status` and `sudo vein networks` on the destination too.
Check that both machines have the network enabled, share a reachable heart and can see each other under the [visibility rules](/docs/network/rules/#hide-machines-from-each-other).

If the result includes `is reached directly` or `is reached through a heart`, the node can reach the peer.
Check the failing service separately. For SSH, use the following checks.

1. **On the controller**, run `sudo vein net test work laptop web tcp 22` with the network and member names from your console.
   For Compose, run `docker compose exec node vein net test work laptop web tcp 22` from the Compose directory.
   Check the verdict for the address family you use, including whether the reply can return.
2. **On the server**, check that its firewall allows TCP port 22 on the Vein interface shown by `sudo vein networks`.
3. Check that SSH listens on the server's Vein address. A service bound only to `127.0.0.1` cannot accept remote connections.

Retry SSH from the laptop. A ping can fail even when SSH works if the rules block ICMP.

## A connection is slow

Run `sudo vein path web` after sending traffic to `web`. A relayed path goes through a heart and can add latency.
Read the `why` and `help` lines before changing router settings.

| Observation | Action |
|---|---|
| One or both routers change source ports | Enable port mapping (UPnP, NAT-PMP or PCP) on one router or [forward a port manually](/docs/start/troubleshooting/#forward-a-port-by-hand). |
| UDP is blocked | Allow outbound UDP and return packets on the affected network. |
| Packets arrive but replies fail | Check the UDP firewall rules in both directions. |
| One end has only IPv4 and the other only IPv6 | Provide a common IP version for a direct path. |
| One endpoint is a heart | No action needed. Other nodes initiate connections to the heart. |
| No traffic in the last minute | Connect to the member again, then repeat the path check. |

Some diagnoses require two hearts at different locations. If Vein cannot determine the cause, it reports that uncertainty.

### Forward a port by hand

Forward UDP port 9797 to the node. In [vein.conf](/docs/reference/settings/#veinconf), set `advertise` to the router's
public IP address and external port. Replace the example address with yours.

```json
{ "advertise": ["203.0.113.7:9797"] }
```

Restart the node and repeat the path check. Set `advertise` on a heart behind a port forward too.
A node sharing the heart's router may also need it because the heart cannot observe the node's external address.

## A name is not found

Try the same service using its Vein IP address first. If that fails, [check connectivity](/docs/start/troubleshooting/#a-member-is-not-reached).
If the IP address works, check DNS on the client. Replace `NETWORK` with the 20-character ID from `sudo vein networks`.

```sh
sudo vein get NETWORK allowDNS
```

| Output | Next step |
|---|---|
| `0` | DNS is disabled on this machine. If you trust the network, run `sudo vein set NETWORK allowDNS=1`. Repeat the check and confirm it returns `1`. |
| `1` | Check **DNS name** in the member details and the domain under **Settings → DNS**. With the built-in resolver, `web` on `work` defaults to `web.work.internal`. |

Vein [normalizes machine names](/docs/reach/names/#name-a-machine) for DNS. For example, `Ana's Büro PC` becomes `anas-buro-pc`.
On Android, a fixed **Private DNS** provider receives every lookup. Set **Private DNS** to **Automatic**.
Retry the service by name. To withdraw local DNS permission, set `allowDNS=0`.

## A route does not work

Check `sudo vein networks` on the client for refused routes. Then verify IP forwarding on the gateway, the return route or
source NAT, and the gateway firewall. See [route checks](/docs/reach/routes/#see-whether-it-works) or
[bridge checks](/docs/reach/bridge/#if-nothing-at-home-answers).

## The container

Run Compose commands from the directory containing `compose.yaml` on the Docker host.

| Symptom | Action |
|---|---|
| Port 9797 is in use | If Vein already runs on the host, set `VEIN_PORT=9799` in `.env` and run `docker compose up -d`. |
| The console opens only on the Docker host | The default binding is local. Use [SSH port forwarding or HTTPS](/docs/network/console/#remote-console-access). |
| The console stopped after editing `console.conf` | Run `docker compose logs console`, correct the reported setting and restart the console. |
| No admin can sign in | [Reset the password](/docs/network/console/#reset-the-admin-password) on the Docker host. |
| A service container cannot join | [Match its log message to the cause](/docs/network/service/#log-messages). |

<a id="two-machines-have-one-key"></a>

## Duplicate node identity

Cloning a disk or volume that contains `identity` can cause two machines to use the same key.
Keep the original machine's identity. Stop Vein on the **clone**. If the clone controls networks, review
[controller recovery](/docs/network/lost-controller/) before changing anything.

For a cloned member, move the `identity` file out of its [state directory](/docs/reference/settings/#the-state-directory)
and protect that file as a secret. Restart Vein on the clone. Verify its new address with `vein id` and approve the new request.
Exclude `identity` from future images.

<a id="a-network-says-that-vein-is-too-old"></a>

## Incompatible versions

The network requires a setting this node cannot enforce. Vein disables that network until the node can enforce the configuration.
[Update Vein](/docs/start/install/#update) on that machine and check `sudo vein networks` again.

## Report a problem

For a security vulnerability, [report it privately](https://github.com/Nsttt/vein/blob/main/SECURITY.md#report-a-hole).
For other problems, [open an issue](https://github.com/Nsttt/vein/issues) with your operating system, Vein version and the
relevant output from `vein status` and `vein path`. Remove addresses, names and other identifying details before posting.
