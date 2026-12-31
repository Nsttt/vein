---
title: Node configuration and state files
description: Configure a node in vein.conf and locate its identity, network settings and backups.
---

You need none of these settings to use Vein. What a network may do on your machine is not here, but in
[What a network may do](/docs/machine/permissions/). The settings of the page are in [`console.conf`](/docs/network/console/#consoleconf).

## The state directory

A node keeps everything in one directory:

| system | directory |
|---|---|
| Linux, and the container | `/var/lib/vein` |
| A UniFi gateway | `/data/vein/state` |
| macOS | `/Library/Application Support/Vein` |
| Windows | `C:\ProgramData\Vein` |

## vein.conf

This file has the settings of one machine. Make it in the state directory, as JSON. Every key may be left out:

```json
{
  "advertise": ["203.0.113.7:9797"],
  "machineName": "nas"
}
```

Vein reads it at the start. So restart it after a change, and look whether it says that something is wrong:

```sh
sudo vein service stop && sudo vein service start
sudo vein status
```

:::note
With an unknown key or a wrong value, the node still starts, with all defaults, and `vein status` names the mistake. Until you mend it, the machine says
nothing about itself. And if the file names `ownHeartsOnly` and does not say `false`, that counts all the same.
:::

`--port` and `--advertise` win over the file.

<a id="being-reached"></a>

### Connectivity

| Key | Default | Effect |
|---|---|---|
| `port` | 9797 | the UDP port, and the TCP port of the local API. 0 picks one |
| `advertise` | `[]` | `"IP:PORT"` that reach this node from outside, for a [port forward](/docs/start/troubleshooting/#forward-a-port-by-hand) made by hand |
| `portMapping` | `true` | asks the router to send the port to us |
| `tcpFallback` | `true` | talks to hearts over TCP where UDP is blocked. A heart also listens for nodes that do |
| `interfacePrefix` | `"vein"` | what the names of our interfaces on Linux start with. `"tapvein"` is for a system that takes the addresses from interfaces that it does not know, such as [TrueNAS](/docs/machine/truenas/) |
| `interfacePrefixBlacklist` | `[]` | never reaches peers through interfaces whose names start so |
| `interfacePrefixEmergency` | `[]` | uses interfaces whose names start so only when nothing answers on any other. `["wwan"]` saves mobile data that costs money |
| `sendRows` | Automatic | only on Linux: whether to give the system several datagrams for one peer as one message, which saves processor time. [Below](/docs/reference/settings/#sendrows) is when to set it |

<a id="what-it-says-about-itself"></a>

### Machine name and reporting

| Key | Default | Effect |
|---|---|---|
| `machineName` | First part of the system host name (empty for `localhost`) | Set a name to report it to controllers. Set `""` to withhold the name, operating system and Vein version. The node still reports which network settings it supports. |
| `reports` | `true` | when a route of a network leads through this machine, tells the controller whether the system forwards. `false` also turns off `reportLinks` |
| `reportLinks` | `true` | when a network asks for it, tells its controller once a minute which members this machine has talked to, and how it reaches them |

### Hearts

| Key | Default | Effect |
|---|---|---|
| `ownHeartsOnly` | `false` | uses [only your own hearts](/docs/hearts/#only-your-own-hearts), and none of the aorta |

For a machine that is a heart. [Run your own heart](/docs/hearts/run-a-heart/#run-a-heart-for-many) says when to change these:

| Key | Default | Effect |
|---|---|---|
| `tcpPorts` | `[]` | where it listens on TCP beside its own port. Give it 443 if nothing else there needs it |
| `maxClients` | 4096 | how many machines it keeps at one time, up to 65536. Members of the networks that it controls or is on do not count |
| `relayMbit` | 10 | what it passes on for each stranger, in Mbit/s. 0 is no limit |
| `relayTotalMbit` | 100 | the same for all strangers together |
| `relayStrangers` | `true` | whether it passes on anything between two strangers |

A stranger here is a machine that is on none of the heart's networks. A heart on a server of its own knows no members, so to it yours are strangers too.

<a id="copies-and-updates"></a>

### Backups and updates

| Key | Default | Effect |
|---|---|---|
| `backupDirectory` | `backups/` in the state directory | the whole path of a directory for the [backups of a controller](/docs/network/lost-controller/#turn-on-backups), in place of `backups` in the state directory |
| `newerFrom` | Vein release list | `"https://..."`: where to ask for the newest release, for whoever makes packages of their own. The keys for it go into the file `release-signers`, in the form of `docs/release-signers`, and count in place of ours |

### The local API

| Key | Default | Effect |
|---|---|---|
| `apiListen` | Disabled | `"IP:PORT"`: the [local API](/docs/reference/api/#from-another-machine-or-a-container) also listens here, for other machines |
| `allowManagementFrom` | `[]` | addresses and ranges that get an answer there. They need a token too |

These two go together, and one without the other is a mistake. While the node cannot listen there, it tries again every 5 seconds, and `vein status` says why.

### sendRows

Leave it out, and Vein decides by the kernel: yes, unless it is a 7.0 or a 7.1 before 7.1.5. Those damage such rows on some network cards.

- Say `true` if your distribution has mended its 7.0.
- Say `false` if sending is far slower than it should be.

## Files

These are in the state directory. You write only `vein.conf`, and leave the rest to Vein.

| File or directory | Purpose |
|---|---|
| `identity` | the keys of this node. Whoever has them is this machine, so keep them secret |
| `vein.conf` | [settings](/docs/reference/settings/#veinconf) that you write |
| `hosted/` | the networks that it controls. Nobody can change them without this, so [turn on backups](/docs/network/lost-controller/#turn-on-backups) |
| `networks/`, `local.json` | the networks that it is on, and what they may do |
| `aorta`, `arteries.d/ID.artery`, `ID.older` beside it, `grafts.json`, `hearts` | the [hearts](/docs/hearts/) that it uses |
| `authtoken.secret`, `controllertoken.secret`, `usertoken.secret` | tokens for the [local API](/docs/reference/api/#reaching-it) |
| `backups.json`, `backups/` | who can read the encrypted backups of a controller, and the last seven of them |
| `before-restore/` | what was here before a backup was restored |
| `changes.json` | who changed what in the networks that it controls |
| `handed/` | networks that it controlled until they were handed over |
| `machines.json` | machines to [wake](/docs/reach/wake/) |
| `invites.json` | invites that were used. Of a pre-approved one only a hash |
| `blocked.json` | addresses that a heart takes nothing from |
| `places.json` | where members were last reached |
| `newer.json`, `release-signers` | what it heard of the newest release, and the keys to trust for that in place of ours |
