---
title: Heart metadata
description: Review the connection metadata visible to a heart operator and how long Vein retains it.
---

A **heart** is a server that introduces machines to each other, and passes on what they send while they have no direct path. Whoever runs one learns something
about its clients. This page says what, how long it is kept, and what a heart never learns. `core/hearts/heart_tests.blood` and `lab/cases/quiet.sh` hold the
program to it.

It is about the program as it is. Somebody who runs a heart can change theirs, or write down what comes over its line. So read *learns* as what whoever runs a
heart **can** know, and *keeps* as what Vein does by itself. If you do not want to trust anybody with this, [run your own](/docs/hearts/run-a-heart/).

<a id="what-passes-through-it"></a>

## Relayed packets

![A packet for the heart that says: pass this on to your home PC. Inside it is a second one for the home PC, which is locked.](../../../../assets/docs/layers-1.svg "While there is no direct path, your laptop puts one packet into another. The heart opens the outer one, and learns where to send the rest.")
![The locked packet goes on alone, and only the home PC opens it.](../../../../assets/docs/layers-2.svg "It passes the inner one on as it is. The key for that is on your home PC, and never at the heart.")

<a id="what-it-learns-about-each-client"></a>

## Client metadata

| | why |
|---|---|
| Its address as a node, and its public keys | they are its name, and the session is made with them |
| Its public IP address and port, for IPv4 and IPv6 each if it has both, or that it comes over TCP | the packets come from there, and the client asks how it looks from outside |
| When it is there: each client sends a packet every 20 seconds | so that its router keeps the way open |
| A random number that is new at each start, so that it has started again | to tell two machines with one key from one that has restarted |
| The oldest and the newest protocol that its Vein speaks, and how it can make the [second key exchange](https://github.com/Nsttt/vein/blob/main/docs/SPEC.md#the-second-key-exchange) | so that both use something that both can do |
| A random public key, new about once an hour, and random numbers that go with it | for that exchange. It hides what the client asks the heart from whoever records it and has a quantum computer later, and shows each side that the other one is who it says |
| The lists of hearts that this heart is in, and which version the client has | to send it a newer one |

<a id="what-it-learns-about-who-talks-to-whom"></a>

## Connection metadata

- **Whom a client looks for:** the address as a node. That is the controller of each of its networks, and the machine that it gets an artery from.
- **Between which two nodes it passes something on, when, and how much.** Every pair starts through a heart. When two find a direct path, the heart hears nothing
  more of the pair until they have been silent for a while and start again. A pair that finds none sends everything through it.
- From that it can **guess** more: machines that talk to the same controller are probably on one network, and somebody who is there every evening is probably
  at home then.

<a id="what-it-never-learns"></a>

## Information hidden from the heart

- What anybody sends. It is encrypted from one end to the other, and the heart has no key for it.
- The ID and the name of a network, who is a member, the addresses in it, its rules and routes.
- What a machine is called, its system, its version of Vein and which newer settings of a network it can read. Only the controllers of its networks hear that.
- The addresses that a machine has in its LAN. It tells them to the members of its networks, inside what is encrypted.
- Which multicast groups a machine listens to, which would tell a little about its programs. The members of a network tell each other, inside
  what is encrypted.
- Which other arteries a client uses.

<a id="what-it-tells-others"></a>

## Information shared with other nodes

A heart **never tells a client where another one is.** The two tell each other, encrypted, if they are on a network together. A heart answers four things:

- how the client itself looks from outside;
- the public keys of a node, to whoever knows its address. The keys are signed by the node, so the heart cannot make them up;
- that a node is not there;
- to a node that somebody has just written to through the heart: two numbers for the place of the one who wrote. They are the same for two that come from one place, and
  mean nothing else. The controller of an open network [needs them](https://github.com/Nsttt/vein/blob/main/docs/SPEC.md#strangers-in-an-open-network), so that one place cannot fill it.

So whoever knows the address of a node can ask whether it is there now.

<a id="what-it-keeps-and-for-how-long"></a>

## Data retention

| | where | how long |
|---|---|---|
| All of the above about a client | in memory | until five minutes after its last packet. Then its place in the table is emptied |
| Between which two it passes something on | in memory: only the last one that each client wrote to | as above |
| From which address how much came, for the [limits](https://github.com/Nsttt/vein/blob/main/docs/SPEC.md#3-paths) | in memory | two seconds |
| How many clients there are, how much was passed on, dropped and refused | in memory: totals without anybody's address | until it stops |
| The ranges that an administrator has blocked | on the disk: `blocked.json` | until an administrator takes them away |
| Anything about a client | on the disk | **nothing is written** |
| Clients in its log | | **none**, at any time |

Other machines write down where they last reached the members of their networks, so that they find them [when no heart answers](/docs/hearts/#when-no-heart-answers). A heart does not do even
that.

The log names only whom the heart has dealings with itself: other hearts that it uses, and members of networks that it is on or controls. A heart that is also your controller
knows your networks, of course, and keeps their members on its disk.

While a client is there, whoever has the administrator's token of the heart can see it with `vein peers`: address, IP address, last packet, and how much was passed on for it.
`vein status` shows only totals.

What Vein cannot promise: that the system of the server keeps nothing. A web server, a firewall or the provider may have logs of their own. Memory that was in use may be
written to a swap file.
