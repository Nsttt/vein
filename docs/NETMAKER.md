# Netmaker: what Vein can learn from it

Looked at on 25 December 2026: [netmaker](https://github.com/gravitl/netmaker/tree/33388992fa752bb52addff9eaeb6b9b846c191a9) and
[netclient](https://github.com/gravitl/netclient/tree/95f37c5d3ebf66d301a67c825d9d95e8d8667a11), both 1.8.5 of 23 December 2026, with their
release notes, security advisories and open issues. We read the code and did not run it, so nothing here is a measurement. No code was taken.
Part of Netmaker, the directory `pro/`, is not open source.

## In short

Netmaker connects machines with WireGuard and is run from one server. It is made for companies: logins, approvals, reports, routes into
offices and clouds. Its foundation is weaker than ours for what Vein wants to be, and there is no reason to change direction. Five things are
worth taking:

1. **Quantum protection (#7).** They shipped it two days ago, as an experiment. It is the same plan as ours, and shows a problem that #113 avoids,
   because our engine is our own.
2. **Phones, through the ordinary WireGuard app.** New. We need no app of our own for a first version.
3. **A second router for the same LAN,** that takes over when the first one is off. New.
4. **Two LANs with the same range,** both reachable. New, and at first only a page in the guide.
5. **What an invite can carry (#13).** Small.

## How it works, beside Vein

| | Netmaker | Vein |
|---|---|---|
| What it joins | IP networks (layer 3) | one Ethernet switch (layer 2), so games, printers and bridges work |
| Encryption | WireGuard, in the kernel where there is one | WireGuard's handshake and packets, in our program |
| Who says who is in | a server with a database, a web API and a message broker | a controller that signs, and members check the signature themselves |
| When that is off | running tunnels go on. The list of peers is not saved (`HostPeers` in `config/config.go`), so after a restart a machine has to ask the server | goes on, also after a restart |
| No direct path | another member relays. **It decrypts and encrypts again**: the others get the relay's key in place of the peer's (`logic/peers.go`) | a heart passes on what it cannot read |
| Finding the public address | STUN, by default from Google | one's own hearts |
| UDP blocked | TCP with TLS to a gateway | TCP to a heart |
| Phones | the WireGuard app, with a file or a QR code | none |
| Only in the paid edition | relays by themselves, a second router, approving machines, networks with the same range | nothing is paid |

Where Netmaker is ahead: phones, a router that sets itself up, FreeBSD, Kubernetes, logins by Google, Microsoft and Okta, and probably speed,
since the kernel moves the packets.

## 1. Quantum protection (#7)

Netmaker does what #7 plans and #113 builds: an exchange with ML-KEM-768, whose result is WireGuard's preshared key. Its
[protocol](https://github.com/gravitl/netclient/blob/95f37c5d3ebf66d301a67c825d9d95e8d8667a11/docs/pqc/PROTOCOL.md) and
[limits](https://github.com/gravitl/netclient/blob/95f37c5d3ebf66d301a67c825d9d95e8d8667a11/docs/pqc/SECURITY.md) are written down.

**It supports our choices.** ML-KEM-768 and not 1024. No traffic before the key is there: they keep the peer out of WireGuard until then.
Keys only in memory. New keys about every 2 minutes, and none for pairs that are idle.

**Where ours is better: knowing which key is in use.** Both sides have to change the key at the same moment. WireGuard does not tell a program
which key a handshake used. So Netmaker sends three more messages (prepare, ready, go), then waits up to 15 seconds for a handshake and takes it for
the proof. Its notes call that a guess, and say that WireGuard would have to change.

In #113 the first packet of a handshake says which key its sender has, in the last bits of its encrypted timestamp. That needs no further message and no
waiting, and both sides see at once when one has restarted and lost its key. To WireGuard it is a timestamp like any other.

**Three more differences:**

- Netmaker uses X-Wing, which is ML-KEM and X25519 together. We do not need that: the WireGuard handshake has X25519 in it already.
- Their protection ends at each relay, as they say themselves. Ours goes through a heart from end to end.
- Their server switches it on and off for each machine, so whoever has the server can turn it off. Ours has no switch, and a peer that goes back to an
  older Vein is shown.

They list one fault: machines that send all traffic through an exit may lose their connection. We did not find the reason. `lab/cases/exit.sh` is the place
where we would see the same, and with #113 it runs with the exchange.

## 2. Phones, through the WireGuard app

The README lists phones as something that ZeroTier has and we do not. Netmaker reaches them without an app of its own: one member is a gateway and
the phone gets an ordinary WireGuard configuration as a QR code.

Vein is close to that. Our outer packets are WireGuard's, `lab/cases/wireguard.sh` runs them against the kernel's, and SPEC.md keeps the first byte of our
inner format apart from an IP packet. So a node can tell a phone from a member on the same port.

How it could work, with *guest* as the word for such a device:

- A member that can be reached from outside opens a door: `vein guest add NETWORK phone`. It prints a QR code and keeps the guest's public key.
- The guest gets a free address of the network. The door passes its IP packets on as frames of its own, and answers ARP for it.
- Members need no change. A member may already speak for an address that nobody has, and a route for that one address through the door is valid today.

What it costs, and what the page has to say:

- **The door can read what the guest sends.** Encryption ends there. So it should run on a machine of one's own, and never on somebody else's heart.
- IP only: no broadcasts, so no LAN games and no printers that announce themselves.
- When the door is off, so is the guest.
- No quantum protection beyond a fixed preshared key. `vein peers` should say so, as #113 does for a machine with an older Vein.
- Rules see the guest's IP address and the door as the sender. #10 wants rules by member, so it needs a word for guests.
- The controller has to keep the address for the guest, or it could give it to the next member. That is the one part that is not there.
- Members only refuse handshakes of keys they do not know. That has to stay so: a guest is a key that the owner of the door has put in.

**Before any design: try it.** A real iPhone and a real Android phone with the WireGuard app against `lab/checks/wireguard`. If that works, the rest is
work and not risk.

## 3. A second router for the same LAN

`vein net route` leads a LAN through one member. When that machine is off, the LAN is gone. Netmaker lets several machines lead to one LAN. Each client
looks every 2 seconds whether its router answers, and changes to another one.

A Vein network cannot have the same target twice today (`routes_ok` in `core/network/netconf.blood`), and an older member would refuse the whole charter. So it
should be a new field: *spare routers for a route*. A node that does not know it is no less safe, so it needs no must-know bit, and older ones go on
with the first router.

Where we should differ:

- **Change only when the router in use is dead,** and not when another one is faster, as Netmaker does. A different router usually
  means a different translated address, and every open connection breaks.
- Our members see a dead path within about 2 seconds already, and `reports` tells whether a router forwards. Use both, and add no new question.
- Do not go back at once when the first one returns.

## 4. Two LANs with the same range

Two homes both have 192.168.1.0/24. A Vein network can lead to one of them. Netmaker gives each a made-up range, and the router there translates:
10.90.1.20 is 192.168.1.20 in the first home, and 10.90.2.20 the same in the second.

Only the router has to know. For all others it is an ordinary route, so **Vein can do this today without a change**, if the router is Linux:

```sh
# On the member in the first home, beside forwarding and MASQUERADE as in the README
iptables -t nat -A PREROUTING -d 10.90.1.0/24 -j NETMAP --to 192.168.1.0/24
# On the controller
vein net route NETWORK add 10.90.1.0/24 via IP
```

Not tried yet. `lab/cases/homes.sh` has two homes with one range already and is the place for it. Then it belongs into the README. A command can come later, if people ask.

**On routers in general:** Netmaker turns on forwarding and translation by itself. #24 decided that Vein does not, and that is right as long as a
*controller* asks for it. It would be fine if the owner of the machine does, with one command there that does all three steps and takes them back.
Even with all that, people there still report that they cannot reach the network behind a router
([2689](https://redirect.github.com/gravitl/netmaker/issues/2689), [2950](https://redirect.github.com/gravitl/netmaker/issues/2950)). So `vein path` for an address *behind* a
router may help more than the command.

## 5. Invites and machines that come and go (#13)

Netmaker's keys for new machines carry the networks, tags, a gateway, and an end. What to take:

- **Groups in the invite.** With #10, a machine that joins by it is in the right group from the start. Otherwise it is in none for a while.
- **Both limits at once.** Theirs is limited by time *or* by number of uses. Ours should allow "once, and only today", and both have to hold.
- **A new secret for the same invite,** when the old one has leaked, without setting up the rest again.
- **Remove machines after some time of silence, by group.** We have that for strangers. For servers that come and go it is useful for a group too.
- Today's invite is no secret, but one that lets a machine in will be. The log of changes must never have it. They had to fix that in 1.8.5.

Their access on request, where somebody asks and gets in for an hour, is an end date with a button. It needs nothing beyond #13.

## What their security holes teach

Netmaker published 14 [advisories](https://github.com/gravitl/netmaker/security/advisories) in 2026. None is in WireGuard. Nearly all are in the server and its API. Those that matter for us:

| what went wrong | where we stand |
|---|---|
| Rights were checked for one network, and the thing was looked up in all: [667x](https://github.com/gravitl/netmaker/security/advisories/GHSA-667x-g6jm-j35x), [3h2p](https://github.com/gravitl/netmaker/security/advisories/GHSA-3h2p-fgcr-w8wq) | #93 brings admins of single networks. It refuses every path that is not on its list, which is the right way round, and its tests try the ways to another network. An ID of that network in the *body* of a request should be one of them |
| Answers held private keys, password hashes and secrets: [4hgg](https://github.com/gravitl/netmaker/security/advisories/GHSA-4hgg-c4rr-6h7f), [97mj](https://github.com/gravitl/netmaker/security/advisories/GHSA-97mj-6wfp-55qc) | Our controller has no private key of a member. One test could ask every path and search the answers for all secrets of the node and the console |
| A user who was turned off still got machines in, by an older way of joining: [73f5](https://github.com/gravitl/netmaker/security/advisories/GHSA-73f5-3vvr-9hwg) | For #13: every way in goes through one check |
| Whoever knew the ID of a machine could register over it: [v73q](https://github.com/gravitl/netmaker/security/advisories/GHSA-v73q-c75x-p78v) | Not possible. Our address is a hash of the keys |
| One bad key was saved, and stopped the server at each start: [m9hh](https://github.com/gravitl/netmaker/security/advisories/GHSA-m9hh-jfcm-27cw) | Input never traps, and `node/state_tests.blood` has damaged files. Keep it so for each new field |

Updates are another lesson. Their server has to go through each version in turn, and 1.8.5 does not start if 1.8.0 never ran. For #19: keep a
state directory of each release, and have a test start the newest Vein on all of them.

## What not to take

- **Relays that decrypt.** A heart that cannot read is one of the best things about Vein.
- **Logs of who talked to whom,** sent to a server. It is the opposite of [HEARTS.md](HEARTS.md). #40 is off by default, and should stay so.
- **Checks of a machine's state,** its antivirus or its management by a company. The machine reports most of that itself, and it is for companies.
- **Logins of large companies, many tenants, email.** Another product.
- **An SSH server of its own.** The usual one works over Vein, and a second one that runs as root is one more way in.
- **Routes for names such as `*.github.com`.** Addresses behind names change all the time, so such a route is always a little wrong.
- **Statistics that are on until one turns them off.** Theirs are.

People there also ask for packets that do not look like WireGuard, for places that block it
([4137](https://redirect.github.com/gravitl/netmaker/issues/4137)). We have the same weakness: THREATS.md says that Vein can be recognized. TCP on port 443 helps against blocked
UDP, but not against somebody who looks inside, since it is not TLS. Netmaker's is. That is worth an issue once somebody needs it.

## What could come next

Nothing of this is decided.

| | what | size |
|---|---|---|
| 1 | Try the WireGuard app of a phone against `lab/checks/wireguard`, before any design for guests | an experiment |
| 2 | Try two homes with one range in `lab/cases/homes.sh`, then add it to the README | small |
| 3 | Spare routers for a route | middle |
| 4 | Groups, both limits and a new secret for the invites of #13 | small |
| 5 | A test with foreign IDs in the body for #93, and one that searches all answers for secrets | small |
