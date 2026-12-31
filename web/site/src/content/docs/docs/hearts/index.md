---
title: Hearts and arteries
description: Learn how nodes select a heart and how signed lists of hearts affect connectivity.
---

Two machines behind home routers cannot find each other alone. Both keep a connection to a server with a public address, the **heart**. It introduces them,
and passes their packets on until a direct path opens. If none opens, it goes on passing them. It never has their keys, so it cannot read anything.

This page explains which hearts your machines use, and why. To set one up, see [Heart deployment](/docs/hearts/run-a-heart/).

| | what it is |
|---|---|
| **heart** | a server with a public address that introduces machines to each other |
| **artery** | a signed list of hearts that you make |
| **aorta** | the one list that a machine starts with. The **common aorta** comes with Vein |
| **graft** | start to use an artery |
| **sever** | stop using it |

## The common heart

Vein and its container bring the common aorta. A machine that has never run Vein starts with it, and can join a network at once. For now the list has one
heart.

- **How to reach it:** on port 9797 over UDP and TCP, and on TCP port 443 where a network lets nothing else out. It has IPv4 and IPv6.
- **How much it passes on:** up to 10 Mbit/s for each machine and 100 Mbit/s for all together, for pairs that find no direct path.
- **What its operator learns:** [what any heart learns](/docs/hearts/what-a-heart-learns/). They cannot read or join anything.
- **What it does not promise:** that it is always there. While it is not, machines that know each other
  [find each other again](/docs/hearts/#when-no-heart-answers), and new ones wait.

### If the common heart goes away

**It depends on one person.** Only the maintainer of Vein can sign a new version of the common aorta, and nobody else has that key. If they stop one day, the
list stays as it is, and at some point no heart on it answers any more.

Nothing in Vein works only with the common heart, so a heart of your own takes its place completely. You need nobody's permission for that:

1. [Set up a heart](/docs/hearts/run-a-heart/) on a small server. `vein artery sign` prints a line for other machines.
2. Run that line on the machine that controls your networks. From then on every new invite has your heart in it.
3. Run it on all your other machines. `vein arteries` shows whether a machine has it.

Do it before you need it. The line works without the common heart, but a machine that you reach only through Vein may be out of reach by then.

<a id="your-own-hearts-first"></a>

## Heart selection order

A machine opens connections through the hearts of its arteries, as long as one of them answers. This holds also when they are farther away. The hearts of the
aorta help out when none does, and for whoever is not at yours.

**Both machines need the artery** for their traffic to go through your heart. A heart can only pass something on to a machine that is connected to it. If only
one has the artery, the two meet at the aorta. As soon as the other gets it, they move to your heart, within seconds if they are talking.

![Only the laptop is connected to your heart, so its traffic with the home PC goes through the common heart.](../../../../assets/docs/artery-1.svg "Only the laptop has your artery. The two meet where both are: at the common heart.")
![Laptop and home PC are both connected to your heart, and their traffic goes through it.](../../../../assets/docs/artery-2.svg "Both have it, so your heart introduces them, and passes on what finds no direct path.")

**Nobody else picks a heart for you.** A member could tell your machine about its own heart, but Vein does not do that, on purpose. A heart sees the IP address
of everybody who connects to it, and whom they talk to. Whoever could name one would learn that about you. To meet at your heart, give the other one your
artery.

### Only your own hearts

To use no heart of the aorta at all, put this into [`vein.conf`](/docs/reference/settings/#veinconf) and restart the node:

```json
{ "ownHeartsOnly": true }
```

Not one packet goes to a heart of the aorta then. `vein status` says `only its own`, and an update of Vein does not change it.

What it costs: when none of your hearts answers, nobody helps out. And you do not reach a machine that has only the aorta.

The other machines decide for themselves. If a network should use only your hearts, each of its members needs this setting.

## When no heart answers

New connections need a heart, but not between machines that know each other. A machine remembers where it last reached each member directly, also after a
restart. While no heart answers, it calls them there every 20 seconds.

This works if at least one of the two is still where it was and can be reached there, or if both are behind home routers that keep their ports. A machine that
moves to another address finds the others, unless they have moved too.

So a list with one heart is less of a risk than it sounds. A second heart somewhere else is still better.

## Invites name a heart

An invite says how a new machine finds the controller of the network:

- If the controller is on an artery, the invite names that and one of its hearts. The new machine needs nothing else.
- If it has only the aorta, the invite names the aorta by its ID: `vein1/NETWORK/aorta/ID/`. A machine with the same aorta joins with it. Any other one says
  what is wrong: it uses another aorta, it has none, or it has `ownHeartsOnly` on.

<a id="two-keys"></a>

## Artery signing keys

`vein artery init` writes two files:

| file | has | what to do with it |
|---|---|---|
| `artery.json` | your list of hearts, and the key that signs the first version | edit it when the hearts change |
| `artery-next.json` | the key that signs the next version, and nothing else | keep it in another place |

Each version of the list names the key that has to sign the one after it. That is the one in `artery-next.json`. So once a version is signed, the key in
`artery.json` signs nothing that anybody takes.

- **Whoever steals `artery.json`** learns your list.
- **Whoever steals `artery-next.json`** can change the list, and you cannot any more. They name a key of their own for the time after.

A node takes a new version only if it is newer, and signed with the key that the version before it names.

**A machine that was off** while the list changed twice needs the version between. Nodes keep the last version that each key has signed, up to 16, and a heart
sends them one after the other. A machine that has missed more than that needs the file again. So does one whose hearts have all been replaced by some that never
had those versions.

<a id="an-aorta-of-your-own"></a>

## Custom aorta

You can also replace the list that machines start with:

```sh
vein artery init --aorta HOST:PORT
vein artery sign aorta.json
```

That writes a file named `aorta`. Put it into the state directory of every machine once. Later versions spread from its hearts, as with an artery.

**In a package:** if `packaging/aorta` is there when you build one, a machine that has never run Vein starts with those hearts. A machine that has a list
already, or has run without one, keeps what it has. `vein start-with FILE` does the same by hand, before the first start.

<a id="what-an-artery-cannot-do"></a>

## Artery trust boundaries

- **It does not decide who is in a network.** The controller does. A bad heart can drop or delay packets, and can see who talks to whom. It cannot read, change or
  join anything.
- **It does not replace the controller.** A network still needs the node that made it to change members.
- **A stolen heart key does not open it.** Somebody can pose as that heart, but cannot change the list, since another key signs that. So keep `artery.json` and
  `artery-next.json` off the hearts.
