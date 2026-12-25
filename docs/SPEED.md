# How fast Vein is

Measured on 25 December 2026 with Vein 0.1.0 at commit `0bf67ba`, built with Blood 0.0.22. Every number here comes from a command that is
written beside it. They are for comparing: your machines and your line will give others.

In short: a direct connection carries about 1.1 Gbit/s on an old server and 3.4 on an Apple M1 Max, and through a heart 0.9 and 2.1. A
Windows PC that sends fills its card of 1 Gbit/s. Vein adds less than a millisecond to a ping, and a node takes 6 to 17 MB of memory. The WireGuard of
the Linux kernel is about two and a half times as fast on the server.

A heart limits what it passes on for machines that are on none of its networks, to 10 Mbit/s for each unless its owner says otherwise. The
hearts here have the network themselves, so nothing of that is in the numbers.

## Machines

| | what it is |
|---|---|
| **Server** | A virtual machine with 4 processors on an old x86-64 server, Linux 7.0 |
| **ARM container** | Linux 7.0 on arm64, in Docker on a Mac with an M1 Max, 10 processors |
| **Windows PC** | Windows 11 on a Ryzen 7 9800X3D, with a network card of 1 Gbit/s |
| **Mac** | Not measured. Making an interface takes an administrator, and we had none there. The ARM container runs on the same processor, but it is Linux |
| **Small ARM board** | Not measured. We have none |

If you have one of the last two, or anything else, run the commands below and send us what they print.

## One machine, both ends

On Linux, a small internet inside one machine. Its processors do the work of the sender, the receiver and the heart, and nothing limits the
links. So this shows what the program costs, and not what a line carries.

```sh
BLOOD_LINUX=DIR lab/docker.sh speed
```

DIR has the Linux `blood` for the machine, and `tools/ci/get-blood.sh DIR linux-x86_64` or `linux-arm64` fills it. It takes about a minute
after the build.

**Server**

| | out, Mbit/s | in, Mbit/s | ping, ms | under load, ms | processor, s per GB |
|---|---|---|---|---|---|
| No tunnel | 27,378 | 28,718 | 0.04 | 0.01 | |
| WireGuard | 2826 | 2636 | 0.38 | 1.20 | not known |
| Vein, direct | 1143 | 1180 | 0.32 | 6.16 | 12.5 |
| Vein, through a heart | 917 | 940 | 0.56 | 6.41 | 23.3 |
| Vein, through a heart over TCP | 1143 | 966 | 0.52 | 6.53 | 19.6 |

A node had 7 MB of memory after that.

**ARM container**

| | out, Mbit/s | in, Mbit/s | ping, ms | under load, ms | processor, s per GB |
|---|---|---|---|---|---|
| No tunnel | 108,715 | 138,295 | 0.06 | 0.01 | |
| WireGuard | 2278 | 2256 | 0.45 | 1.56 | not known |
| Vein, direct | 3361 | 2980 | 0.44 | 2.41 | 4.7 |
| Vein, through a heart | 2206 | 2031 | 0.72 | 4.32 | 10.9 |
| Vein, through a heart over TCP | 2577 | 2151 | 0.64 | 3.73 | 9.4 |

A node had 6 MB of memory after that.

Each number is the middle one of three runs. The Mac under the ARM container had other work at the same time. One of fifteen runs there had
only 1005 Mbit/s on the direct way, with twice the processor time, while the other ways were as always. We do not know why.

- *out* and *in* are TCP with one connection, from the side of the one that measures.
- *under load* is the round trip of a ping while that connection takes all it can get.
- *processor* is the time that all nodes on the way have used, two or three of them, for a gigabyte.
- **No tunnel** never leaves the kernel, which hands over 64 KB at a time. **WireGuard** is the one in the Linux kernel. It may use all
  processors, and a node of Vein uses one.

## Windows

The Windows PC against a Linux member on the same cable, which was the ARM container. Here the card and the cable are real.

| | connections | out, Mbit/s | in, Mbit/s | round trip, ms | processor, s per GB |
|---|---|---|---|---|---|
| Without Vein | 1 | 951 | 945 | 1.1 | |
| Without Vein | 16 | 962 | 943 | 1.0 | |
| Vein, direct | 16 | 900 | at least 668 | 1.1 | 4.3 |

`vein.exe` had 17 MB of memory.

**What these numbers are worth.** The way into and out of a container on a Mac loses packets, with Vein or without: about 1% of what came
in, and about a fifth of what went out. One TCP connection gets slow from that, whoever loses the packets, and had only 101 Mbit/s out. 16
of them together fill the card. For *in* even they had only 252, so the table has the best round of an earlier run, and says *at least*.
**For real numbers the other end has to be a Linux machine of its own on the same cable.** We had none.

*Processor* is that of `vein.exe`. What Windows and the driver of the adapter do is not in it.

On the Linux member, with a network whose ID is NET: `python3 lab/load.py serve`. On Windows, as an administrator, after `vein join NET`:

```powershell
powershell -ExecutionPolicy Bypass -File lab\windows\speed.ps1 -Tunnel ADDRESS_IN_THE_NETWORK -Bare ADDRESS_ON_THE_LAN
```

If the other end is a container on a Mac after all, do not let Docker pass on the UDP port: it lost up to 7% of plain UDP packets without
any Vein. `lab/windows/forward.c` does that job, and lost less, but see above.

## The size of a network

What happens when the operator changes the name of one member. The signed list goes to all of them each time, as a whole.

```sh
BLOOD_LINUX=DIR lab/docker.sh size
```

| members | the list, KB | the controller sends, MB | all have it after, s | its processor, ms | memory of a member, MB | of the controller, MB |
|---|---|---|---|---|---|---|
| Server: 10 | 0.9 | 0.01 | 0.01 | 1 | 6.8 | 6.8 |
| 100 | 7.2 | 0.82 | 0.03 | 10 | 7.0 | 7.5 |
| 1000 | 70.2 | **80** | 1.50 | 876 | 9.0 | 12.4 |
| ARM container: 10 | 0.8 | 0.01 | 0.01 | 1 | 6.1 | 6.1 |
| 100 | 7.2 | 0.82 | 0.03 | 9 | 6.3 | 6.7 |
| 1000 | 70.2 | **79** | 1.30 | 490 | 8.4 | 11.9 |

So ten times the members make a change a hundred times as dear.

- One member is a real node. The others are the real engine with a socket and a session each, but many of them in one program.
- The controller is the heart as well, as in our container, and nothing limits the links. **On a real line the time is what the line
  needs:** 80 MB take 6 s at 100 Mbit/s, and a minute at 10.
- An open network lets newcomers in at most once every 3 seconds, so a crowd does not cause a change for each.
- What idle machines cost a heart is in [ARTERIES.md](ARTERIES.md#a-heart-for-many).

## Where the time goes

```sh
BLOOD_LINUX=DIR lab/docker.sh profile
```

| share of a node's processor time | Server: sends | receives | heart | ARM: sends | receives | heart |
|---|---|---|---|---|---|---|
| The system, for sending UDP (`sendmmsg`) | 39% | 15% | 54% | 33% | 5% | 28% |
| The system, for receiving UDP (`recvmmsg`) | 3% | 8% | 9% | 1% | 7% | 6% |
| The system, for the interface (`read` and `write`) | 26% | 41% | | 15% | 25% | |
| **The system, together** | **68%** | **64%** | **64%** | **48%** | **37%** | **34%** |
| Encryption | 13% | 13% | 24% | 40% | 50% | 59% |
| Everything else | 19% | 23% | 12% | 12% | 13% | 7% |

**The largest cost is that the system handles every packet by itself.** We hand it up to 64 packets in one call, which saves calls, but each
still goes through the whole network stack alone, and the interface takes one call for each frame. Linux can take many packets as one, and
that is what to do first. A second thread for packets would use more processors, and not less for each packet.

Both ends are in one machine here. So the time for `sendmmsg` has some of the work of the receiving system in it, and `write` that of the
program that gets the data. Between two machines these two are smaller.

## Has it become slower?

`tools/compare.sh OLD NEW` compares two revisions on one machine, and runs before each release. This is how well it does:

@@COMPARE@@