# Arteries: what ZeroTier's moons do, and what Vein does

This is from reading ZeroTierOne at commit `899352e` (July 2026): `node/World.hpp`, `node/Topology.cpp`,
`node/IncomingPacket.cpp`, `one.cpp` and `service/OneService.cpp`. No code was copied.

## The names

Vein names these things after the body. ZeroTier takes its names from the sky.

| Vein | ZeroTier | what it is |
|---|---|---|
| **heart** | root | a server with a public address that introduces machines to each other. Everything passes through it at first |
| **artery** | moon | a list of hearts that you make |
| **aorta** | planet | the list of hearts that everybody uses |
| **vessel** | world | either of these lists |
| **graft** | orbit | start to use an artery |
| **sever** | deorbit | stop using it |

This file says root, moon and planet where it is about ZeroTier.

## Why hearts exist

Two machines behind home routers cannot find each other alone. Both keep a connection to a server with a public
address, the **heart**. It introduces them, passes their first packets along, and keeps doing so if no direct path opens.
It never has their keys, so it cannot read anything.

If the hearts are gone, new connections fail and relayed ones stop. So who runs them matters.

## Planets and moons in ZeroTier

ZeroTier calls such a server a root, and a list of roots a **world**. There are two kinds:

- The **planet** is the list everybody uses. It is built into the program, ZeroTier's company runs the servers, and a file
  named `planet` can replace it.
- A **moon** is a list a user makes. Its roots are used *as well as* the planet's. People make moons to have a root
  nearby, or one that still works when the company's do not.

A world has an id, a timestamp, up to 4 roots with up to 32 fixed addresses each, a signature, and the public key that must
sign the **next** version. A node accepts a new version only if the id is the same, the timestamp is higher, and that
key signed it.

To make one: `zerotier-idtool initmoon identity.public` writes a JSON file with a new signing key. The user adds
the fixed addresses, `zerotier-idtool genmoon moon.json` signs it, and the result goes into `moons.d/` on the roots.

To use one: `zerotier-cli orbit MOON SEED`. The moon's id is normally the address of its first root, which is why people
type the same thing twice. The node asks the seed for the moon and saves it. After that, each greeting to a root says
which versions the node has, and the root sends newer ones. So a moon can move to new servers without anyone
touching the clients.

A node that finds its own identity in a world acts as a root. Nothing else has to be set.

ZeroTier's current documentation no longer explains moons. The page about roots leads to an offer for companies. The code
is still there and works.

## What Vein does the same

- An artery is a moon, and an aorta is a planet: seeds, a directory for the files (`arteries.d/`), updates that spread by
  themselves, and hearts that know they are hearts.
- Arteries are used beside the aorta. Vein can also do [without the aorta](#only-your-own-hearts).
- The key that signs the next version is part of the current one, so it can be changed. In Vein it is another one from the start: see [Two keys](#two-keys).

To make an artery, run `vein artery init HOST:PORT` and `vein artery sign artery.json` on its first heart. The README has every
step. `vein graft ID KEY@HOST:PORT` uses it, `vein arteries` lists those in use, and `vein sever ID` stops.

To make an aorta of your own, run `vein artery init --aorta HOST:PORT` and `vein artery sign aorta.json`. That writes a file
named `aorta`, which goes into the state directory of every machine once. Later versions spread from its hearts, as with
an artery. `vein artery sign` refuses a version that nodes with the old one would not take.

### Two keys

`vein artery init` writes two files:

| file | has | |
|---|---|---|
| `artery.json` | your list of hearts, and the key that signs the first version | edit it when the hearts change |
| `artery-next.json` | the key that signs the next version, and nothing else | keep it in another place |

Each version names the key that has to sign the one after it, and that is the one in `artery-next.json`. So once a version is signed, **the key in `artery.json` signs nothing that
anybody takes.** Whoever steals that file learns your list. Whoever steals `artery-next.json` can change the list, and you cannot any more: they name a key of their own for the time after.

To change the list, put both files side by side, edit `artery.json`, and run `vein artery sign artery.json`. It signs with the key from `artery-next.json`, and writes a new key for the
time after into that file. Take it away again. Without it the program says what is missing.

An artery from before this has one key for all versions, and goes on with that: `updatesMustBeSignedBy` in its `artery.json` is the same as `signingKey`. Nothing about it changes by
itself.

**Who was off** while the list changed twice needs the version between, since each names the key of the next one only. Nodes keep the last version that each key has signed, up to 16,
in `ID.older` beside the artery, and a heart sends them one after the other. A machine that has missed more than that, or whose hearts have all been replaced by some that never had those
versions, needs the file again.

## What is different

| | ZeroTier | Vein |
|---|---|---|
| Who runs the planet, or aorta | ZeroTier's company | You, or someone you trust. Vein has no servers of its own. |
| Address of a node | 40 bits, so a collision can be searched for | 80 bits |
| First copy of a moon, or artery | accepted if it names the seed among its roots | the same, and it must carry a valid signature by the key it names |
| Finding the seed | through the planet | through a heart it knows, or directly: `vein graft ID KEY@HOST:PORT` |
| Which one relays | the best by its measure, whoever runs it | your own before those of the aorta, also when they are farther away |
| Fixed addresses per root, or heart | 32 | 8, so that a vessel always fits in one packet |

The row about finding the seed matters most. With ZeroTier, `orbit` finds the seed through the planet, so the first
contact needs the company's servers, unless the moon file is copied to every machine by hand. With Vein, one command
with the seed's key and address is enough, and there may be no aorta at all.

## When no heart answers

New connections need a heart, but not between machines that know each other. A machine remembers where it last reached each member of its networks directly, also across a restart. While no heart answers, it
calls them there every 20 seconds. This works if at least one of the two is still where it was and can be reached there, or if both are behind home routers that keep
their ports. A machine that moves to another address finds the others, unless they have moved too.

So a list with one heart is less of a risk than it sounds. A second heart somewhere else is still better.

**Moving the only heart.** Put the new one on the list beside the old one, sign it, and wait until everybody has it, which takes ten minutes for those that are on. Then take the old one off, sign again, and
switch it off a few weeks later. A machine that was off all that time knows only the old heart. If the list is the aorta, it gets the new one from a member that it can still reach. If not, give it the file again.

## Invites

An invite says how a new machine finds the controller of the network. If the controller is on an artery, the invite names that and one of its hearts, and the new
machine needs nothing else. If it has only the aorta, the invite names the aorta by its ID: `vein1/NETWORK/aorta/ID/`. A machine with the same aorta joins with it,
and any other one says what is wrong: it uses another aorta, it has none, or it has `ownHeartsOnly` on.

## Your own hearts first

A node opens connections through the hearts of its arteries, and those set by hand, as long as one of them answers. The hearts of the aorta help
out when none does, and for whoever is not at yours.

A heart can only pass something on to a machine that is connected to it. So **both machines need the artery** for their traffic to go through your heart. If only
one has it, the two meet at the aorta, if both have that. Nothing is lost by that but one question to your heart. As soon as the other machine gets the
artery, the two move to your heart, within seconds if they are talking.

**Nobody else picks a heart for you.** A member of your network could tell your machine about its own heart, and the two would then meet there. Vein does
not do that, on purpose. A heart sees the IP address of everybody who connects to it, whom they talk to, and when. So whoever could name one would
learn all that about you through a server of their own. Your machine connects only to hearts that you have chosen, and to those of the aorta. To
meet at your heart, give the other one your artery.

### Only your own hearts

To use no heart of the aorta at all, put this into `vein.conf` in the state directory, and restart the node:

```json
{ "ownHeartsOnly": true }
```

The node then does not read the file `aorta`. Not one packet goes to a heart in it, over UDP or TCP, from the first one after the start. An update of Vein
does not touch `vein.conf`, so it stays that way. `vein status` says `only its own`. What it costs: when none of your hearts answers, nobody helps out, and you do not reach a
machine that has only the aorta. A node that is itself in the aorta is no heart of it while this is on.

The other machines decide for themselves. If your hearts are all that a network should use, each of its members needs this setting.

## A heart for nodes without UDP

A heart listens on TCP too, on the same port number as for UDP. Many networks that block UDP allow little but the web, so nodes
also try port 443. To serve it, put `{"tcpPorts": [443]}` into `vein.conf` in the state directory of the heart and open both
ports in its firewall.

## A heart for many

A heart keeps 4096 machines at one time. For more, up to 65,536, put `{"maxClients": 10000}` into its `vein.conf` and restart it. A machine takes memory only once it
is there. When all places are taken, a new one pushes out a stranger: first one that never finished its handshake, then the quietest from the address that has the most.

**What idle machines cost.** `lab/many.sh` plays them, each with its own keys, address and port, and measures the heart for 30 seconds. On one x86-64 virtual
machine on 25 December 2026:

| | nobody there | 10,000 idle machines | each of them |
|---|---|---|---|
| processor | 0.0% of one | 5.2% of one | |
| memory | 7 MB | 48 MB | 4 kB |
| packets | | 688 a second in, and as many out | one each way every 15 seconds |
| line | | 0.7 Mbit/s in, and as much out | 44 MB a month, both ways together |

Of the packets, 500 a second are the question that each machine asks every 20 seconds, and most of the rest are sessions that are renewed every two minutes. What the heart passes on comes on
top, and is usually far more. A machine that reaches the heart over both IPv4 and IPv6 sends about twice the questions. With 10,000 of them, traffic adds up to 440 GB a month, which matters
where a server pays for it.

**How it is doing.** `vein status` on the heart has it in totals, without anybody's address:

```
heart: 812 clients, 830 of 4096 places taken, 17 strangers had to make room. 1.2 GB passed on, 3.4 MB dropped for a limit
```

**Turning somebody away.** This counts from the next packet on, over UDP and TCP, and stays after a restart:

```sh
vein block 203.0.113.7
vein block 2001:db8:5::/48
vein blocked
vein unblock 203.0.113.7
```

It goes by the IP address, since anybody can make new keys. Everybody behind that address is turned away, so think of large offices and mobile networks.

## What a heart learns

[HEARTS.md](HEARTS.md) says what whoever runs a heart learns about the machines that use it, what the program keeps, and for how long.

## What an artery cannot do

- It does not decide who is in a network. The controller does. A bad heart can drop or delay packets and can see who talks
  to whom, but cannot read, change or join anything.
- It does not replace the controller. A network still needs the node that made it to change members.
- A stolen heart key lets someone pose as that heart. It does not let them change the artery, because the signing key is a
  different one. Keep `artery.json` and `artery-next.json` off the hearts.
