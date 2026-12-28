# Vein

**One private network for all your machines, wherever they are.**

Vein joins computers, servers and whole home networks into one virtual Ethernet switch. Each machine gets an interface, and they see each other
as if they were plugged into the same switch, also from behind home routers. Traffic is encrypted from end to end and takes the direct way
where there is one. There is no account to sign up for, and you alone decide who is in your network. Machines find each other through a common server that
cannot read what they send, or through [one of your own](#a-heart-on-a-server-of-its-own).

It runs on Linux, macOS and Windows, and [as an app on Android](docs/ANDROID.md).

- **Direct connections.** Machines find each other through routers and firewalls. When no direct path opens, a server passes the
  traffic on and cannot read it. That is the common one, or yours.
- **A real Ethernet network.** Broadcasts and multicasts work, so games, printers and media servers find each other. One machine can bring in a
  whole LAN.
- **Encrypted with WireGuard's handshake.** Keys change every two minutes, and old ones are wiped.
- **Made for the time of quantum computers.** What you say today is meant to stay closed to somebody who records it now and has a quantum
  computer later, and nobody with one is meant to pose as your machines or your network. [Security](#security) says what that does not cover.
- **An app and a web page.** People join from the menu bar or the tray. You manage networks from a page in a container of your own.
- **Names without a name server.** The machine `nas` in the network `home` is `nas.home.internal`.
- **Rules, routes and exits.** Decide what may pass, reach a LAN through one member, or send all traffic through it.
- **Made to be scripted.** Commands that list something have `--json`, and a [local API](docs/API.md) manages networks and members on a running node.

[Install](#install) · [Your first network](#set-up-your-first-network) · [Documentation](#documentation) · [Security](#security)

## Install

Each [release](https://github.com/Nsttt/vein/releases) has the packages, and you can [build them](#build) with one command for each system. Each package starts a
service that comes back after a restart.

| | install | remove, and keep the machine's identity | remove everything |
|---|---|---|---|
| Debian 12, Ubuntu 24.04 or later | `sudo apt install ./vein_VERSION_amd64.deb`, on a desktop with `./vein-app_VERSION_all.deb` too | `sudo apt remove vein` | `sudo apt purge vein vein-app` |
| Other Linux with systemd | unpack the `.tar.gz`, then `sudo ./install.sh`, on a desktop also `sudo ./install.sh app` | `sudo ./install.sh uninstall` | `sudo ./install.sh purge` |
| macOS 15 or later, Apple silicon | `sudo installer -pkg vein-VERSION.pkg -target /` | `sudo vein-uninstall` | `sudo vein-uninstall --purge` |
| Windows 10 or 11, x86-64 | unpack the `.zip`, then `powershell -ExecutionPolicy Bypass -File install.ps1` | `uninstall.ps1` | `uninstall.ps1 -Purge` |

On Windows use a PowerShell that you opened with "Run as administrator". `uninstall.ps1` is in `C:\Program Files\Vein`. The
macOS package is not signed, so the Finder refuses to open it. The command above works.

Removing Vein also takes back what it opened in a router that keeps openings forever, if that router answers. If not, it says which ones to
remove by hand. On Debian and Ubuntu this happens at `remove`, since a later `purge` has no program any more: that only lists them.

On a Mac, a Windows PC and a Linux desktop this brings [an app in the tray](docs/APP.md), with which you join and leave networks. On
Linux it is a package of its own, so that servers do without it. Not every Linux desktop shows such icons:
[docs/APP.md](docs/APP.md#linux-desktops-with-and-without-a-tray) says which, and what to do there.

To update, install the new package over the old one with the same command. The machine keeps its identity, its networks and its settings.
[docs/GUIDE.md](docs/GUIDE.md#update) says how to check a package and how to hear of a new one.

There is a package for Linux on arm64 too. On Windows the processor needs AVX2, which most have had since 2013.

## Set up your first network

Two things are needed. **One container manages the networks,** from a page in the browser. **The app in the tray joins them,** on each
Mac, Windows PC and Linux desktop. Servers join with a command.

The container is optional. [Commands](#without-the-container) do the same, on any machine with Vein. While it is off, your machines go on reaching each other, also after a restart. Only
changes wait until it is back, such as letting somebody in.

**1. Start the container** on a machine that is always on and has Docker.

```sh
packaging/linux/build.sh && packaging/container/build.sh      # makes the image: see Build below
cd packaging/container
docker compose up -d
docker compose logs console                 # the password of admin
```

Machines find each other through a **heart**, a node that they can reach from the internet. It introduces them to each other, and passes
on what it cannot read when no direct path opens. **There is a common one, and Vein uses it by itself,** so there is nothing to set up. Whoever runs it sees the
addresses of your machines and which of them talk to each other, and [docs/HEARTS.md](docs/HEARTS.md) has all of that. If you would rather have that to yourself, use
[a heart of your own](#a-heart-on-a-server-of-its-own).

If Vein is installed on the same machine too, because it is to be on your networks itself, the two want the same port. Then put
`VEIN_PORT=9799` into a file `.env` beside `compose.yaml`.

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
makes a network, and `vein net invite` prints its invite. `vein net invite NETWORK once` prints one that lets a machine in by itself.
`vein net until NETWORK MEMBER 7d` makes a member a guest, who is off the network after a week.

### Without the container

Any machine with Vein can manage networks, best one that is always on. This makes a network called `home`, and prints its invite:

```sh
sudo vein net new home 10.77.0.0/24
sudo vein net invite home
```

Join from each machine, as in step 3, and from this one too if it is to be on the network itself. Then see who asks, and let them in by their address:

```sh
sudo vein net members home
sudo vein net allow home ADDRESS
```

### A heart on a server of its own

You need none, since there is a common one. With your own, what has no direct path has your line to itself, and your machines use the common heart only when yours does
not answer or somebody is not at yours. They stay connected to it for that. If nobody else is to learn when your machines are there and whom they talk to, have them use
[only your own hearts](docs/ARTERIES.md#only-your-own-hearts).

Take a small server with a public address, install Vein there, and open port 9797 for UDP and TCP. Make an **artery**, which is a signed list
of your hearts:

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

Copy `artery.json` and `artery-next.json` to safe places, not the same one, and delete both on the server. The first has your list of hearts, and the second the key that signs the
next version of it.

## More you can do

| | |
|---|---|
| [Get from your laptop to your server](docs/LAPTOP_TO_SERVER.md) | the whole way to SSH by name, and port 22 closed to the internet |
| [Reach a whole LAN](docs/GUIDE.md#reach-a-whole-lan) | get to machines without Vein, through one member |
| [Bring a home LAN in](docs/BRIDGE.md) | a bridge, so that printers, media servers and games find your machines and are found |
| [Send all traffic through a member](docs/GUIDE.md#send-all-traffic-through-a-member) | use the internet from there |
| [Wake a machine that sleeps](docs/GUIDE.md#wake-a-machine-that-sleeps) | through a member that is awake on its LAN |
| [Names](docs/GUIDE.md#names), and [rules and groups](docs/GUIDE.md#rules) | for everybody in a network |
| [Hide machines from each other](docs/GUIDE.md#hide-machines-from-each-other) | a guest who may use one printer does not learn what else is there |
| [Move a network to another range](docs/GUIDE.md#move-a-network-to-another-range) | with a preview of what changes |
| [Survive the loss of a controller](docs/CONSOLE.md#start) | with a handover key, which you make before that |
| [Find out why a connection is slow](docs/GUIDE.md#when-a-connection-is-slow-or-missing) | `vein path NAME` says it in one sentence |
| [Write your own page or program](docs/API.md) | with the local API |

## Documentation

**Use it.** [Guide](docs/GUIDE.md) · [The container and its page](docs/CONSOLE.md) · [The app in the tray](docs/APP.md) ·
[Commands and settings](docs/COMMANDS.md) · [Hearts and arteries](docs/ARTERIES.md) · [Bridges](docs/BRIDGE.md) ·
[Local API](docs/API.md) · [Moving from ZeroTier](docs/FROM_ZEROTIER.md)

**Understand it.** [The words](GLOSSARY.md) · [How it works, and its limits](docs/HOW_IT_WORKS.md) · [How it is built](docs/ARCHITECTURE.md) ·
[Why it is so](docs/adr) · [The protocol](docs/SPEC.md) ·
[What a heart learns](docs/HEARTS.md) · [What Vein protects against](docs/THREATS.md) · [Speed](docs/SPEED.md) ·
[How it is tested](docs/TESTING.md)

**Try it.** [Three machines inside one Linux machine](docs/TRY.md), without installing anything. `web/demo/index.html` runs the real engine on a
made-up internet, in your browser.

## Security

Only the machines at both ends can read what they send. A heart cannot, and it cannot let anybody into a network either: the controller signs
who is a member, and each machine checks that signature itself. [docs/THREATS.md](docs/THREATS.md) lists what Vein is meant to withstand, with
the test that shows it, and what it does not protect against.

Two kinds of keys protect everything: those of today, X25519 and Ed25519, and two that a quantum computer is not known to break. ML-KEM-768 keeps what machines say closed to
somebody who records it today, and shows in each session who is there. SLH-DSA signs what a controller says, the lists of hearts, and who takes a network over. Somebody has to break
both kinds. What stays open to a quantum computer: who talks to whom, and where the machines are on the internet.

Vein is at version 0.1, and nobody outside has audited it yet. The same is true of [Blood](https://github.com/anomalyco/blood), the young
language that it is written in, and of its cryptography. The ML-KEM and the SLH-DSA are our own code. Weigh that before you trust Vein with something that matters.
[SECURITY.md](SECURITY.md) says how to report a hole in private.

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

The protocol is in `core/`, which does no I/O: packets and the time go in, packets come out. `node/` is the program around it, `app/` has the
apps, and `lab/` the small internets that it is tested in. `tools/test.sh` runs the tests, and [docs/TESTING.md](docs/TESTING.md) has
the rest.

## License

MIT, see [LICENSE](LICENSE). [THIRD-PARTY.md](THIRD-PARTY.md) has what others made and the licenses of that. The Windows package comes with
a driver of the OpenVPN project under the GPL, unchanged and with its source. Vein is not linked with it.
