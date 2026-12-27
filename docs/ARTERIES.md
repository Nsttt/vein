# Hearts and arteries

Two machines behind home routers cannot find each other alone. Both keep a connection to a server with a public address, the **heart**. It
introduces them, passes their first packets along, and keeps doing so if no direct path opens. It never has their keys, so it cannot read
anything.

If the hearts are gone, new connections fail and relayed ones stop. So it matters who runs them. With Vein you have the choice: the common one, which works without
any setting, or your own.

| | what it is |
|---|---|
| **heart** | a server with a public address that introduces machines to each other |
| **artery** | a signed list of hearts that you make |
| **aorta** | the one list that a machine starts with. The **common aorta** comes with Vein |
| **vessel** | either of these lists |
| **graft** | start to use an artery |
| **sever** | stop using it |

## The common heart

The packages of Vein and its container bring the aorta. A machine that has never run Vein starts with it, and can join a network at once. For now the list has one heart. It answers on
port 9797 over UDP and TCP, on TCP port 443 where a network lets nothing else out, and over IPv4 and IPv6.

It passes on up to 10 Mbit/s for each machine and 100 Mbit/s for all together, for pairs that find no direct path. Whoever runs it learns [what any heart learns](HEARTS.md) and cannot
read or join anything. It is run without a promise that it is always there. While it is not, machines that know each other [find each other again](#when-no-heart-answers), and new ones wait.

To depend on it less, make an artery of your own. Your machines then use [your hearts first](#your-own-hearts-first), or [only those](#only-your-own-hearts).

### If the common heart goes away

**It depends on one person.** Only the maintainer of Vein can sign a new version of the common aorta, and nobody else has that key. If they stop one day, the list stays as it is, and
at some point no heart on it answers any more. Nothing in Vein works only with the common heart, so a heart of your own takes its place completely. You need nobody's permission for that:

1. Put Vein on a small server with a public address, and [make an artery](#make-an-artery) there. `vein artery sign` prints the line for other nodes: `vein graft ID KEY@HOST:PORT`.
2. Run that line on the machine that controls your networks. From then on every new invite has your heart in it.
3. Run it on all your other machines. `vein arteries` shows whether a machine has it.

The line has the key and the address of your heart, so it works without the common one too. But a machine that you reach only through Vein has to be reachable for that. While the common
heart is off, that is so only if [the two still find each other](#when-no-heart-answers). So do it before you need it.

## Make an artery

Run `vein artery init HOST:PORT` and `vein artery sign artery.json` on its first heart.
[A heart on a server of its own](../README.md#a-heart-on-a-server-of-its-own) has every step.

- `vein graft ID KEY@HOST:PORT` uses it. The key and the address are enough, and no other heart is needed for that.
- `vein arteries` lists those in use, and `vein sever ID` stops.

A list has up to 4 hearts, with up to 8 addresses each. A node that finds its own key in a list is a heart, and needs no other setting.

**To change it,** put `artery-next.json` beside `artery.json`, edit the second, sign it again and give the signed file to one heart. It spreads from there by itself, so an artery can move to
new servers without anybody touching the other machines. A node takes a new version only if it is newer and signed with the key that the version
before it names, which is [another one each time](#two-keys).

**An aorta of your own** is made with `vein artery init --aorta HOST:PORT` and `vein artery sign aorta.json`. That writes a file
named `aorta`, which goes into the state directory of every machine once. Later versions spread from its hearts, as with
an artery. `vein artery sign` refuses a version that nodes with the old one would not take.

A package can bring one: if `packaging/aorta` is there when it is built, a machine that has never run Vein starts with those hearts. A machine that has a
list already, or has run without one, keeps what it has, also through updates and with a new key. `vein start-with FILE` does the same by hand, before the first start.

Arteries are used beside the aorta, and [before it](#your-own-hearts-first). Vein can also do [without the aorta](#only-your-own-hearts).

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

**What idle machines cost.** `lab/speed/many.sh` plays them, each with its own keys, address and port, and measures the heart for 30 seconds. On one x86-64 virtual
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

**What the [second key exchange](SPEC.md#the-second-key-exchange) adds.** On an arm64 container, one after the other, before it and with it. This was measured before it also had the lasting keys, which take
about twice the bytes and the processor time of it:

| 10,000 idle machines | before | with it |
|---|---|---|
| processor while they all come | 3.8 s | 6.5 s |
| processor after that | 11.3% of one | 12.9% of one |
| memory, soon after they came | 47 MB | 63 MB |
| line in the 30 seconds that were measured | 0.7 Mbit/s each way | the same |

Each machine makes a new key with its heart once in 50 minutes, which is 4.7 kB both ways together. That comes to another 0.06 Mbit/s each way for all of them, and these 30 seconds do not
show it. One with each session, every two minutes, would be 1.6 Mbit/s each way, more than all the rest.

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
