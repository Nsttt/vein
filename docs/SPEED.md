# How fast Vein is

Measured on 25 December 2026 with Vein 0.1.0 at commit `fa2e22c`, built with Blood 0.0.22. Every number here comes from a command that is
written beside it, so you can measure your own machines the same way.

In short: a direct connection carries about 1.1 Gbit/s on an older server and 3.5 on a fast laptop, and through a heart 0.9 and 2.2. A
Windows PC that sends fills its network card of 1 Gbit/s. Vein adds less than a millisecond to a ping, and a node takes 6 to 17 MB of memory. The
WireGuard of the Linux kernel is up to two and a half times as fast on the server, and slower on the laptop.

A heart limits what it passes on for machines that are on none of its networks, to 10 Mbit/s for each unless its administrator says otherwise. The
hearts here have the network themselves, so nothing of that is in the numbers.

## Machines

| | what it is |
|---|---|
| **Server** | Linux 7.0 on x86-64: a virtual machine with 4 processors of an older generation |
| **ARM container** | Linux 7.0 on arm64: Docker on a laptop with Apple silicon and 10 processors |
| **Windows PC** | Windows 11 on x86-64: a recent desktop with 8 cores and a network card of 1 Gbit/s |
| **Mac** | macOS 27 on arm64: a virtual machine with 3 of the 10 processors of an M1 Max |

A Mac without a virtual machine around it, and small ARM boards, have not been measured yet. If you have one of them, or anything else, run the
commands below and send us what they print.

## One machine, both ends

On Linux, a small internet inside one machine. Its processors do the work of the sender, the receiver and the heart, and nothing limits the
links. So this shows what the program costs, and not what a line carries.

```sh
BLOOD_LINUX=DIR lab/docker.sh ways
```

DIR has the Linux `blood` for the machine, and `tools/ci/get-blood.sh DIR linux-x86_64` or `linux-arm64` fills it. It takes about a minute
after the build.

**Server**

| | out, Mbit/s | in, Mbit/s | ping, ms | under load, ms | processor, s per GB |
|---|---|---|---|---|---|
| No tunnel | 27,608 | 28,014 | 0.04 | 0.01 | |
| WireGuard | 1018 to 2784 | 2501 to 2701 | 0.37 | 1.21 | not known |
| Vein, direct | 1145 | 1171 | 0.31 | 6.11 | 12.8 |
| Vein, through a heart | 888 | 967 | 0.51 | 6.39 | 23.3 |
| Vein, through a heart over TCP | 1136 | 964 | 0.53 | 6.53 | 18.9 |

A node had 7 MB of memory after that.

**ARM container**

| | out, Mbit/s | in, Mbit/s | ping, ms | under load, ms | processor, s per GB |
|---|---|---|---|---|---|
| No tunnel | 139,396 | 169,904 | 0.07 | below 0.01 | |
| WireGuard | 2237 to 2350 | 928 to 2346 | 0.56 | 1.25 | not known |
| Vein, direct | 3713 | 3336 | 0.52 | 2.17 | 4.2 |
| Vein, through a heart | 2326 | 2150 | 0.81 | 3.66 | 9.8 |
| Vein, through a heart over TCP | 2700 | 2332 | 0.82 | 3.55 | 8.2 |

A node had 6.5 MB of memory after that.

Each number is the middle one of three runs. WireGuard jumps between two speeds, so it has the lowest and the highest. With a version from the
same day, one of fifteen runs on the ARM container had only 1005 Mbit/s on the direct way, with twice the processor time, while the other ways
were as always. We do not know why.

- *out* and *in* are TCP with one connection, from the side of the one that measures.
- *under load* is the round trip of a ping while that connection takes all it can get.
- *processor* is the time that all nodes on the way have used, two or three of them, for a gigabyte.
- **No tunnel** never leaves the kernel, which hands over 64 KB at a time. **WireGuard** is the one in the Linux kernel. It may use all
  processors, and a node of Vein uses one.

## Windows

The Windows PC against a Linux member on the same cable, which was the ARM container. Here the network card and the cable are real.

| | connections | out, Mbit/s | in, Mbit/s | round trip, ms | processor, s per GB |
|---|---|---|---|---|---|
| Without Vein | 1 | 945 | 944 | 1.4 | |
| Without Vein | 16 | 948 | 938 | 1.4 | |
| Vein, direct | 16 | 875 | at least 668 | 1.6 | 4.9 |

With the bytes that Vein adds to each packet, 875 Mbit/s is all that such a network card carries. `vein.exe` had 17 MB of memory.

**What these numbers are worth.** The way into and out of a container on a Mac loses packets, with Vein or without: 1% to 2% of what came
in, and about a fifth of what went out. One TCP connection gets slow from that, whoever loses the packets, and had only 88 Mbit/s out. 16 of
them together fill the network card. For *in* even they had only 229, so the table has the best round of an earlier run that day, and says *at
least*. **For a real number there, the other end has to be a Linux machine of its own on the same cable.**

*Processor* is that of `vein.exe`. What Windows and the driver of the adapter do is not in it.

On the Linux member, with a network whose ID is NET: `python3 lab/speed/load.py serve`. On Windows, as an administrator, after `vein join NET`:

```powershell
powershell -ExecutionPolicy Bypass -File lab\windows\speed.ps1 -Tunnel ADDRESS_IN_THE_NETWORK -Bare ADDRESS_ON_THE_LAN
```

If the other end is a container on a Mac after all, do not let Docker pass on the UDP port: it lost up to 7% of plain UDP packets without
any Vein. `lab/windows/forward.c` does that job, and lost less, but see above.

## macOS

Measured on 26 December 2026. The Mac and a Linux member, each in a virtual machine on the same computer, with a network made of software between
them. The tables of the other systems are from other machines, so compare the lines here with each other.

| | connections | out, Mbit/s | in, Mbit/s | ping, ms | under load out and in, ms | processor out and in, s per GB |
|---|---|---|---|---|---|---|
| Without Vein | 1 | 2377 | 2884 | 0.25 | 14.1 and 8.6 | |
| Without Vein | 16 | 1358 | 2528 | 0.26 | 51.0 and 20.0 | |
| Vein, direct | 1 | 1813 | 1600 | 0.37 | 4.8 and 10.6 | 3.5 and 4.0 |
| Vein, direct | 16 | 1298 | 1517 | 0.36 | 6.5 and 25.7 | 4.5 and 4.1 |

The node on the Mac had 7.4 MB of memory. *Processor* is that of the node alone, and not what macOS does. Each number is the middle one of three
rounds of a second. What lies between the two is no real network card, and it gets slower with more connections, also without Vein.

On the other member, with a network whose ID is NET: `python3 lab/speed/load.py serve`. On the Mac, after `vein join NET`, which takes less than
a minute and needs Python 3:

```sh
python3 lab/speed/load.py from ADDRESS_IN_THE_NETWORK ADDRESS_ON_THE_LAN
```

The same command works on Linux, between two machines.

## A UniFi gateway

Measured on 30 December 2026 on a Dream Machine Pro Max with UniFi OS 6.0, in use, with four cores. The other end was a container on a Mac in its LAN. `iperf3` ran
on the gateway itself, one run of 8 seconds each, so take these as rough.

| | connections | to the gateway, Mbit/s | from it, Mbit/s | processor to and from, s per GB | gateway idle, to and from |
|---|---|---|---|---|---|
| Without Vein | 1 | 607 | 892 | | 43% and 37% |
| Vein, direct | 1 | 224 | 231 | 31 and 33 | 27% and 35% |
| Vein, direct | 16 | 208 | | 35 | 23% |

One thread moves all packets, and it fills one core here. The node had 7.8 MB of memory. Traffic that goes on to a LAN behind the gateway was not measured, nor was a bridge.

## The size of a network

What happens when the operator changes the name of one member. Each member gets the signed head of the new config, and fetches only what has changed.

```sh
BLOOD_LINUX=DIR lab/docker.sh size
```

| members | the whole config, KB | the controller sends, MB | all have it after, s | its processor, ms | memory of a member, MB | of the controller, MB |
|---|---|---|---|---|---|---|
| 10 | 18.9 | 0.20 | 0.05 | 31 | 8.3 | 8.5 |
| 100 | 32.4 | 2.0 | 0.12 | 53 | 8.8 | 9.6 |
| 1000 | 167.4 | **30** | 1.47 | 292 | 12.1 | 21.6 |

This is the server on 28 December 2026.

So a change costs each member about 20 KB, whether there are ten of them or a hundred. Nearly all of that is one signature of 17 KB, the one that a quantum computer is not known
to forge. For the controller, ten times the members are ten times as much. With 1000 it is 30 KB for each. That is not the controller's doing, since in a network that hides its members it stays at [21 KB](#thousands-of-members): here
each member reads a list of 1000 again, and there are 250 of them in one program. So they come late to the answers and ask again.

- One member is a real node. The others are the real engine with a socket and a session each, but many of them in one program.
- The controller is the heart as well, as in our container, and nothing limits the links. **On a real line the time is what the line
  needs:** 30 MB take 2.4 s at 100 Mbit/s, and 24 s at 10.
- An open network lets newcomers in at most once every 3 seconds, so a crowd does not cause a change for each.
- What idle machines cost a heart is in [Run your own heart](https://vein.nstlopez.com/docs/hearts/run-a-heart/#what-idle-machines-cost).

### Thousands of members

A network that [hides its members](CERTIFICATES.md#networks-that-hide-their-members) can have 16,384 of them. Here all but two or three are laptops that may reach the servers and not each other. So a laptop gets the
certificates of one or two servers, and a server gets those of all laptops.

```sh
BLOOD_LINUX=DIR lab/docker.sh large
```

What the controller sends, when all whom it concerns have it, and how long its processor works for it:

| | 1000 members | 10,000 members |
|---|---|---|
| All of them come for the first time | 26 MB, 15 s, 1.4 s | 275 MB, 144 s, 29 s |
| A laptop gets another name | 0.04 MB, 0.08 s, 0.04 s | 0.07 MB, 0.32 s, 0.18 s |
| A laptop is revoked | 0.02 MB, 0.18 s, 0.05 s | 0.04 MB, 0.39 s, 0.19 s |
| A server comes, which all laptops see | 21 MB, 0.74 s, 0.26 s | 283 MB, 7.0 s, 3.3 s |
| New rules, so everybody gets a new part | 21 MB, 0.69 s, 0.25 s | 316 MB, 6.7 s, 4.1 s |
| The controller is killed and starts again, until all are back | 5 MB, 21 s, 1.1 s | 64 MB, 98 s, 20 s |

| memory, MB | 1000 members | 10,000 members |
|---|---|---|
| of the controller, which is their heart too | 26 | 167 |
| of a server | 12 | 62 |

This is the server again, on 28 December 2026.

So a change goes to those who see the one that it is about. When a laptop gets another name or is revoked, that is the servers, and other laptops only make the signature take longer. With one list for everybody 1000 members
cost 30 MB for each such change. What concerns all laptops costs 21 KB for each of them, as above. When ten thousand ask at once some ask again before the controller gets to them, and then it is about 30 KB. On a
real line 316 MB take 25 s at 100 Mbit/s.

**Since then a controller works half as much when all of them get something new.** A third of its time went to finding the member that asks, for each kilobyte again, and it took confirmed notices out of a
long list one by one. This is the ARM container on 29 December 2026, with 10,000 members and both versions side by side:

| processor time of the controller | before | after |
|---|---|---|
| A server comes, which all laptops see | 2.3 s | 1.2 s |
| New rules, so everybody gets a new part | 2.5 s | 1.3 s |
| A server gets another name | 2.1 s | 1.1 s |

They have it after 2.0 s and not after 3.0. When one laptop changes, or all of them come for the first time, it is as before. The server has not been measured again.

- **When all of them come,** or come back, they wait for a limit and not for the work. They are at four addresses here, and a heart that is busy answers 20 [handshakes](SPEC.md#3-paths) a second from each address.
- About a second after a change for all, the controller has heard from all of them that they have it. So the list of those who may not know that a machine was revoked is right again by then.
- **At the limit,** with 16,384 members, new rules take 15 s and revoking somebody 0.7 s, and the controller needs 294 MB of memory.
- The laptops here are the real engine, many of them in one program, and need 330 KB each. So 10,000 of them take 4 GB of memory, and 16,384 take 6.
- For the controller alone there is `blood bench core/network/large_bench.blood`. With 10,000 members a change takes it 49 ms on the Mac laptop, most of that for hashes and signatures. To look up that nothing is new for a member takes 0.1 µs, and a stranger who asks costs
  0.3 ms at most.
- What idle machines cost is in [Run your own heart](https://vein.nstlopez.com/docs/hearts/run-a-heart/#what-idle-machines-cost). Members ask their controller once a minute besides.
- A member looks every five seconds how its interfaces should be. `blood bench node/quiet_bench.blood` measures that, with 14 µs on a network of 1000 members and 115 µs with 10,000 on the Mac laptop.

## Where the time goes

```sh
BLOOD_LINUX=DIR lab/docker.sh profile
```

| share of a node's processor time | Server: sends | receives | heart | ARM: sends | receives | heart |
|---|---|---|---|---|---|---|
| The system, for sending UDP (`sendmmsg`) | 40% | 17% | 53% | 32% | 6% | 29% |
| The system, for receiving UDP (`recvmmsg`) | 2% | 8% | 9% | 1% | 10% | 7% |
| The system, for the interface (`read` and `write`) | 26% | 41% | | 16% | 26% | |
| **The system, together** | **67%** | **66%** | **62%** | **49%** | **42%** | **36%** |
| Encryption | 13% | 12% | 25% | 40% | 45% | 56% |
| Everything else | 20% | 22% | 13% | 11% | 13% | 8% |

**The largest cost is that the system handles every packet by itself.** We hand it up to 64 packets in one call, which saves calls, but each
still goes through the whole network stack alone, and the interface takes one call for each frame. Linux can take many packets as one, and
that is what to do first. A second thread for packets would use more processors, and not less for each packet.

(The parts are rounded, and so do not always add up.) Both ends are in one machine here. So the time for `sendmmsg` has some of the work of
the receiving system in it, and `write` that of the program that gets the data. Between two machines these two are smaller.

### Rows of datagrams

Since then a node on Linux gives the system up to 8 datagrams for one peer as one message (`UDP_SEGMENT`). `tools/compare.sh` on the server,
with 14 rounds: 29% more Mbit/s out on the direct way and 18% through a heart, for 20% less processor time for each GB on both.

It does that only while nothing of its own waits in the machine. What waits says that the link is slower than we are, and there a row does
harm: a plain queue has a limit in packets and counts a row as one, so it takes in far more bytes, and a ping waits behind them all.
`lab/speed/queue.sh` looks into the queue. On the server, during an upload:

| | main before | rows always | rows while nothing waits |
|---|---|---|---|
| Ping, 100 Mbit/s with a plain queue | 92 ms | 153 ms | 92 ms |
| What waits there | 1.16 MB | 1.95 MB | 1.16 MB |
| Ping, 20 Mbit/s with fq_codel | 7.8 ms | 9.2 ms | 7.8 ms |
| Processor time of the sender at 300 Mbit/s, for each byte | 6.9 ns | 5.1 ns | 5.2 ns |

So a link that is full saves next to nothing. All of it is from network namespaces: we have not measured rows on a network card of metal.

Linux 7.0, and 7.1 before 7.1.5, get no rows, since they damage them on some network cards. `sendRows` in
[vein.conf](https://vein.nstlopez.com/docs/reference/settings/#veinconf) overrules that. The server has such a version, mended by its distribution, so to measure there set it to `true`.

## What rules cost

`blood bench core/switch/rules_bench.blood` sends a request of 1334 bytes and its answer through the switches of both ends, in a network of 100 members, without encryption. So
each number is four looks at a frame. Medians of five runs on the Mac laptop, while it had other things to do:

| rules | before answers were remembered, ns | with that, ns | with groups, ns |
|---|---|---|---|
| none | 95 | 100 | 95 |
| one that drops another port | 130 | 132 | 136 |
| both ways allowed by hand, and `drop` | 140 | 232 | 238 |
| one way allowed, and `drop` | the answer did not pass | 229 | 236 |
| the same behind 20 rules for another protocol | the answer did not pass | 331 | 343 |

No rule here names a group. The last column shows what it costs that one could. To remember what was opened costs some 23 ns for each look, and only in a network that [closes](SPEC.md#a-network-that-closes). To encrypt such a packet once takes 1000 ns on the
same machine. A rule for another protocol costs a little more than 1 ns.

## Has it become slower?

`tools/compare.sh OLD NEW` compares two revisions on one machine, and runs before each release. This is how well it does:

- **The same version twice**, ten times over, five on each machine: "No difference that can be seen" each time.
- **A version made slower on purpose.** It encrypts some packets a second time and throws that away:

  | one packet in | Server: processor time | found | ARM container: processor time | found |
  |---|---|---|---|---|
  | 2 | | not tried | 13% to 19% more | yes |
  | 4 | 2% to 4% more | yes | 6% to 10% more | yes |
  | 8 | 1% to 3% more | yes, by the speed through a heart | 3% to 4% more | yes |
  | 16 | 1% to 2% more | no | | not tried |

So it finds what costs 3% or 4% more, and sometimes less. It takes four minutes, after a minute or two for building. It looks at one TCP
connection between ordinary members, and so not at frames in two pieces, multicast, or what idle machines cost.

As an example, `31b4682` against `fa2e22c`, a day's work with second paths, a socket for each network card and frames in two pieces: no
difference, twice on each machine. On the ARM container the processor time for a gigabyte rose by 2.4% at most, and most likely by half a
percent.
