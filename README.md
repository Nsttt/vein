# Plexus

Plexus joins machines on different networks into one virtual Ethernet switch. Each machine gets an interface, and
the machines see each other as if they were plugged into the same switch, also from behind home routers. Traffic is
encrypted from end to end. It works like ZeroTier, and it is written in [Blood](https://github.com/anomalyco/blood).

> **This is an experiment. Do not trust it with anything that matters.** Blood is a pre-alpha language and its
> cryptography has not been audited. Neither has this program. It may have holes that nobody has looked for.

## Build it

You need Linux (arm64, or x86-64 with AVX2), Clang 16 or later, iproute2, and Blood 0.0.19 from its
[releases](https://github.com/anomalyco/blood/releases).

```sh
blood pkg fetch
blood build plexusd.main -o plexus
```

The program also builds on macOS. There it can be a root or a controller, but it has no interface to carry traffic.

## Five minutes with it

This runs three machines inside one Linux machine, as network namespaces. Run it as root, in the directory with the
`plexus` you built. On real machines the `plexus` commands are the same, without the first two blocks.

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

A shorthand to run plexus on one of them:

```sh
plexus() { ip netns exec $1 ./plexus --dir /tmp/demo/$1 "${@:2}"; }
```

Start a root. The others meet through it, so it needs an address they can all reach. They know it by its key.

```sh
plexus root up --serve-root &
sleep 1
KEY=$(plexus root id | awk '/^key/ {print $2}')
plexus alice up --root $KEY@198.51.100.1:9797 &
plexus bob up --root $KEY@198.51.100.1:9797 &
sleep 2
```

Alice makes a network. That makes her its controller: she decides who is in it. Then both ask to join.

```sh
NET=$(plexus alice net new lan 10.77.0.0/24)
plexus alice join $NET
plexus bob join $NET
sleep 4
plexus alice net members lan
```

Nobody is authorized yet. Let both in, and give Bob a name:

```sh
ALICE=$(plexus alice id | awk '/^address/ {print $2}')
BOB=$(plexus bob id | awk '/^address/ {print $2}')
plexus alice net allow lan $ALICE
plexus alice net allow lan $BOB 10.77.0.50
plexus alice net name lan $BOB bob
sleep 3
plexus bob networks
```

Now they share a switch:

```sh
ip netns exec alice ping -c 3 10.77.0.50
plexus alice peers
```

`peers` says `direct` when packets go straight to the other machine, and `relayed` when they go through the root.

Block a port for everyone, and look at the rules:

```sh
echo 'drop tcp dport 23' > rules.txt
plexus alice net rules lan rules.txt
plexus alice net rules lan
```

Clean up:

```sh
kill $(jobs -p)
wait
for m in root alice bob; do ip netns del $m; done
ip link del demo
rm -r /tmp/demo rules.txt
```

`plexus help` lists every command. `--json` gives output for scripts. A node runs in the foreground and keeps its
key and networks in `/var/lib/plexus`, or in `--dir`. Keep a copy of the controller's directory: without it nobody
can change the network any more.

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
  probes to each other. That opens their routers, and traffic moves to the direct path. If the direct path dies,
  traffic goes back to the root.
- **Networks.** The controller signs one file with the settings, the rules, and every member's keys. Members fetch it
  and check the signature. Each member decides alone whose frames to take. A root cannot add anyone.
- **The switch.** A member's MAC and IPv6 address follow from its key, so nobody has to flood to find it, and nobody
  can use another member's. ARP is answered locally. Rules run at the sender and again at the receiver.

[docs/SPEC.md](docs/SPEC.md) has the whole protocol.

The code in `core/` does no I/O. Packets and the time go in, packets come out. `node/` is the Linux program around it.

## How it is tested

- `blood test --release` runs the unit tests. Expected values come from RFCs, from Python programs in
  `lab/vectors/`, or from slow and simple models of the same thing.
- `core/sim.blood` is a made-up internet with latency and five kinds of routers. It is deterministic, so a failure
  can be repeated. Tests join nodes across every pair of routers, and throw random and damaged packets at them.
- `lab/` builds small internets from Linux network namespaces and runs the real program in them. `lab/basic.sh`
  joins two machines behind two routers. `lab/symmetric.sh` uses routers that cannot be opened. `lab/cli.sh` tries
  every command and its errors, kills nodes in the middle of changes, fills the disk, deletes interfaces, and
  misuses the control socket.

To run the labs, build with `lab/build.sh`, then run a script as root. They need iptables, iperf3, arping and
python3 as well.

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
- A fallback to TCP. Where UDP is blocked, Plexus does not work.
- Opening ports with UPnP or NAT-PMP, and using more than one path at once.
- Routes and DNS settings pushed to members, tags and capabilities in rules, a web interface, single sign-on.
- Multicast only to those who want it. Here the sender sends a copy to every member.

## Limits

- 1024 members and 256 rules in a network.
- One controller per network, with no spare. While it is off the network keeps working, but nobody can be added or
  removed.
- Members ask for changes every 30 seconds. The controller tells those it is connected to at once. After it
  restarts, it can take a minute until all have the latest list. A member that cannot reach the controller keeps the
  list it has, for as long as that takes.
- If you join a network, its controller picks the addresses on your interface. A bad one can pick a range you use for
  something else. Join only networks whose controller you trust.
- A stranger who knows a network's id can ask to join, and its controller keeps up to 2048 such requests. After that
  it takes no new ones, and there is no command to clear them.
- A root sees who talks to whom, when, and how much. It does not see what.
- Two routers that pick a new port for every connection cannot be opened. That traffic stays on the root.
- Nodes on one LAN find each other over IPv4 only.
- One thread does all the work of a node.
