# Vein

Vein joins machines on different networks into one virtual Ethernet switch. Each machine gets an interface, and
the machines see each other as if they were plugged into the same switch, also from behind home routers. Traffic is
encrypted from end to end. It works like ZeroTier, and it is written in [Blood](https://github.com/anomalyco/blood).

> **This is an experiment. Do not trust it with anything that matters.** Blood is a pre-alpha language and its
> cryptography has not been audited. Neither has this program. It may have holes that nobody has looked for.

## Build it

You need Linux (arm64, or x86-64 with AVX2), Clang 16 or later, iproute2, and Blood 0.0.19 from its
[releases](https://github.com/anomalyco/blood/releases).

```sh
blood pkg fetch
blood build veind.main -o vein
```

The program also builds on macOS. There it can be a root or a controller, but it has no interface to carry traffic.

## Five minutes with it

This runs three machines inside one Linux machine, as network namespaces. Run it as root, in the directory with the
`vein` you built. On real machines the `vein` commands are the same, without the first two blocks.

Make the machines `root`, `alice` and `bob`, on one bridge:

```sh
ip link add demo type bridge
ip link set demo up
i=1
for m in root alice bob; do
  ip netns add $m
  ip link add demo-$m type veth peer name eth0 netns $m
  ip link set demo-$m master demo up
  ip -n $m link set lo up
  ip -n $m link set eth0 up
  ip -n $m addr add 198.51.100.$i/24 dev eth0
  i=$((i + 1))
done
```

A shorthand to run vein on one of them:

```sh
vein() { ip netns exec $1 ./vein --dir /tmp/demo/$1 "${@:2}"; }
```

Start a root. The others meet through it, so it needs an address they can all reach. They know it by its key.

```sh
vein root up --serve-root &
sleep 1
KEY=$(vein root id | awk '/^key/ {print $2}')
vein alice up --root $KEY@198.51.100.1:9797 &
vein bob up --root $KEY@198.51.100.1:9797 &
sleep 2
```

Alice makes a network. That makes her its controller: she decides who is in it. Then both ask to join.

```sh
NET=$(vein alice net new lan 10.77.0.0/24)
vein alice join $NET
vein bob join $NET
sleep 4
vein alice net members lan
```

Nobody is authorized yet. Let both in, and give Bob a name:

```sh
ALICE=$(vein alice id | awk '/^address/ {print $2}')
BOB=$(vein bob id | awk '/^address/ {print $2}')
vein alice net allow lan $ALICE
vein alice net allow lan $BOB 10.77.0.50
vein alice net name lan $BOB bob
sleep 3
vein bob networks
```

Now they share a switch:

```sh
ip netns exec alice ping -c 3 10.77.0.50
vein alice peers
```

`peers` says `direct` when packets go straight to the other machine, and `relayed` when they go through the root.

Block a port for everyone, and look at the rules:

```sh
echo 'drop tcp dport 23' > rules.txt
vein alice net rules lan rules.txt
vein alice net rules lan
```

Clean up:

```sh
for m in root alice bob; do
  kill $(ip netns pids $m)
  ip netns del $m
done
ip link del demo
rm -r /tmp/demo rules.txt
```

If a node has a port forward, or sits behind the same router as its root, tell the others where to reach it with
`--advertise IP:PORT`. A root that sees a node from inside cannot tell anyone how it looks from outside. Often there is
no need: a node asks its router to forward the port with PCP, NAT-PMP or UPnP. `vein status --json` says what came of it.

Where UDP is blocked, a node reaches its roots over TCP. That works best if the root also listens on port 443, which its
owner turns on in `vein.conf` in the state directory:

```json
{ "tcpPorts": [443] }
```

The same file sets the port, turns TCP or port mapping off, and names interfaces to stay away from.
[docs/PARITY.md](docs/PARITY.md) has every setting.

`vein help` lists every command. `--json` gives output for scripts. `vein up` runs a node in the foreground, and
`vein service install` has the system run it. For that the program has to be where only root or administrators can
change it, such as `/usr/local/bin`. A node keeps its key and networks in `/var/lib/vein` on Linux,
`/Library/Application Support/Vein` on macOS and `C:\ProgramData\Vein` on Windows, or in `--dir`. Keep a copy of the
controller's directory: without it nobody can change the network any more.

What a network may do to your machine is up to you. It may set addresses and routes in private ranges, and nothing
else until you allow it: `vein set NETWORK allowDefault=1`, `allowGlobal=1` or `allowDNS=1`.

### The control page

`sudo vein ui` opens a page in your browser that does all of this without commands: join and leave networks, allow what
they may do, make networks, let machines in, and set names, addresses, routes, name servers and rules. On Windows run
`vein ui` in a prompt that you opened as administrator. The node serves the page itself, to this machine only, and the
page loads nothing from anywhere else. For a machine without a desktop, forward its port with
`ssh -L 9797:127.0.0.1:9797 HOST` and open what `vein ui link` prints there. Show that link to nobody: it gives control of the
node.

### Your own roots: a moon

On a machine with a public address, `vein moon init HOST:9797` writes `moon.json` and `vein moon sign moon.json` makes
`ID.moon` from it. Put that into `moons.d` in the state directory there and run `vein orbit ID`. Other nodes get the
moon from that machine with `vein orbit ID KEY@HOST:9797`, where `vein id` prints the key. Keep `moon.json` safe: it
holds the key that can change the moon.

### The local API

A running node answers HTTP on `127.0.0.1`, on the port it uses for UDP. The commands use it, and so can you:

```sh
curl -H "X-Vein-Auth: $(cat /var/lib/vein/authtoken.secret)" http://127.0.0.1:9797/network
```

[docs/PARITY.md](docs/PARITY.md) lists the paths. The names in the JSON are ZeroTier's where they mean the same.

## How it works

```
                 root                      introduces nodes, and forwards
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
- **Paths.** The first packets go through a root. Meanwhile both nodes learn how the internet sees them and send
  probes to each other. That opens their routers, and traffic moves to the direct path. The very first probes are
  made to die on the way: a Linux gateway without a firewall would give the port away to a probe that comes too early. If the direct path dies,
  traffic goes back to the root.
- **Networks.** The controller signs one file with the settings, the rules, and every member's keys. Members fetch it
  and check the signature. Each member decides alone whose frames to take. A root cannot add anyone.
- **The switch.** A member's MAC and IPv6 address follow from its key, so nobody has to flood to find it, and nobody
  can use another member's. ARP is answered locally. Rules run at the sender and again at the receiver.

[docs/SPEC.md](docs/SPEC.md) has the whole protocol.

The code in `core/` does no I/O. Packets and the time go in, packets come out. `node/` is the Linux program around it.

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
- `tools/mutate.py` breaks the code on purpose, one small change at a time, and checks that a test notices.
  [docs/MUTATIONS.md](docs/MUTATIONS.md) has the result.
- Once, by hand, it ran between a home network and a rented server somewhere else. It found a direct
  path in the end, and what was wrong at first became the sixth kind of router in the simulator.

`web/index.html` is the same engine in a web page, on the made-up internet. Open it in a browser.

To run the labs, build with `lab/build.sh`, then run a script as root. They need iptables, iperf3, arping and
python3 as well. On a Mac, `lab/docker.sh` does all of that in a container.

All of this is testing by its authors. It is not an audit.

## How it differs from ZeroTier

The idea is ZeroTier's: roots that introduce nodes, controllers that decide membership, an Ethernet switch on top,
and rules on both ends.

What is different:

- Sessions are WireGuard's, so a key that leaks later does not open old traffic. ZeroTier 1.x does not promise that.
- Addresses have 80 bits instead of 40.
- There are no public roots and no company service. You run a root and a controller yourself.
- Members get the full member list with keys, signed. ZeroTier gives each member a certificate of its own.

What ZeroTier has and this does not:

- Windows, macOS, phones, and packages for any of them.
- Years of use by many people.
- Using more than one path at once.
- Tags and capabilities in rules, single sign-on.
- Multicast only to those who want it. Here the sender sends a copy to every member.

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
- A root sees who talks to whom, when, and how much. It does not see what.
- Two routers that pick a new port for every connection cannot be opened, unless one of them maps ports when asked. That
  traffic stays on the root.
- Without UDP all traffic goes through a root, over TCP. TCP inside TCP is slow when packets get lost.
- Nodes on one LAN find each other over IPv4 only.
- One thread moves all the packets of a node. A second one only sets up interfaces.
