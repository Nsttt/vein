---
title: Heart deployment
description: Run a heart on a public server, distribute its signed list and monitor client capacity.
---

You need no heart of your own, since [a common one](/docs/hearts/#the-common-heart) comes with Vein. With your own:

- What has no direct path has your line to itself.
- Your machines use the common heart only when yours does not answer, or for somebody who is not at yours.
- With [one more setting](/docs/hearts/#only-your-own-hearts) they never use the common one, and nobody else learns whom they talk to.

## Before you start

- A small server with a public address, and best with nothing else on it.
- [Vein installed](/docs/start/install/) there.
- Port 9797 open for UDP and TCP in its firewall, and at its provider.

<a id="1-make-a-list-of-your-hearts"></a>

## 1. Create and sign an artery

An **artery** is a signed list of hearts. Make one on the server, with its public address:

```sh
sudo -i
vein artery init 203.0.113.7:9797
vein artery sign artery.json
mv *.artery /var/lib/vein/arteries.d/
vein graft $(vein id | awk '/^address/ {print $2}')
```

`vein artery sign` prints the command for other machines, which starts with `vein graft`. Keep it for the next step.

<a id="2-tell-your-machines"></a>

## 2. Add the artery to each node

Run that command on the machine that controls your networks. From then on, all its invites have your heart in them. In the container:

```sh
docker compose exec node vein graft ID KEY@203.0.113.7:9797
```

Machines that are on your networks already need it too, so run it on each of them:

```sh
sudo vein graft ID KEY@203.0.113.7:9797
```

<a id="3-put-the-two-keys-away"></a>

## 3. Secure the signing keys

Copy `artery.json` and `artery-next.json` to safe places, not the same one. Then delete both on the server. The first has your list, and the second the
key that signs the next version of it. [Artery signing keys](/docs/hearts/#artery-signing-keys) says why there are two.

## See whether it works

`sudo vein arteries` on another machine lists your artery. `sudo vein status` on the heart shows how many clients it has.

## Change the list

To add a heart, or to replace one:

1. Put `artery.json` and `artery-next.json` into one directory.
2. Edit the list in `artery.json`. It can have up to 4 hearts, with up to 8 addresses each.
3. Run `vein artery sign artery.json`. This also makes a new `artery-next.json`, for the time after.
4. Copy the signed file to `/var/lib/vein/arteries.d/` on one heart, and run `sudo vein graft ID` there. The other machines get it by themselves.
5. Put the two files away again, apart from each other.

### Move your only heart

Do not take the old one off at once, or machines lose their way:

1. Put the new heart on the list beside the old one, and sign it.
2. Wait until everybody has the list. That takes ten minutes for machines that are on.
3. Take the old one off the list, and sign again.
4. Switch it off a few weeks later, for the machines that were off meanwhile.

A machine that was off all that time knows only the old heart. Give it the signed file, or graft it again.

## Serve machines where UDP is blocked

Many networks that block UDP allow little but the web, so nodes also try TCP port 443. Put this into [`vein.conf`](/docs/reference/settings/#veinconf) on the heart, and
open that port too:

```json
{ "tcpPorts": [443] }
```

<a id="run-a-heart-for-many"></a>

## Capacity and rate limits

A heart keeps 4096 machines at one time, beside the members of the networks that it controls or is on. `maxClients` in `vein.conf` makes room for up to
65,536:

```json
{ "maxClients": 10000 }
```

When all places are taken, a new machine pushes out a stranger. That is first one that never finished its handshake, and then the quietest from the
address that has the most.

**It limits what it passes on:** 10 Mbit/s for each machine and 100 Mbit/s for all together. A heart on a server of its own knows no members, so this
counts for your machines too. If your pairs often have no direct path, raise `relayMbit` and `relayTotalMbit`.

<a id="see-how-full-it-is"></a>

### Monitor client capacity

`sudo vein status` has the totals, without anybody's address:

```
heart: 812 clients, 830 of 4096 places taken, 17 strangers had to make room. 1.2 GB passed on, 3.4 MB dropped for a limit
```

<a id="turn-somebody-away"></a>

### Block IP addresses

This counts from the next packet on, and stays after a restart:

```sh
sudo vein block 203.0.113.7
sudo vein block 2001:db8:5::/48
sudo vein blocked
sudo vein unblock 203.0.113.7
```

It goes by the IP address, since anybody can make new keys. Everybody behind that address is turned away, so think of large offices and mobile networks.

<a id="what-idle-machines-cost"></a>

### Resource usage for idle clients

`lab/speed/many.sh` plays 10,000 idle machines, each with its own keys, address and port. On one x86-64 virtual machine, on 25 December 2026:

| | nobody there | 10,000 idle machines | each of them |
|---|---|---|---|
| processor | 0.0% of one | 5.2% of one | |
| memory | 7 MB | 48 MB | 4 kB |
| packets | | 688 a second in, and as many out | one each way every 15 seconds |
| line | | 0.7 Mbit/s in, and as much out | 44 MB a month, both ways together |

What the heart passes on comes on top, and is usually far more. A machine that reaches the heart over both IPv4 and IPv6 sends about twice as much. All of
them together come to 440 GB a month, which matters where a server pays for traffic.

The [second key exchange](https://github.com/Nsttt/vein/blob/main/docs/SPEC.md#the-second-key-exchange) adds to that. This was measured on an arm64 container, before the exchange also had the lasting
keys, which take about twice the bytes and the processor time:

| 10,000 idle machines | without it | with it |
|---|---|---|
| processor while they all come | 3.8 s | 6.5 s |
| processor after that | 11.3% of one | 12.9% of one |
| memory, soon after they came | 47 MB | 63 MB |

Each machine makes a new key with its heart once in 50 minutes, which is 4.7 kB both ways together. For all of them that is another 0.06 Mbit/s each way.
