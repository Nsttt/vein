---
title: Network architecture
description: See how nodes establish encrypted paths, verify membership and exchange Ethernet frames.
---

Vein gives each machine an interface that is plugged into one virtual switch. What you send there goes to the other machine encrypted, and takes the
direct way if there is one.

Every machine with Vein is a **node**, and all of them run the same program. Two kinds have a task for the others:

| | what it does | what it cannot do | when it is off |
|---|---|---|---|
| **Heart** | introduces nodes to each other, and passes packets on until they find a direct path | read anything, or let anybody into a network | direct connections go on |
| **Controller** | signs who is in a network, and its rules | read what two members send each other. But it decides who is a member, so it could let in a machine of its own | the network goes on, and changes wait |

<a id="how-two-machines-meet"></a>

## Peer discovery and direct paths

Your laptop wants to reach your home PC. Both are behind routers that let nobody in from outside.

![A laptop and a home PC, each behind a router. Both have a connection to a heart above them, and traffic runs through it.](../../../../assets/docs/meet-1.svg "1. Both keep a connection to a heart, so the first packets go through that.")
![The heart tells each of the two under which address it sees them.](../../../../assets/docs/meet-2.svg "2. The heart tells each of them how it looks from outside. They tell each other.")
![While traffic runs through the heart, each router lets probes out towards the other.](../../../../assets/docs/meet-3.svg "3. Both send probes to each other. That opens their routers.")
![Traffic runs straight from router to router, and the vessels to the heart are empty.](../../../../assets/docs/meet-4.svg "4. Traffic moves to the direct path, and the heart hears nothing more of it.")

If no direct path opens, traffic goes on through the heart. `vein path NAME` says why.

**If a path dies,** traffic goes on over another one within about a second. While two members talk, each keeps a second path if there is one, such as IPv6
beside IPv4, or the mobile network beside Wi-Fi.

**If no heart answers,** a node looks for the others [where it last reached them](/docs/hearts/#when-no-heart-answers), also after a restart.

## Keys and encryption

**Identity.** A node is a set of keys, and its address is a hash of them. So nobody can make up the address of another machine.

**Sessions.** Two nodes make a session with the handshake and the packets of WireGuard. Its keys change every two minutes, and old ones are wiped.

**Quantum computers.** Somebody can record traffic today, and open it once a quantum computer breaks the keys of today's kind. So two nodes make a second key
exchange inside their first session, with ML-KEM-768. Nothing else passes before that. What a controller says, the lists of hearts and handovers have two
signatures, with Ed25519 and SLH-DSA, and both have to hold. This does not hide who talks to whom.

## Networks

The controller signs the settings and the rules of a network, and a **certificate** with the keys of each member. Members hold all of them, and fetch only what
has changed.

Each member checks the signatures itself, and decides alone whose frames to take. That is why a heart cannot let anybody in, and why a network goes on while its
controller is off.

![A controller with a key gives the same signed list to a laptop, a NAS and a home PC. Those three are connected to each other, and not through the controller.](../../../../assets/docs/sign-1.svg "The controller signs the list and gives it to every member. What members send each other does not pass it.")
![The controller is off. The three members still have the list, and stay connected to each other.](../../../../assets/docs/sign-2.svg "While the controller is off, members go on with the list that they have. Only changes wait.")

A network can also [hide its members](/docs/network/rules/#hide-machines-from-each-other). Then each gets the certificates of those that the rules let it talk to, and learns
nothing of the others. [Certificates](https://github.com/Nsttt/vein/blob/main/docs/CERTIFICATES.md) has the reasons for all this.

## The switch

A network behaves like one Ethernet switch, so broadcasts and multicasts work. It does a few things better than a real one:

- **Nobody has to search for a member.** Its MAC and IPv6 address follow from its key, and nobody can use those of another.
- **ARP is answered locally,** so those questions do not go over the internet.
- **Rules run twice,** at the sender and again at the receiver.
- **A multicast stream goes only to those who want it,** since members tell each other what they listen to.

<a id="what-members-see-of-your-machine"></a>

## Metadata visible to members

A node tells the members of its networks where it can be reached:

- its address as the hearts see it
- those that `advertise` and the port mapping of the router add
- its own IPv4 and IPv6 addresses on every interface

So other members learn the range of your LAN. A lasting IPv6 address can name the network card.

It leaves out addresses inside Vein networks, those on interfaces in `interfacePrefixBlacklist`, and IPv6 addresses that start with `fe80`, are temporary, or are not
ready. If a heart sees a temporary address, members hear of that one all the same: it is the way in from outside.

They also learn which multicast groups its system listens to on the interface of the network.

<a id="on-each-system"></a>

## Platform integration

| | the interface | the service | names |
|---|---|---|---|
| **Linux** | TAP | a systemd unit | systemd-resolved |
| **macOS** 15 or later | a pair of `feth` interfaces, joined back to back. No kernel extension | a launchd daemon | `scutil` |
| **Windows** 10 and 11, x86-64 | the signed `tap-windows6` driver of the OpenVPN project, installed as it is | a Windows service | rules for the domain of the network (NRPT) |

Uninstalling takes back what Vein has set up on the machine, and changes nothing else there.

## Read on

- [Limits](/docs/reference/limits/): how large a network can be, and what does not work.
- [Heart metadata](/docs/hearts/what-a-heart-learns/) explains what the operator can observe and what Vein retains.
- [The protocol](https://github.com/Nsttt/vein/blob/main/docs/SPEC.md) has the whole protocol.
