# Vein

**One private network for all your machines, wherever they are.**

Vein joins computers, servers and whole home networks into one virtual Ethernet switch. Each machine gets an interface, and they see each other
as if they were plugged into the same switch, also from behind home routers. Traffic is encrypted from end to end and takes the direct way
where there is one. There is no account to sign up for, and you alone decide who is in your network. Machines find each other through a common server that
cannot read what they send, or through [one of your own](docs/RUN_A_HEART.md).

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

[Get started](#get-started) · [Documentation](#documentation) · [Security](#security) · [Build](#build)

## Get started

**1. Start the container** on a machine that is always on and has Docker. It has the page where you make networks and let machines in:

```sh
mkdir vein && cd vein
curl -O https://vein.nstlopez.com/compose.yaml
docker compose up -d
docker compose logs console      # the password of admin
```

**2. Make a network.** Open `http://localhost:9798`, log in, and give it a name. *Add a machine* then shows the invite.

**3. Install Vein on each machine.** The packages for Linux, macOS and Windows are in the [releases](https://github.com/Nsttt/vein/releases), and
[Install Vein](docs/INSTALL.md) has the command for each system.

**4. Join.** Click the icon in the menu bar or the tray, then *Join a network…*, and paste the invite. On a server:

```sh
sudo vein join INVITE
```

**5. Let them in.** Each machine that asks appears on the page. Compare its address with the one that the machine shows, and click *Allow*. Now they can ping
each other.

[Your first network](docs/FIRST_NETWORK.md) has these steps with more words, and the way [without the container](docs/FIRST_NETWORK.md#without-the-container).

## Documentation

It is also on [the site](https://vein.nstlopez.com/docs/), with a search.

**Start here**

- [Install Vein](docs/INSTALL.md), with updates and how to remove it
- [Your first network](docs/FIRST_NETWORK.md)
- [From your laptop to your server](docs/LAPTOP_TO_SERVER.md): SSH by name, and port 22 closed to the internet
- [When something does not work](docs/TROUBLESHOOTING.md)

**Do more with a network**

| I want to | |
|---|---|
| reach machines that do not have Vein | [Reach a whole LAN](docs/ROUTES.md) |
| have printers, media servers and games find my machines | [Bring a home LAN in](docs/BRIDGE.md) |
| use the internet from another place | [Send all traffic through a member](docs/EXIT.md) |
| type names and not IP addresses | [Names and addresses](docs/NAMES.md) |
| decide who may reach what, and who sees whom | [Rules and groups](docs/RULES.md) |
| invite guests, or replace a machine | [Manage members](docs/MEMBERS.md) |
| be ready for the loss of a controller | [If the controller is lost](docs/CONTROLLER.md) |
| put a single service on a network | [A container with one setting](docs/SERVICE.md) |
| turn on a machine that sleeps | [Wake a machine](docs/WAKE.md) |
| write a page or a program of my own | [A page of your own](docs/OWN_PAGE.md) and [the local API](docs/API.md) |

[The guide](docs/GUIDE.md) lists every page.

**Look something up.** [Commands](docs/COMMANDS.md) · [Settings and files](docs/SETTINGS.md) · [The container](docs/CONSOLE.md) ·
[The app in the tray](docs/APP.md) · [The app for Android](docs/ANDROID.md) · [Limits](docs/LIMITS.md) · [Moving from ZeroTier](docs/FROM_ZEROTIER.md)

**Understand it.** [How it works](docs/HOW_IT_WORKS.md) · [Hearts and arteries](docs/ARTERIES.md) · [What a heart learns](docs/HEARTS.md) ·
[What Vein protects against](docs/THREATS.md) · [Speed](docs/SPEED.md) · [The words](GLOSSARY.md)

**Work on it.** [How it is built](docs/ARCHITECTURE.md) · [Why it is so](docs/adr) · [The protocol](docs/SPEC.md) · [How it is tested](docs/TESTING.md) ·
[Three machines inside one](docs/TRY.md), to try it without installing anything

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
