---
title: UniFi gateways
description: Install Vein on a UniFi gateway and route traffic to its LANs.
---

A UniFi gateway, such as a Dream Machine, is where all LANs of a home or an office meet. With Vein on it, your laptop reaches each of them from
anywhere, and nothing else there needs Vein. It stays installed when UniFi updates its firmware.

## Before you start

- **A gateway with a recent UniFi OS.** The installer changes nothing and says so if the system is too old, or cannot run Vein at all. That is so on
  UniFi's video recorders and storage.
- **SSH to the gateway,** which you turn on in the settings of its console. Try it from the LAN first: that is your way back in if something goes wrong.
- **A network,** and the right to approve machines on it. See [Create a network](/docs/start/first-network/).
- **Rules, if you have closed your LANs from each other.** The firewall zones of UniFi do not see what comes in through Vein. So every member reaches every
  LAN that you add a route to, and the page of UniFi does not show it. [Rules](/docs/network/rules/) of the network decide who may reach what.

<a id="1-install-it"></a>

## 1. Install Vein

With `192.168.1.1` as the address of the gateway:

```sh
ssh root@192.168.1.1
```

Then on the gateway:

```sh
curl -fsSL https://vein.nstlopez.com/install.sh | sh
```

It loads the package, [checks our signature](/docs/start/install/#package-verification), and installs it into `/data/vein`.

## 2. Join your network

On the gateway, and then approve it as you do any other machine:

```sh
vein join INVITE
```

<a id="3-lead-to-the-lans"></a>

## 3. Add LAN routes

On the controller. `10.77.0.5` is the address of the gateway on your network, and each LAN takes a line:

```sh
vein net route home add 192.168.1.0/24 via 10.77.0.5
vein net route home add 192.168.20.0/24 via 10.77.0.5
```

The gateway forwards packets already, and the machines on its LANs send their answers to it anyway. So the other steps of [a route](/docs/reach/routes/) are not
needed here.

## See whether it works

From another member, somewhere else:

```sh
ping 192.168.1.1
```

Then open something on a machine behind it, such as the page of a printer. A ping to that machine can fail although all is well:

### If UniFi blocks what comes through Vein

UniFi's intrusion prevention knows only its own LANs, and takes your network for strangers. If it is on, it may block the ping of a Linux machine to a LAN after the first
answer, and SSH after five new connections within two minutes. Both last for five minutes, for these two machines and nobody else.

The settings of UniFi have a list of what intrusion prevention leaves out. Your network's range there, such as `10.77.0.0/24`, ends that.
It then no longer looks at what your members send.

<a id="how-fast-it-is"></a>

## Measured throughput

A Dream Machine Pro Max carried about 230 Mbit/s through Vein, and one of its four processor cores was busy with that. The other three were left for UniFi.

## After a firmware update

Vein is on its networks again by itself, as the same member. If it ever is not, this puts back what is missing:

```sh
sh /data/vein/install.sh
```

Everything of Vein is in `/data/vein`, the part of the disk that an update leaves alone. Its identity and its networks are in `/data/vein/state`. Outside of that
there are only the service and a line that brings back the command `vein`, both in `/etc`.

<a id="if-something-goes-wrong"></a>

## Troubleshooting

Vein changes no bridge, no firewall and no name server of UniFi. From the LAN, `ssh root@192.168.1.1` still works, and there `vein service stop`
takes the gateway off all networks of Vein until its next restart.

## Update and remove

To update, do step 1 again. To remove it:

| keep the identity | remove everything |
|---|---|
| `sh /data/vein/install.sh uninstall` | `sh /data/vein/install.sh purge` |

<a id="what-does-not-work"></a>

## Platform limitations

- **Names.** A network's [names and name servers](/docs/reach/names/) do nothing on the gateway itself. Other members have them.
- **A bridge that lasts.** UniFi makes its bridges anew when you change a network on its page, and does not know of Vein's interface. So take a route here, and
  [bridge](/docs/reach/bridge/) on another machine.
