# Vein

**One private network for all your machines, wherever they are.**

Vein joins computers, servers and whole home networks into one virtual Ethernet switch. Each machine gets an interface, and they see each other
as if they were plugged into the same switch, also from behind home routers. Traffic is encrypted from end to end and takes the direct way
where there is one. There is no account to sign up for, and you alone decide who is in your network. Machines find each other through a common server that
cannot read what they send, or through [one of your own](https://vein.nstlopez.com/docs/hearts/run-a-heart/).

It runs on Linux, macOS and Windows, and [as an app on Android](https://vein.nstlopez.com/docs/machine/android/).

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
- **Made to be scripted.** Commands that list something have `--json`, and a [local API](https://vein.nstlopez.com/docs/reference/api/) manages networks and members on a running node.

[Get started](#get-started) · [Documentation](#documentation) · [Security](#security) · [Build](#build)

## Get started

**1. Start the container** on a machine that is always on and has Docker. It has the page where you create networks and approve machines:

```sh
mkdir vein && cd vein
curl -O https://vein.nstlopez.com/compose.yaml
docker compose up -d
docker compose logs console      # the password of admin
```

**2. Create a network.** Open `http://localhost:9798`, sign in, and give it a name. *Add machine* then shows the invite.

**3. Install Vein on each machine.** On Linux and macOS:

```sh
curl -fsSL https://vein.nstlopez.com/install.sh | sudo sh
```

On Windows, open the installer from [Get Vein](https://vein.nstlopez.com/get/). Or, in a PowerShell that you opened as administrator:

```powershell
irm https://vein.nstlopez.com/install.ps1 | iex
```

[Install Vein](https://vein.nstlopez.com/docs/start/install/) says what that does, how to add the app on a Linux desktop, and how to install the packages by hand.

**4. Join.** Click the icon in the menu bar or the tray, then *Join a network…*, and paste the invite. On a server:

```sh
sudo vein join INVITE
```

**5. Approve them.** Each machine that asks appears on the page as pending. Compare its address with the one that the machine shows, and click *Approve*. Now they can ping
each other.

[Your first network](https://vein.nstlopez.com/docs/start/first-network/) has these steps with more words, and the way [without the container](https://vein.nstlopez.com/docs/start/first-network/#without-the-container).

## Documentation

It is also on [the site](https://vein.nstlopez.com/docs/), with a search.

**Start here**

- [Install Vein](https://vein.nstlopez.com/docs/start/install/), with updates and how to remove it
- [Your first network](https://vein.nstlopez.com/docs/start/first-network/)
- [From your laptop to your server](https://vein.nstlopez.com/docs/start/laptop-to-server/): SSH by name, and port 22 closed to the internet
- [When something does not work](https://vein.nstlopez.com/docs/start/troubleshooting/)

**Do more with a network**

| I want to | |
|---|---|
| reach machines that do not have Vein | [Reach a whole LAN](https://vein.nstlopez.com/docs/reach/routes/) |
| have printers, media servers and games find my machines | [Bring a home LAN in](https://vein.nstlopez.com/docs/reach/bridge/) |
| use the internet from another place | [Send all traffic through a member](https://vein.nstlopez.com/docs/reach/exit/) |
| type names and not IP addresses | [Names and addresses](https://vein.nstlopez.com/docs/reach/names/) |
| decide who may reach what, and who sees whom | [Rules and groups](https://vein.nstlopez.com/docs/network/rules/) |
| invite guests, or replace a machine | [Manage members](https://vein.nstlopez.com/docs/network/members/) |
| be ready for the loss of a controller | [If the controller is lost](https://vein.nstlopez.com/docs/network/lost-controller/) |
| put a single service on a network | [A container with one setting](https://vein.nstlopez.com/docs/network/service/) |
| put a NAS with TrueNAS on a network | [An app without a shell](https://vein.nstlopez.com/docs/machine/truenas/) |
| turn on a machine that sleeps | [Wake a machine](https://vein.nstlopez.com/docs/reach/wake/) |
| write a page or a program of my own | [A page of your own](https://vein.nstlopez.com/docs/network/own-page/) and [the local API](https://vein.nstlopez.com/docs/reference/api/) |

[The guide](https://vein.nstlopez.com/docs/) lists every page.

**Look something up.** [Commands](https://vein.nstlopez.com/docs/reference/commands/) · [Settings and files](https://vein.nstlopez.com/docs/reference/settings/) · [The container](https://vein.nstlopez.com/docs/network/console/) ·
[The app in the tray](https://vein.nstlopez.com/docs/machine/app/) · [The app for Android](https://vein.nstlopez.com/docs/machine/android/) · [Limits](https://vein.nstlopez.com/docs/reference/limits/) · [Moving from ZeroTier](https://vein.nstlopez.com/docs/reference/from-zerotier/)

**Understand it.** [How it works](https://vein.nstlopez.com/docs/inside/how-it-works/) · [Hearts and arteries](https://vein.nstlopez.com/docs/hearts/) · [What a heart learns](https://vein.nstlopez.com/docs/hearts/what-a-heart-learns/) ·
[What Vein protects against](docs/THREATS.md) · [Speed](docs/SPEED.md) · [The words](GLOSSARY.md)

**Work on it.** [How it is built](docs/ARCHITECTURE.md) · [Why it is so](docs/adr) · [The protocol](docs/SPEC.md) · [How it is tested](docs/TESTING.md) ·
[Three machines inside one](https://vein.nstlopez.com/docs/inside/try/), to try it without installing anything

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
packaging/container/build.sh    # the image of the container, after the line above. compose.yaml beside it uses that one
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
