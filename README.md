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

On a Mac, a Windows PC and a Linux desktop this brings [an app in the tray](docs/APP.md), with which you join and leave networks. On
Linux it is a package of its own, so that servers do without it. Not every Linux desktop shows such icons:
[docs/APP.md](docs/APP.md#linux-desktops-with-and-without-a-tray) says which, and what to do there.

There is a package for Linux on arm64 too. On x86-64 the processor needs AVX2, which most have had since 2013.

## Set up your first network

You need one machine that the others can reach from the internet, such as a rented server. It becomes the **heart**: it
introduces machines to each other, and passes on what it cannot read when no direct path opens. ZeroTier calls that a
root. There is no company that runs one for you. Open port 9797 in its firewall, for UDP and TCP.

The commands need `sudo` on Linux and macOS, and an administrator's prompt on Windows.

**1. On the server,** make an artery, which is a signed list of your hearts, like a moon in ZeroTier. Use its public address:

```sh
sudo -i
vein artery init 203.0.113.7:9797
vein artery sign artery.json
mv *.artery /var/lib/vein/arteries.d/
vein graft $(vein id | awk '/^address/ {print $2}')
vein id
```

`artery init` prints the artery's ID, which is the address of the server. `vein id` prints it again with the server's key. Copy
`artery.json` to a safe place and delete it here: it holds the key that can change the artery.

**2. On every other machine,** use the artery. Type it once:

```sh
vein graft ID KEY@203.0.113.7:9797
vein status
```

`status` says `ONLINE` after a moment.

**3. On one of them,** make a network. That machine is now its **controller**: it decides who is in it. The server is a good
place too, since it is always on.

```sh
vein net new home 10.77.0.0/24
```

**4. Join it** from every machine with the ID that this printed, also from the controller if it should take part:

```sh
vein join NETWORK
```

**5. Let them in** on the controller. `members` shows who asks:

```sh
vein net members home
vein net allow home MEMBER
vein net name home MEMBER laptop
```

`vein networks` shows the address each machine got. They can ping each other now. `vein peers` says `direct` when
packets go straight to the other machine, and `relayed` when they go through the heart.

### The control page

`vein ui` opens a page in your browser that does all of this without commands, except making an artery: join and leave
networks, allow what they may do, make networks, let machines in, and set names, addresses, routes, name servers and
rules. The node serves the page itself, to this machine only, and the page loads nothing from anywhere else. For a
machine without a desktop, forward its port with `ssh -L 9797:127.0.0.1:9797 HOST` and open what `vein ui link` prints
there. Show that link to nobody: it gives control of the node.

### The console, and a UI of your own

`vein console` is a page with a login for the networks that a controller runs, as ztncui is for ZeroTier. Several people can have
an account, and it works from other machines. The easiest way to run it, together with a node, is a container:

```sh
packaging/linux/build.sh && packaging/container/build.sh
docker compose -f packaging/container/compose.yaml up -d
docker compose -f packaging/container/compose.yaml logs console      # the password of admin
```

Then open `http://localhost:9798`. [docs/CONSOLE.md](docs/CONSOLE.md) has the ways without a container, HTTPS, and the settings.

You can put a page of your own in its place. The console does the login and holds the token, so plain HTML and JavaScript
are enough: [examples/ui](examples/ui) is one to start from, and [docs/API.md](docs/API.md) has the calls, also for a program
that talks to the node itself. `node tools/mock_console.mjs --ui examples/ui` shows it with made-up data, without a node.

## More you can do

**What a network may do to your machine** is up to you. It may set addresses and routes in private ranges, and nothing
else until you allow it: `vein set NETWORK allowDefault=1`, `allowGlobal=1` or `allowDNS=1`. It never gets your own LAN, your
router or your name servers.

**Reach a whole LAN** through one member: `vein net route NETWORK add 192.168.7.0/24 via IP`. That member has to forward
packets. To put a LAN on the switch itself, let a member bridge: `vein net bridge NETWORK MEMBER on`.

**Send all traffic through a member:** `vein net route NETWORK add 0.0.0.0/0 via IP`, and `allowDefault=1` where you want it.

**Names:** `vein net dns NETWORK home.example 10.77.0.1`, and `allowDNS=1` on each machine.

**Rules** for everybody, checked at both ends. Write them to a file and load it with `vein net rules NETWORK FILE`:

```
drop tcp dport 23
```

**Settings of a node** are in `vein.conf` in its state directory: the port, a port forward you made by hand, interfaces to
stay away from. [docs/PARITY.md](docs/PARITY.md) has every one. A heart behind port forwarding needs this, and so does a
machine that shares a router with its heart, because the heart cannot tell anyone how such a machine looks from outside:

```json
{ "advertise": ["203.0.113.7:9797"] }
```

**Where UDP is blocked,** a node reaches its hearts over TCP. That works best if the heart also listens on port 443:

```json
{ "tcpPorts": [443] }
```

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

You need Blood 0.0.19 from its [releases](https://github.com/anomalyco/blood/releases) and Clang 16 or later. Each script
says at its top what else it needs.

```sh
blood pkg fetch
packaging/linux/build.sh        # on Linux, or anywhere with Docker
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
  made to die on the way: a Linux gateway without a firewall would give the port away to a probe that comes too early. If the direct path dies,
  traffic goes back to the heart.
- **Networks.** The controller signs one file with the settings, the rules, and every member's keys. Members fetch it
  and check the signature. Each member decides alone whose frames to take. A heart cannot add anyone.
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
  joins two machines behind two routers. `lab/symmetric.sh` uses routers that cannot be opened. `lab/bridge.sh`
  brings a whole LAN in, with DHCP. `lab/secrecy.sh` captures the traffic and looks for what should not be there.
  `lab/hostile.sh` plays a dishonest member. `lab/cli.sh` tries every command and its errors, kills nodes in the
  middle of changes, fills the disk, deletes interfaces, and misuses the local API. `lab/tcp.sh` blocks UDP and
  allows it again, and `lab/map.sh` has routers that map ports, one that lies, and miniupnpd. `lab/all.sh` runs
  sixteen of them side by side.
- `lab/wireguard.sh` lets the Linux kernel's WireGuard talk to our sessions, in both directions.
- `tools/page_test.mjs` clicks through the control page in a headless browser, with two real nodes behind it. It needs
  Node.js 22 and Chromium.
- `tools/console_test.mjs` runs a real node and real consoles, and treats them as browsers and attackers would: logins, other
  sites, slow and idle connections, paths that lead out of a directory. Build `out/vein` first, then run
  `node tools/console_test.mjs`. It needs Node.js 22 and takes half a minute.
- `packaging/container/test.sh` builds the container image, logs in with the password from the log, joins a second container to a
  network, restarts everything, and looks at what the console may do.
- `packaging/linux/test.sh` installs, upgrades, kills, reboots and purges the Linux packages, node and console, in a container
  that runs systemd, and looks for what is left behind.
- `app/macos/test.sh`, `app/windows/test.sh` and `app/linux/test.sh` use the apps in the tray as a person does. The first one runs on a
  Mac, the second in Wine, and the third on Debian, Ubuntu and Fedora in containers. The apps for macOS and Linux and the one for
  Windows have joined real nodes there, but nobody has used the Windows one on a real Windows yet.
- `packaging/linux/app/test.sh` installs, upgrades and removes the Linux app.
- `tools/mutate.py` breaks the code on purpose, one small change at a time, and checks that a test notices.
  [docs/MUTATIONS.md](docs/MUTATIONS.md) has the result.
- By hand, Linux, macOS and Windows machines shared one network, installed from the packages, between a home network and a
  rented server somewhere else. What went wrong became tests, and a sixth kind of router in the simulator.

`web/index.html` is the same engine in a web page, on the made-up internet. Open it in a browser.

To run the labs, build with `lab/build.sh`, then run a script as root. They need iptables, iperf3, arping and
python3 as well. On a Mac, `lab/docker.sh` does all of that in a container.

All of this is testing by its authors. It is not an audit.

## How it differs from ZeroTier

The idea is ZeroTier's: servers that introduce nodes, controllers that decide membership, an Ethernet switch on top,
rules on both ends, and your own servers beside or instead of the common ones. ZeroTier's roots, moons and planet are hearts,
arteries and the aorta here.

What is different:

- Sessions are WireGuard's, so a key that leaks later does not open old traffic. ZeroTier 1.x does not promise that.
- Addresses have 80 bits instead of 40.
- There are no public hearts, and no company runs a controller for you. You run both yourself.
- Members get the full member list with keys, signed. ZeroTier gives each member a certificate of its own.
- The control page and the console with its login are part of the program. ZeroTier's are a website of the company or programs
  from others.

What ZeroTier has and this does not:

- Years of use by many people.
- Phones, FreeBSD and NAS systems, Intel Macs, and Windows on ARM.
- Using more than one path at once.
- Tags and capabilities in rules, and single sign-on.
- Multicast only to those who want it. Here the sender sends a copy to every member.
- Signed installers.

## Limits

- 1024 members and 256 rules in a network.
- One controller per network, with no spare. While it is off the network keeps working, but nobody can be added or
  removed.
- The controller tells everyone about a change at once, and repeats it to those who do not react. Members also ask
  every 60 seconds. A member that cannot reach the controller keeps the
  list it has, for as long as that takes.
- If you join a network, its controller picks the addresses on your interface. A bad one can pick a range you use for
  something else. Join only networks whose controller you trust.
- A stranger who knows a network's id can ask to join. The controller keeps 2048 requests, and then a new one
  replaces the oldest. In a network that is open to everyone, each stranger is a change that every member fetches.
- A heart sees who talks to whom, when, and how much. It does not see what.
- Two routers that pick a new port for every connection cannot be opened, unless one of them maps ports when asked. That
  traffic stays on the heart.
- Without UDP all traffic goes through a heart, over TCP. TCP inside TCP is slow when packets get lost.
- Nodes on one LAN find each other over IPv4 only.
- One thread moves all the packets of a node. A second one only sets up interfaces.
- The console manages the networks of one controller. It cannot join or leave networks: `vein ui` and the commands do that.
  Users are admins or viewers of all networks, not of single ones.
- The console's own HTTPS is young code that nobody has audited. On the open internet, put a web server in front.
