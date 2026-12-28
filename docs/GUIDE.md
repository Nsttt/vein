# What you can do with a network

You have a network and your machines are on it. This is what else there is. In the commands, NETWORK is the ID of a network, and for `vein net`
on the controller its name will do too. MEMBER is one of its machines, and IP is an address in it.

## What a network may do to your machine

That is up to you. It may set addresses and routes in private ranges, and nothing
else until you allow it, in the menu of the app or with `vein set NETWORK allowDefault=1`, `allowGlobal=1` or `allowDNS=1`. It never gets your own LAN, your
router or your name servers.

## Reach a whole LAN

One member can lead to it: `vein net route NETWORK add 192.168.7.0/24 via IP`, with the address that this member has in
the network. It takes three things on that side, and Vein does none of them for you:

1. The system of that member has to forward packets, for IPv4 and IPv6 each. Where it does not, `vein status` on that machine says so,
   and so do its app and its page. Whoever runs the network sees it beside the route on their page:

   | | IPv4 | IPv6 | To keep it |
   |---|---|---|---|
   | Linux | `sudo sysctl -w net.ipv4.ip_forward=1` | `sudo sysctl -w net.ipv6.conf.all.forwarding=1` | Put `net.ipv4.ip_forward=1` and the like in `/etc/sysctl.d/99-forward.conf` |
   | macOS | `sudo sysctl -w net.inet.ip.forwarding=1` | `sudo sysctl -w net.inet6.ip6.forwarding=1` | Put `net.inet.ip.forwarding=1` and the like in `/etc/sysctl.conf` |
   | Windows, in PowerShell as administrator | `Set-NetIPInterface -AddressFamily IPv4 -Forwarding Enabled` | `Set-NetIPInterface -AddressFamily IPv6 -Forwarding Enabled` | Windows should keep it. If not, `vein status` says so again |

   A Linux machine that forwards IPv6 no longer listens to its own router, unless you also set `net.ipv6.conf.eth0.accept_ra=2` for the
   interface that leads there.
2. The answers need a way back. Either the router of that LAN gets a route to the subnet of the network, through the member's address in
   the LAN. Or the member translates addresses, on Linux with
   `iptables -t nat -A POSTROUTING -s 10.77.0.0/24 -o eth0 -j MASQUERADE`.
3. The firewall of that member has to let the packets through. On Linux, ufw and Docker may both stop them.

Vein cannot see the last two. To put a LAN on the switch itself, let a member bridge: `vein net bridge NETWORK MEMBER on`. That needs no
forwarding, and lets devices there find yours and be found: [BRIDGE.md](BRIDGE.md) has every step. Machines
on the LAN keep their MTU of 1500. All members need a Vein that can carry that, and `vein status` says when frames were too long. Between two
LANs, TCP is about a quarter faster if their machines have an MTU of 1320, which a DHCP server can hand out (option 26).

## Games and other programs that look around

They find each other between members, as on one LAN, and also machines behind a bridge. Printers
and media servers announce themselves by mDNS (Bonjour) and SSDP, which works without any setting. Many games send to 255.255.255.255
instead, and name no interface. Windows and Linux pass that only to the network that comes first, which is your LAN. If a game does not list
the others, say on the machine that looks for them that the Vein network comes first:

```sh
vein set NETWORK preferForGames=1
```

On Windows it is in the menu of the app, too. One network at a time can have it. While it is on, such programs do not find what is on your
own LAN, so turn it off when you are done. On a Mac it does not work, but a game that asks at every network finds
the others there too, once you have allowed it the local network when macOS asks. A game that lets you type an address needs none of this.

## Send all traffic through a member

`vein net route NETWORK add 0.0.0.0/0 via IP`, and `allowDefault=1` where you want it. The member
needs the same three things as for [a whole LAN](#reach-a-whole-lan).

That is IPv4 alone. **A machine that also has IPv6 goes on using that directly,** past the member, until you add the other half:
`vein net route NETWORK add ::/0 via IP6`, with the member's IPv6 address in the network. The member then needs to forward IPv6, and to let it
through its firewall. It also has to translate addresses, on Linux with
`ip6tables -t nat -A POSTROUTING -s NETWORK_IPV6_RANGE -o eth0 -j MASQUERADE`. A route on the router is not enough here: the IPv6 addresses of
a network are private, so nothing on the internet can answer them. The range is the /48 that the addresses of all members begin with.

**What does not go through the member** is your own LAN, and so a name server in it. If your machine asks your router for names, as in most
homes, the router still sees which ones you look up, and asks for them over your own line. The route to a name
server on the internet does lead through the member, but Vein does not promise that your system takes it: some ask a name server over the network
card that it was set for. A DNS leak test shows where your questions come out.

## Wake a machine that sleeps

The desktop at home, for example. Another member on its LAN has to be awake, such as a server or a small computer that is
always on:

```sh
vein set NETWORK allowWake=1            # once, on the machine that is always on
vein wake save desktop 02:11:22:33:44:55 via MEMBER   # the name of the machine that is always on, or its address on the network
vein wake desktop
```

It takes the MAC address of the desktop's real network card, and that waking is turned on in the desktop itself:
[BRIDGE.md](BRIDGE.md#wake-a-machine) says where. Behind a member who bridges, `vein wake desktop` is enough.

## Names

A machine called `nas` in the network `home` is `nas.home.internal`, on each machine with `vein set NETWORK allowDNS=1`.
Nobody has to run a name server: each node answers its own machine from the signed list of members. `vein net dns NETWORK home.example` takes
another domain, and `vein net dns NETWORK home.example 10.77.0.1` a name server of your own. Small and capital letters are the same, accents
go, and everything but letters and digits becomes a `-`: `Ana's Büro PC` is `anas-buro-pc`. No two members can have the same name then.

## Move a network to another range

When two networks have the same range, or a /24 is full: `vein net subnet NETWORK 10.9.0.0/16` shows what would change,
and prints the command that does it. Every member keeps the last part of its address, and gets the new one within seconds. IPv6
addresses stay, so nothing that uses those is interrupted. Routes, name servers and rules that name members follow them. If one
names something that Vein cannot place, nothing changes and it says what to do first.

## Rules

They are for everybody, and are checked at both ends. Write them to a file and load it with `vein net rules NETWORK FILE`:

```
drop tcp dport 23
```

The first rule that fits decides, and what fits none passes. End the list with a bare `drop`, and it is the other way round: only what a rule allows
passes. Such a network is **closed**, and `vein net new NAME SUBNET closed` makes one that is so from the start. Answers find their way back by themselves, over TCP
and UDP and for pings, and so do large packets in pieces. Machines still find each other:

```
accept tcp from @laptops to @servers dport 443
accept icmp from @laptops to @servers
accept icmp6 from @laptops to @servers
drop
```

`icmp` is a ping over IPv4 and `icmp6` one over IPv6, and names lead to the IPv6 address first.

`@laptops` is a **group**. `vein net groups NETWORK add laptops` makes it, and `vein net group NETWORK MEMBER laptops` puts a machine into it, so a new laptop needs no
new rule. `@none` stands for all machines that are in no group. A group is about the machine that sends or gets something, whatever
address it uses, so nobody gets more rights by taking the address of somebody else. What is behind a bridge counts as the bridge. Ranges
such as `from 10.77.0.5` work as well.

`vein net test NETWORK laptop nas tcp 22` says whether the laptop may reach port 22 of the NAS, and which rule decides. The page of the
console has all of this too.

## Hide machines from each other

A network can **hide** its members. Then a machine sees only those that the rules let it talk to, or that may talk to it. Of all others it learns no name, no key and no IP address, and not even that they are there. A
network that is closed from the start does this by itself. For any other, `vein net hide NETWORK on` turns it on.

Everybody on the network can still read its rules, with the names of the groups and every IP address in them. So name groups in rules, and not single machines.

Such a network can also be larger: it can have 16,384 members and not 1024, as long as each of them sees 1024 others on average.

The rules decide, so there is nothing else to set. `vein net sees NETWORK laptop` says whom the laptop sees, and by which rule. Look there when you have changed the rules: one that names nobody, such as `accept icmp`, lets
everybody reach everybody, and then everybody sees everybody.

Two things are different on such a network:

- **New machines need the controller.** While it is off, members still tell each other of new settings and rules, and of who was put out. But only the controller can introduce a new machine to the others, or one that has got
  other rights.
- **Not every machine can take the network over.** For that it needs the whole list of members. `vein net whole NETWORK MEMBER on` gives it to one. Do that before the controller is lost, or keep [copies](CONSOLE.md#start).

## Update

Install the new package over the old one, with the same command. The machine keeps its identity, its networks and its settings. Before that,
`vein check FILE` says whether the package is ours, with `vein-release.txt` and `vein-release.txt.sig` of the release beside it.

`sudo vein newer` asks whether there is a newer version, and `sudo vein newer on` has the app in the tray ask once a day. Until you turn that on,
nothing asks, and nothing ever installs itself. Whoever runs a network sees on its page, and with `vein net members`, which members say that they have an
older version than the others.

## Settings of a node

They are in `vein.conf` in its state directory: the port, a port forward you made by hand, interfaces to
stay away from, and those to use only in emergencies. [COMMANDS.md](COMMANDS.md#veinconf) has every one. A heart behind port forwarding needs this, and so does a
machine that shares a router with its heart, because the heart cannot tell anyone how such a machine looks from outside:

```json
{ "advertise": ["203.0.113.7:9797"] }
```

## What your machine says about itself

With a request to join, whoever runs the network gets the first part of its host name, its
system, its version of Vein, and which newer settings of a network it can read. Hearts and other members do not. `"machineName"` in `vein.conf` puts another name in its place, and an
empty one sends no name, no system and no version:

```json
{ "machineName": "" }
```

If a route of the network leads through your machine, whoever runs the network also hears whether its system forwards packets, so that
they see why a route does not work. `"reports": false` turns that off.

A network can also ask its members whom they talk to and how they reach them: directly or through a heart, why, how fast, and how much gets lost. It is off
unless whoever runs the network turns it on, with `vein net links NETWORK on` or on the page. `vein networks` tells you when a network
asks. `"reportLinks": false` keeps your machine out of it, and so does `"reports": false`.

## When a connection is slow or missing

`vein path NAME` says why in one sentence, what would help, and where it looked for a direct path.
It says so when the reason is not known: whether a router changes ports, for one, shows only with two hearts. `vein networks` lists
the routes that this machine does not use, and why it dropped frames.

## Where UDP is blocked

A node reaches its hearts over TCP. That works best if the heart also listens on port 443:

```json
{ "tcpPorts": [443] }
```

## Your own hearts come first

A node uses those of its arteries before those of the aorta, also when they are farther away. With this it uses
no others at all:

```json
{ "ownHeartsOnly": true }
```

[ARTERIES.md](ARTERIES.md#your-own-hearts-first) says what that costs.

## Run a heart for many

`vein status` there says how full it is and what it passed on, `{ "maxClients": 10000 }` makes room for more than 4096 machines, and
`vein block 203.0.113.0/24` turns somebody away at once: [ARTERIES.md](ARTERIES.md#a-heart-for-many).

## Replace or add a heart

Put `artery.json` and `artery-next.json` side by side, edit the first, and sign it again. That makes a new `artery-next.json` for the time after, to
keep apart again. Give the signed file to one heart. The other machines get it by
themselves. [ARTERIES.md](ARTERIES.md) explains hearts, arteries and aortas.

## Commands and files

`vein help` lists every command, and [COMMANDS.md](COMMANDS.md) explains them. `--json` gives output for scripts. The state directory is `/var/lib/vein` on Linux,
`/Library/Application Support/Vein` on macOS and `C:\ProgramData\Vein` on Windows. Have a controller make encrypted copies of itself,
with `vein copy`, or nobody can change its networks any more when its disk breaks: [CONSOLE.md](CONSOLE.md#start).
