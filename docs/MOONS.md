# Moons: what ZeroTier does, and what Vein does

This is from reading ZeroTierOne at commit `899352e` (July 2026): `node/World.hpp`, `node/Topology.cpp`,
`node/IncomingPacket.cpp`, `one.cpp` and `service/OneService.cpp`. No code was copied.

## Why roots exist

Two machines behind home routers cannot find each other alone. Both keep a connection to a **root server** with a public
address. The root introduces them, passes their first packets along, and keeps doing so if no direct path opens. It
never has their keys, so it cannot read anything.

If the roots are gone, new connections fail and relayed ones stop. So who runs the roots matters.

## Planets and moons in ZeroTier

ZeroTier calls a list of roots a **world**. There are two kinds:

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

- Planets, moons, `orbit`, `deorbit`, `moons`, `moons.d/`, seeds, updates that spread by themselves, and roots that know they
  are roots.
- Moons are used beside the planet, never instead of it.
- The key that signs the next version is part of the current one, so it can be changed.

To make a planet of your own, run `vein moon init --planet HOST:PORT` and `vein moon sign planet.json`. That writes a file
named `planet`, which goes into the state directory of every machine once. Later versions spread from its roots, as with
a moon. `vein moon sign` refuses a version that nodes with the old one would not take.

## What is different

| | ZeroTier | Vein |
|---|---|---|
| Who runs the planet | ZeroTier's company | You, or someone you trust. Vein has no servers of its own. |
| Address of a node | 40 bits, so a collision can be searched for | 80 bits |
| First copy of a moon | accepted if it names the seed among its roots | the same, and it must carry a valid signature by the key it names |
| Finding the seed with `orbit` | through the planet | through the planet, or directly: `orbit MOON KEY@HOST:PORT` |
| Fixed addresses per root | 32 | 8, so that a world always fits in one packet |

The fourth row is the one that matters most. With ZeroTier, `orbit` finds the seed through the planet, so the first
contact needs the company's servers, unless the moon file is copied to every machine by hand. With Vein, one command
with the seed's key and address is enough, and there may be no planet at all.

## A root for nodes without UDP

A root listens on TCP too, on the same port number as for UDP. Many networks that block UDP allow little but the web, so nodes
also try port 443. To serve it, put `{"tcpPorts": [443]}` into `vein.conf` in the state directory of the root and open both
ports in its firewall.

## What a moon cannot do

- It does not decide who is in a network. The controller does. A bad root can drop or delay packets and can see who talks
  to whom, but cannot read, change or join anything.
- It does not replace the controller. A network still needs the node that made it to change members.
- A stolen root key lets someone pose as that root. It does not let them change the moon, because the signing key is a
  different one. Keep `moon.json` off the roots.
