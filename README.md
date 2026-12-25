# Vein

Vein joins machines on different networks into one virtual Ethernet switch. Each machine gets an interface, and
the machines see each other as if they were plugged into the same switch, also from behind home routers. Traffic is
encrypted from end to end. It works like ZeroTier, runs on Linux, macOS and Windows, and is written in
[Blood](https://github.com/anomalyco/blood).

> **This is an experiment. Do not trust it with anything that matters.** Blood is a pre-alpha language and its
> cryptography has not been audited. Neither has this program. It may have holes that nobody has looked for.

Coming from ZeroTier? [docs/FROM_ZEROTIER.md](docs/FROM_ZEROTIER.md) has the commands side by side. To try Vein without
installing anything, [docs/TRY.md](docs/TRY.md) runs three machines inside one Linux machine.

## Install

There is nothing to download yet, so build the packages first: see [Build](#build). Each package starts a service that
comes back after a restart.

| | install | remove, and keep the machine's identity | remove everything |
|---|---|---|---|
| Debian 12, Ubuntu 24.04 or later | `sudo apt install ./vein_0.1.0_amd64.deb`, on a desktop with `./vein-app_0.1.0_all.deb` too | `sudo apt remove vein` | `sudo apt purge vein vein-app` |
| Other Linux with systemd | unpack the `.tar.gz`, then `sudo ./install.sh`, on a desktop also `sudo ./install.sh app` | `sudo ./install.sh uninstall` | `sudo ./install.sh purge` |
| macOS 15 or later, Apple silicon | `sudo installer -pkg vein-0.1.0.pkg -target /` | `sudo vein-uninstall` | `sudo vein-uninstall --purge` |
| Windows 10 or 11, x86-64 | unpack the `.zip`, then `powershell -ExecutionPolicy Bypass -File install.ps1` | `uninstall.ps1` | `uninstall.ps1 -Purge` |

On Windows use a PowerShell that you opened with "Run as administrator". `uninstall.ps1` is in `C:\Program Files\Vein`. The
macOS package is not signed, so the Finder refuses to open it. The command above works.

Removing Vein also takes back what it opened in a router that keeps openings forever, if that router answers. If not, it says which ones to
remove by hand. On Debian and Ubuntu this happens at `remove`, since a later `purge` has no program any more: that only lists them.

On a Mac, a Windows PC and a Linux desktop this brings [an app in the tray](docs/APP.md), with which you join and leave networks. On
Linux it is a package of its own, so that servers do without it. Not every Linux desktop shows such icons:
[docs/APP.md](docs/APP.md#linux-desktops-with-and-without-a-tray) says which, and what to do there.

**Update** by installing the new package over the old one, with the same command. The machine keeps its identity, its networks and its settings.
Before that, `vein check FILE` says whether the package is ours, with `vein-release.txt` and `vein-release.txt.sig` of the release beside it. `sudo vein newer`
asks whether there is a newer version, and `sudo vein newer on` has the app in the tray ask once a day. Until you turn that on, nothing
asks, and nothing ever installs itself. Whoever runs a network sees on its page, and with `vein net members`, which members say that they have an older version than the others.

There is a package for Linux on arm64 too. On Windows the processor needs AVX2, which most have had since 2013.

## Set up your first network

Two things are needed. **One container manages the networks,** from a page in the browser. **The app in the tray joins them,** on each
Mac, Windows PC and Linux desktop. Servers join with a command.

**1. Start the container** on a machine that is always on and has Docker.

```sh
packaging/linux/build.sh && packaging/container/build.sh      # makes the image: see Build below
cd packaging/container
echo VEIN_HEART=203.0.113.7:9797 >.env      # the public address of this machine
docker compose up -d
docker compose logs console                 # the password of admin
```

Machines find each other through a **heart**, a node that they can reach from the internet. It introduces them to each other, and passes
on what it cannot read when no direct path opens. ZeroTier calls that a root. There is no company that runs one for you. `VEIN_HEART`
makes the container one, and port 9797 has to be open there for UDP and TCP. If the machine has no public address, leave that line out
and use [a heart on a server of its own](#a-heart-on-a-server-of-its-own). That is also safer, and
[docs/CONSOLE.md](docs/CONSOLE.md#start) says why. On a Mac or on Windows Docker hides from a heart where the others are, so the heart
belongs elsewhere there.

If Vein is installed on the same machine too, because it is to be on your networks itself, the two want the same port. Then add
`VEIN_PORT=9799` to `.env`, and say 9799 in `VEIN_HEART` and in the firewall.

**2. Make a network.** Open `http://localhost:9798`, log in, and give it a name. *Add a machine* then shows the invite: one line that
starts with `vein1/`.

**3. Join from each machine.** Install Vein there. Click its icon in the menu bar or the tray, then *Join a network…*, and paste the
invite. On a server:

```sh
sudo vein join INVITE
```

A service in a container joins with one setting, `VEIN_JOIN`: [docs/CONSOLE.md](docs/CONSOLE.md#a-service-on-a-network) has an example.

**4. Let them in.** Each machine that asks appears on the page, with the name that it says it has. Anybody can say any name, so compare
the address with the one that the machine shows. Click *Allow*, and they can ping each other.

[docs/CONSOLE.md](docs/CONSOLE.md) has everything about the container: HTTPS, more users, a copy of its keys, and a page of your own.
[docs/APP.md](docs/APP.md) has the app. `vein help` lists all commands, which can do the same without either: `vein net new`
makes a network, and `vein net invite` prints its invite.

### A heart on a server of its own

Take a small server with a public address, install Vein there, and open port 9797 for UDP and TCP. Make an artery, which is a signed list
of your hearts, like a moon in ZeroTier:

```sh
sudo -i
vein artery init 203.0.113.7:9797
vein artery sign artery.json
mv *.artery /var/lib/vein/arteries.d/
vein graft $(vein id | awk '/^address/ {print $2}')
```

`vein artery sign` prints the command that tells another node about the artery. Run it once in the container, and all invites have it:

```sh
docker compose exec node vein graft ID KEY@203.0.113.7:9797
```

Copy `artery.json` to a safe place and delete it on the server: it holds the key that can change the artery.

## More you can do

**What a network may do to your machine** is up to you. It may set addresses and routes in private ranges, and nothing
else until you allow it, in the menu of the app or with `vein set NETWORK allowDefault=1`, `allowGlobal=1` or `allowDNS=1`. It never gets your own LAN, your
router or your name servers.

**Reach a whole LAN** through one member: `vein net route NETWORK add 192.168.7.0/24 via IP`, with the address that this member has in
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
forwarding, and lets devices there find yours and be found: [docs/BRIDGE.md](docs/BRIDGE.md) has every step. Machines
on the LAN keep their MTU of 1500. All members need a Vein that can carry that, and `vein status` says when frames were too long. Between two
LANs, TCP is about a quarter faster if their machines have an MTU of 1320, which a DHCP server can hand out (option 26).

**Games and other programs that look around** find each other between members, as on one LAN, and also machines behind a bridge. Printers
and media servers announce themselves by mDNS (Bonjour) and SSDP, which works without any setting. Many games send to 255.255.255.255
instead, and name no interface. Windows and Linux pass that only to the network that comes first, which is your LAN. If a game does not list
the others, say on the machine that looks for them that the Vein network comes first:

```sh
vein set NETWORK preferForGames=1
```

On Windows it is in the menu of the app, too. One network at a time can have it. While it is on, such programs do not find what is on your
own LAN, so turn it off when you are done. On a Mac it does not work. A game that lets you type an address needs none of this.

**Send all traffic through a member:** `vein net route NETWORK add 0.0.0.0/0 via IP`, and `allowDefault=1` where you want it. The member
needs the same three things.

**Wake a machine that sleeps,** such as the desktop at home. Somebody on its LAN has to be awake, such as a server or a small computer that is
always on:

```sh
vein set NETWORK allowWake=1            # once, on the machine that is always on
vein wake save desktop 02:11:22:33:44:55
vein wake desktop via MEMBER            # the name of the machine that is always on, or its address on the network
```

It takes the MAC address of the desktop's real network card, and that waking is turned on in the desktop itself:
[docs/BRIDGE.md](docs/BRIDGE.md#wake-a-machine) says where. Behind a member who bridges, `vein wake desktop` is enough.

**Names:** a machine called `nas` in the network `home` is `nas.home.internal`, on each machine with `vein set NETWORK allowDNS=1`.
Nobody has to run a name server: each node answers its own machine from the signed list of members. `vein net dns NETWORK home.example` takes
another domain, and `vein net dns NETWORK home.example 10.77.0.1` a name server of your own. Small and capital letters are the same, accents
go, and everything but letters and digits becomes a `-`: `Ana's Büro PC` is `anas-buro-pc`. No two members can have the same name then.

**Another range**, when two networks have the same one or a /24 is full: `vein net subnet NETWORK 10.9.0.0/16` shows what would change,
and prints the command that does it. Every member keeps the last part of its address, and gets the new one within seconds. IPv6
addresses stay, so nothing that uses those is interrupted. Routes, name servers and rules that name members follow them. If one
names something that Vein cannot place, nothing changes and it says what to do first.

**Rules** for everybody, checked at both ends. Write them to a file and load it with `vein net rules NETWORK FILE`:

```
drop tcp dport 23
```

**Settings of a node** are in `vein.conf` in its state directory: the port, a port forward you made by hand, interfaces to
stay away from, and those to use only in emergencies. [docs/PARITY.md](docs/PARITY.md) has every one. A heart behind port forwarding needs this, and so does a
machine that shares a router with its heart, because the heart cannot tell anyone how such a machine looks from outside:

```json
{ "advertise": ["203.0.113.7:9797"] }
```

**What your machine says about itself.** With a request to join, whoever runs the network gets the first part of its host name, its
system and its version of Vein, and which newer settings of a network it can read. Hearts and other members do not. `"machineName"` in `vein.conf` puts another name in its place, and an
empty one sends none of the three:

```json
{ "machineName": "" }
```

If a route of the network leads through your machine, whoever runs the network also hears whether its system forwards packets, so that
they see why a route does not work. `"reports": false` turns that off.

A network can also ask its members whom they talk to and how they reach them: directly or through a heart, why, how fast, and how much gets lost. It is off
unless whoever runs the network turns it on, with `vein net links NETWORK on` or on the page. `vein networks` tells you when a network
asks. `"reportLinks": false` keeps your machine out of it, and so does `"reports": false`.

**When a connection is slow or missing,** `vein path NAME` says why in one sentence, what would help, and where it looked for a direct path.
It says so when the reason is not known: whether a router changes ports, for one, shows only with two hearts. `vein networks` lists
the routes that this machine does not use, and why it dropped frames.

**Where UDP is blocked,** a node reaches its hearts over TCP. That works best if the heart also listens on port 443:

```json
{ "tcpPorts": [443] }
```

**Your own hearts come first.** A node uses those of its arteries before those of the aorta, also when they are farther away. With this it uses
no others at all:

```json
{ "ownHeartsOnly": true }
```

[docs/ARTERIES.md](docs/ARTERIES.md#your-own-hearts-first) says what that costs.

**Run a heart for many.** `vein status` there says how full it is and what it passed on, `{ "maxClients": 10000 }` makes room for more than 4096 machines, and
`vein block 203.0.113.0/24` turns somebody away at once: [docs/ARTERIES.md](docs/ARTERIES.md#a-heart-for-many).

**Replace or add a heart.** Edit `artery.json`, sign it again and give the new file to one heart. The other machines get it by
themselves. [docs/ARTERIES.md](docs/ARTERIES.md) explains hearts, arteries and aortas.

`vein help` lists every command. `--json` gives output for scripts. The state directory is `/var/lib/vein` on Linux,
`/Library/Application Support/Vein` on macOS and `C:\ProgramData\Vein` on Windows. Keep a copy of the controller's:
without it nobody can change the network any more.

### The local API

A running node answers HTTP on `127.0.0.1`, on the port it uses for UDP. The commands use it, and so can you:

```sh
curl -H "X-Vein-Auth: $(cat /var/lib/vein/authtoken.secret)" http://127.0.0.1:9797/network
```

[docs/API.md](docs/API.md) describes it, and [docs/PARITY.md](docs/PARITY.md) lists the paths. Most names in the JSON are ZeroTier's where they mean
the same. Hearts, arteries and the aorta have Vein's names.

## Build

You need [Blood](https://github.com/anomalyco/blood/releases), 0.0.19 or later, and Clang 16 or later. Blood fetches the version that
`workspace.blood` pins by itself. Each script says at its top what else it needs.

```sh
blood pkg fetch
packaging/linux/build.sh        # on Linux, or anywhere with Docker
packaging/container/build.sh    # the image of the container, after the line above
packaging/macos/build.sh        # on a Mac, with the command line tools of Xcode
packaging/windows/build.sh      # anywhere with Docker and Python, and with the libraries of the Windows SDK
```

The packages land in `out/`. For the program alone, `blood build veind.main -o vein`. `vein up` runs it in the foreground.

## How it works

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

- **Identity.** A node is a pair of keys. Its address is a hash of them.
- **Sessions.** Two nodes make a session with the WireGuard handshake and packet format. Keys change every two
  minutes, and old ones are wiped.
- **Paths.** The first packets go through a heart. Meanwhile both nodes learn how the internet sees them and send
  probes to each other. That opens their routers, and traffic moves to the direct path. The very first probes are
  made to die on the way: a Linux gateway without a firewall would give the port away to a probe that comes too early. If
  no heart answers, a node looks for the others where it last reached them, also after a restart. While
  two members talk, each keeps a second path if there is one, such as IPv6 beside IPv4. If the direct path dies, traffic goes on over that one or
  through the heart, within about a second. With a cable and Wi-Fi, or
  with a mobile card beside, a node uses the other network card for that, without waiting for the system. `"interfacePrefixEmergency": ["wwan"]` in
  `vein.conf` saves such a card for when nothing else works.
- **What members see of your machine.** A node tells the members of its networks where it can be reached: its address as the
  hearts see it, those that `--advertise` and the router's port mapping add, and its own IPv4 and IPv6 addresses on every
  interface. So other members learn the range of your LAN. A lasting IPv6 address can name the network card. Left out are
  addresses inside Vein networks, IPv6 addresses that start with `fe80`, that are temporary, or that are not ready or on their way
  out, and those on interfaces in `interfacePrefixBlacklist`. If a heart sees a temporary address, members hear of that one all the
  same: it is the way in from outside.
  They also learn which multicast groups its system listens to on the interface of the network, so that a stream goes only to those
  who want it.
- **Networks.** The controller signs the settings and the rules, and a certificate with the keys of each member. Members hold all of
  them, and fetch only what has changed. Each member decides alone whose frames to take. A heart cannot add anyone.
- **The switch.** A member's MAC and IPv6 address follow from its key, so nobody has to flood to find it, and nobody
  can use another member's. ARP is answered locally. Rules run at the sender and again at the receiver.

[docs/SPEC.md](docs/SPEC.md) has the whole protocol.

The code in `core/` does no I/O. Packets and the time go in, packets come out. `node/` is the program around it, with what each
system needs in files of its own.

## How it is tested

- `tools/test.sh` runs the unit tests. Expected values come from RFCs, from Python programs in
  `lab/vectors/`, or from slow and simple models of the same thing.
- `core/sim.blood` is a made-up internet with latency and six kinds of routers. It is deterministic, so a failure
  can be repeated. Tests join nodes across every pair of routers, and throw random and damaged packets at them.
- `lab/` builds small internets from Linux network namespaces and runs the real program in them. `lab/basic.sh`
  joins two machines behind two routers. `lab/symmetric.sh` uses routers that cannot be opened, and has
  the controller hear which pairs are direct and why the others are not. `lab/bridge.sh`
  brings a whole LAN in, with DHCP, `lab/long.sh` joins two LANs with frames of full size, and
  `lab/groups.sh` has multicast that only some listen to. `lab/secrecy.sh` captures the traffic and looks for what should not be there.
  `lab/hostile.sh` plays a dishonest member. `lab/cli.sh` tries every command and its errors, kills nodes in the
  middle of changes, fills the disk, deletes interfaces, and misuses the local API. `lab/tcp.sh` blocks UDP and
  allows it again, and `lab/map.sh` has routers that map ports, some that keep them open forever, one that lies, and
  miniupnpd. `lab/tolls.sh` floods a heart, and `lab/crowd.sh` joins an open network 2000 times from one machine.
  `lab/quiet.sh` looks for clients in the log and on the disk of their heart.
  `lab/range.sh` has a network with the range of a LAN, and `lab/homes.sh` two homes with the same range.
  `lab/dual.sh` mixes machines that have IPv4, IPv6 or both. `lab/lan6.sh` has a LAN without IPv4, and `lab/both.sh` LANs with
  both, one of which dies. `lab/subnet.sh` moves a network to other ranges while its members ping each other. `lab/names.sh` finds
  members by name without a name server. `lab/discover.sh` has a game with a LAN list, mDNS, SSDP and a printer made of software, between
  members and through a bridge. `lab/wake.sh` wakes network cards of machines that are off. `lab/uplinks.sh` has machines with two
  ways to the internet, one of which dies. `lab/own.sh` has a heart of one's own that is farther away than the common one, and a machine
  that must not send that one a single packet. In `lab/fresh.sh` nobody has a heart of their own, and a network and its invite take no settings.
  In `lab/alone.sh` no heart is left and two machines start again, and in `lab/moved.sh` the only heart moves while one machine is off.
  `lab/mlkem.sh` compares our ML-KEM with that of OpenSSL, and follows its secrets through the compiled program with valgrind.
  `lab/all.sh` runs thirty-six of them side by side.
- `lab/many.sh` plays 10,000 idle machines and measures what they cost their heart. [docs/ARTERIES.md](docs/ARTERIES.md#a-heart-for-many) has the numbers.
- `lab/wireguard.sh` lets the Linux kernel's WireGuard talk to our sessions, in both directions.
- `tools/page_test.mjs` clicks through the page in a headless browser, with a real console, the node it controls and another one that
  joins. It needs Node.js 22 and Chromium.
- `tools/release_test.sh` signs a release that is made up and tries to have it sign what it should not. `tools/newer_test.mjs` has a node hear of a
  newer version from a server of its own, which looks at every byte of the question and gives old, false and endless answers.
- `tools/user_test.mjs` joins, changes and leaves networks as the app does, with the token of a user, and takes that away again.
- `tools/console_test.mjs` runs a real node and real consoles, and treats them as browsers and attackers would: logins, other
  sites, slow and idle connections, paths that lead out of a directory. Build `out/vein` first, then run
  `node tools/console_test.mjs`. It needs Node.js 22 and takes half a minute.
- `packaging/container/test.sh` builds the container image, logs in with the password from the log, joins a second container to a
  network, has others join by themselves and looks at their log and health in each state, restarts everything, and looks at what the console may do.
- `packaging/linux/test.sh` installs, upgrades, kills, reboots and purges the Linux packages in a container
  that runs systemd, and looks for what is left behind.
- `app/macos/test.sh`, `app/windows/test.sh` and `app/linux/test.sh` use the apps in the tray as a person does. The first one runs on a
  Mac, the second in Wine, and the third on Debian, Ubuntu and Fedora in containers. The apps for macOS and Linux and the one for
  Windows have joined real nodes there, but nobody has used the Windows one on a real Windows yet.
- `packaging/linux/app/test.sh` installs, upgrades and removes the Linux app.
- `packaging/linux/apt_test.sh` makes an apt repository, installs Vein from it, updates it, and has apt refuse repositories and packages that somebody
  changed.
- `tools/repeat.sh` builds the packages twice, in two places and at two times, and says whether they are the same.
- `tools/mixed.sh` runs the last release and the new version on one network, and updates one machine after the other. Until there is a release it needs two
  commits: `tools/mixed.sh OLD NEW`.
- `tools/compare.sh OLD NEW` measures two versions in turns, directly, through a heart and over TCP, and says which differences are more than
  chance. It runs before each release. `docs/SPEED.md` has how fast Vein is, and where the time goes.
- `tools/mutate.py` breaks the code on purpose, one small change at a time, and checks that a test notices.
  [docs/MUTATIONS.md](docs/MUTATIONS.md) has the result.
- By hand, Linux, macOS and Windows machines shared one network, installed from the packages, between a home network and a
  rented server somewhere else. What went wrong became tests, and a sixth kind of router in the simulator.

`web/index.html` is the same engine in a web page, on the made-up internet. Open it in a browser.

To run the labs, build with `lab/build.sh`, then run a script as root. They need iptables, iperf3, arping and
python3 as well. On a Mac, `lab/docker.sh` does all of that in a container.

- `tools/fuzz.sh` throws random input at a node, with seeds that nobody has tried.
- `packaging/windows/test.ps1` installs, uses, upgrades and removes the Windows package on a real Windows. It wants a machine that you can
  throw away.

GitHub runs nearly all of this for every pull request: `.github/workflows/build.yml` has the list. The labs with the kernel's WireGuard
are not among them, nor is the app in the tray on a real Windows. It leaves out changes to nothing but the site and documents that no
package has, and does not test files on `main` again that have just passed in a pull request.

All of this is testing by its authors. It is not an audit. [docs/THREATS.md](docs/THREATS.md) says what Vein is meant to withstand, and
[SECURITY.md](SECURITY.md) where to report a hole.

## How it differs from ZeroTier

The idea is ZeroTier's: servers that introduce nodes, controllers that decide membership, an Ethernet switch on top,
rules on both ends, and your own servers beside or instead of the common ones. ZeroTier's roots, moons and planet are hearts,
arteries and the aorta here.

What is different:

- Sessions are WireGuard's, so a key that leaks later does not open old traffic. ZeroTier 1.x does not promise that.
- Addresses have 80 bits instead of 40.
- There are no public hearts, and no company runs a controller for you. You run both yourself.
- Every member has the certificates of all others, and not only its own. So it knows who has which address without asking anybody, and
  somebody who is put out is out as soon as the others hear of it. [docs/CERTIFICATES.md](docs/CERTIFICATES.md) says why.
- The page to manage networks is yours, in a container. ZeroTier's is a website of the company, or a program from others.

What ZeroTier has and this does not:

- Years of use by many people.
- Phones, FreeBSD and NAS systems, Intel Macs, and Windows on ARM.
- Using more than one path at once.
- Tags and capabilities in rules, and single sign-on.
- Signed installers.

## Limits

- 1024 members and 256 rules in a network.
- One controller per network, with no spare. While it is off the network keeps working, but nobody can be added or
  removed.
- When a network uses something that the Vein on a machine is too old for, that machine turns the network off and says so, or leaves
  alone the one member it cannot understand. It does not go on with half of the rules.
- The controller tells everyone about a change at once, and repeats it to those who do not react. Members also ask
  every 60 seconds. A member that cannot reach the controller keeps the
  list it has, for as long as that takes.
- If you join a network, its controller picks the addresses on your interface. A bad one can pick a range you use for
  something else. Join only networks whose controller you trust.
- A stranger who knows a network's id can ask to join. The controller keeps 2048 requests, and then a new one
  replaces the oldest.
- A network that is open to everyone lets strangers in by itself, in one change every three seconds. Those from one IPv4 address or
  IPv6 /56 hold at most a quarter of the places, so whoever has more than four can still fill it. The page and `vein net members` say
  how many were turned away. With `vein net rush NETWORK on` it asks for approval by itself when strangers take half of the free places within
  a day, until you say that it is over. Honest newcomers wait then too, so it is off unless you want it. A stranger that is silent for 30 days loses its place: `vein net strangers` changes that. Whom you allow,
  name or give a note stays. Networks made before this version keep everybody until you say otherwise, and whoever was in one by then
  does not count as a stranger.
- A heart sees who talks to whom, when, and how much. It does not see what. [docs/HEARTS.md](docs/HEARTS.md) has all that it learns and keeps.
- Two routers that pick a new port for every connection cannot be opened, unless one of them maps ports when asked. That
  traffic stays on the heart. `vein path NAME` says when this is the reason, and it takes two hearts to know.
- Without UDP all traffic goes through a heart, over TCP. TCP inside TCP is slow when packets get lost.
- On a LAN with IPv6 alone, nodes find each other only if they have an address there besides the one that starts with `fe80`. Most
  routers give them one.
- On a LAN with the same range as a network, a machine gets no IPv4 address on that network, only the IPv6 one. A machine that
  moves to such a LAN, or away from one, notices within about 35 seconds.
- A game or another program that sends to 255.255.255.255 or to a multicast group and names no interface does not reach the network on its
  own: on Linux and Windows it takes `preferForGames`, and on a Mac it does not work. One that asks at every interface, or sends to the
  range of the network, works everywhere.
- Finding devices through a bridge is tested in a lab on Linux, with a printer, media servers and a game made of software. On a real Windows
  PC, broadcasts, multicasts, and Windows' own search by mDNS and SSDP found another member. Not tried yet: a real printer through a
  bridge, a real game between two homes, and any of this on a Mac.
- A device behind a bridge that announces itself in one UDP packet of more than 1292 bytes may not be found, since the network carries packets
  of 1320 bytes.
- `vein wake` is tested with network cards made of software, and a real Windows PC sent the packet on its LAN. Nobody has woken a real machine
  that slept yet. It works on LANs with IPv4, and has no button in the apps or on the page. The packet also goes to other virtual networks of
  the member who is asked. Nobody hears whether a machine really woke.
- A second network card helps only if the system has a default route over it too. On Linux, `rp_filter` must not be 1 for it, or the system
  drops the answers that come in there. With 0 or 2 it takes them. With a VPN that takes all
  traffic of the machine, Vein goes through that and uses no other card. TCP to a heart, where UDP is
  blocked, goes only where the system sends it.
- One thread moves all the packets of a node. A second one only sets up interfaces.
- The page manages the networks of one controller. It cannot make another machine join or leave: the app and the commands there do that.
  An admin of single networks has all rights in those, and cannot delete them.
- The console's own HTTPS is young code that nobody has audited. On the open internet, put a web server in front.

## License

MIT, see [LICENSE](LICENSE). [THIRD-PARTY.md](THIRD-PARTY.md) has what others made and the licenses of that. The Windows package comes with
a driver of the OpenVPN project under the GPL, unchanged and with its source. Vein is not linked with it.
