# How Vein works

```
                 heart                     introduces nodes, and forwards
               .      .                    packets it cannot read
             .          .
        [router]      [router]
            |             |
          alice ======== bob               direct, once both routers let it through

        controller                         any node, anywhere: signs the list of
                                           members that alice and bob both check
```

- **Identity.** A node is four keys: two of today's, and two that a quantum computer is not known to break. Its address is a hash of them.
- **Sessions.** Two nodes make a session with the WireGuard handshake and packet format. Keys change every two
  minutes, and old ones are wiped.
- **Quantum computers.** Somebody can record traffic today and open it once a quantum computer breaks elliptic curves, and with one they could pose as anybody who has only such keys. So
  inside their first session two nodes make a second key exchange, with ML-KEM-768, and its result goes into the next one. It takes a new key pair each time and the lasting key of each side,
  so it also shows who is there. Nothing else passes before that. What a controller says, the lists of hearts and handovers are signed with SLH-DSA beside Ed25519, and both have to hold.
  It does not hide who talks to whom. [THREATS.md](THREATS.md#somebody-with-a-quantum-computer) has more.
- **Paths.** The first packets go through a heart. Meanwhile both nodes learn how the internet sees them and send
  probes to each other. That opens their routers, and traffic moves to the direct path. The very first probes are
  made to die on the way: a Linux gateway without a firewall would give the port away to a probe that comes too early. If
  no heart answers, a node looks for the others where it last reached them, also after a restart. While
  two members talk, each keeps a second path if there is one, such as IPv6 beside IPv4. If the direct path dies, traffic goes on over that one or
  through the heart, within about a second. With a cable and Wi-Fi, or
  with a mobile network beside, a node uses the other network card for that, without waiting for the system. `"interfacePrefixEmergency": ["wwan"]` in
  `vein.conf` saves such a network card for when nothing else works.
- **What members see of your machine.** A node tells the members of its networks where it can be reached: its address as the
  hearts see it, those that `--advertise` and the router's port mapping add, and its own IPv4 and IPv6 addresses on every
  interface. So other members learn the range of your LAN. A lasting IPv6 address can name the network card. Left out are
  addresses inside Vein networks, IPv6 addresses that start with `fe80`, that are temporary, or that are not ready or on their way
  out, and those on interfaces in `interfacePrefixBlacklist`. If a heart sees a temporary address, members hear of that one all the
  same: it is the way in from outside.
  They also learn which multicast groups its system listens to on the interface of the network, so that a stream goes only to those
  who want it.
- **Networks.** The controller signs the settings and the rules, and a certificate with the keys of each member. Members hold all of
  them, and fetch only what has changed. Each member decides alone whose frames to take. A heart cannot add anyone. A network can also hide its members: then
  each gets the certificates of those that the rules let it talk to, and learns nothing of the others.
  [CERTIFICATES.md](CERTIFICATES.md) says why it is so.
- **The switch.** A member's MAC and IPv6 address follow from its key, so nobody has to flood to find it, and nobody
  can use another member's. ARP is answered locally. Rules run at the sender and again at the receiver.

[SPEC.md](SPEC.md) has the whole protocol.

## On each system

| | the interface | the service | names |
|---|---|---|---|
| **Linux** | TAP | a systemd unit | systemd-resolved |
| **macOS** 15 or later | a pair of `feth` interfaces, joined back to back. No kernel extension | a launchd daemon | `scutil` |
| **Windows** 10 and 11, x86-64 | the signed `tap-windows6` driver of the OpenVPN project, installed as it is | a Windows service | rules for the domain of the network (NRPT) |

Uninstalling takes back what Vein has set up on the machine, and changes nothing else there.

## Limits

### Networks and their controller

- 1024 members in a network where all see all. 16,384 in one that hides its members, as long as each of them sees 1024 others on average. 256 rules.
- One controller per network. While it is off the network keeps working, but nobody can be added or removed. If it breaks, another
  machine goes on from a [copy](CONSOLE.md#start).
- Whoever steals the key of a controller controls its networks. With a handover key, which you make before that and keep elsewhere, another machine takes a
  network over and the members follow: [CONSOLE.md](CONSOLE.md#start). Without one, every machine has to join a new network.
- When a network uses something that the Vein on a machine is too old for, that machine turns the network off and says so, or leaves
  alone the one member it cannot understand. It does not go on with half of the rules.
- The controller tells everyone about a change at once, and repeats it to those who have not said that they have it. Members also ask
  every 60 seconds. A member that cannot reach the controller hears
  of changes from other members. On a network that hides its members it hears of settings, rules and who was put out, and of new members only from the controller. One that reaches none of them either keeps the list it has, for as long as that takes,
  or until the limit that the network sets with `vein net limit`.
- If you join a network, its controller picks the addresses on your interface. A bad one can pick a range you use for
  something else. Join only networks whose controller you trust.
- A stranger who knows a network's id can ask to join. The controller keeps 1024 requests beside as many members as there can be, and then a new one
  replaces the oldest.
- A network that is open to everyone lets strangers in by itself, in one change every three seconds. Those from one IPv4 address or
  IPv6 /56 hold at most a quarter of the places, so whoever has more than four can still fill it. The page and `vein net members` say
  how many were turned away. With `vein net rush NETWORK on` it asks for approval by itself when strangers take half of the free places within
  a day, until you say that it is over. Honest newcomers wait then too, so it is off unless you want it. A stranger that is silent for 30 days loses its place: `vein net strangers` changes that. Whom you allow,
  name or give a note stays.
- The page manages the networks of one controller. It cannot make another machine join or leave: the app and the commands there do that.
  An admin of single networks has all rights in those, and cannot delete them.

### Connections

- A heart sees who talks to whom, when, and how much. It does not see what. [HEARTS.md](HEARTS.md) has all that it learns and keeps.
- Two routers that pick a new port for every connection cannot be opened, unless one of them maps ports when asked. That
  traffic stays on the heart. `vein path NAME` says when this is the reason, and it takes two hearts to know.
- Without UDP all traffic goes through a heart, over TCP. TCP inside TCP is slow when packets get lost.
- A second network card helps only if the system has a default route over it too. On Linux, `rp_filter` must not be 1 for it, or the system
  drops the answers that come in there. With 0 or 2 it takes them. With a VPN that takes all
  traffic of the machine, Vein goes through that and uses no other network card. TCP to a heart, where UDP is
  blocked, goes only where the system sends it.
- One thread moves all the packets of a node. A second one only sets up interfaces.
- The ML-KEM in Vein is our own code, and nobody outside has reviewed it. It passes the test vectors of NIST and agrees with OpenSSL. If it is wrong, a
  session is as safe as WireGuard's without it. It goes when Blood has one.

### In a LAN

- On a LAN with IPv6 alone, nodes find each other only if they have an address there besides the one that starts with `fe80`. Most
  routers give them one.
- On a LAN with the same range as a network, a machine gets no IPv4 address on that network, only the IPv6 one. A machine that
  moves to such a LAN, or away from one, notices within about 35 seconds.
- A game or another program that sends to 255.255.255.255 or to a multicast group and names no interface does not reach the network on its
  own: on Linux and Windows it takes `preferForGames`, and on a Mac it does not work. One that asks at every interface, or sends to the
  range of the network, works everywhere, but the former not on a Mac that passes on packets for others (`net.inet.ip.forwarding=1`).
- A device behind a bridge that announces itself in one UDP packet of more than 1292 bytes may not be found, since the network carries packets
  of 1320 bytes.
- `vein wake` works on LANs with IPv4, and the apps wake only what an administrator of the machine has saved. The packet also goes to other virtual networks of
  the member who is asked. Nobody hears whether a machine really woke.
- [On Android](ANDROID.md#what-does-not) there is one VPN at a time, broadcasts and multicasts of other apps do not reach a network, and a phone that sleeps may not
  be reached.
- The console's own HTTPS is meant for a LAN. On the open internet, put a web server in front.

### Not there yet

- iPhones, for which there is [an app that nobody can install yet](IOS.md), FreeBSD and NAS systems, Intel Macs, and Windows on ARM.
- More than one path at once for the same connection.
- Capabilities in rules, and single sign-on.
- Signed installers.
