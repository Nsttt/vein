# Commands and settings

`vein help` lists every command, and says which have `--json`, for scripts. The [guide](GUIDE.md) shows most of them at work.

## Commands

```
vein status | info                 how this machine is, --json for the API's answer
vein peers | networks | arteries   (aliases listpeers, listnetworks, listmoons)
vein path NAME                     why a member is reached through a heart or not at all, what would help, and where it was looked for
vein join INVITE | NETWORK | -     an invite also grafts to the artery it names, or checks the aorta. It waits a moment, and says whether the machine is in or somebody has to let it in. - reads it from standard input
vein leave NETWORK
vein health                        fails unless a heart answers and the networks in $VEIN_JOIN are up
vein watch                         a line of JSON with how the machine is, and one whenever that changes
vein newer [on|off|read FILE]      asks whether there is a newer Vein, has the app do it once a day, or reads the signed list from a file
vein check FILE                    whether a package is ours, by the signed list beside it
vein app allow [USER] | forbid USER | list
                                   who may use the app in the tray, and all of the commands above but peers and path without
                                   administrator rights
vein set NETWORK allowDefault=1    vein get NETWORK SETTING
vein set NETWORK on=0              turns the network off on this machine without leaving it. on=1 turns it on again
vein set NETWORK preferForGames=1  broadcasts and multicasts of programs that name no interface go to this network. One at a time, not on a Mac
vein set NETWORK allowWake=1       members of that network may have this machine wake others on its LANs
vein wake MAC|NAME [via MEMBER]    through that member, or without one through every member who bridges
vein wake save NAME MAC [via MEMBER] | list | forget NAME
vein start-with FILE               gives a node that has never run the signed list of common hearts in FILE. Installers do this
vein graft ID [SEED] | sever ID    (aliases orbit, deorbit)
vein artery init [HOST:PORT]...    makes artery.json with this node as the first heart and a new signing key, and artery-next.json with the one for the next version
vein artery sign artery.json       writes ID.artery
vein artery init --aorta ...       makes aorta.json and aorta-next.json, and vein artery sign aorta.json writes aorta
vein net ...                       net new NAME SUBNET [open] [closed], net allow, net deny, net members, net log [NET], net invite NET [once [NAME] | hour | list | take-back ID], net expect NET ADDRESS [NAME], net ignore NET ADDRESS,
                                   net about NET TEXT, net owner NET MEMBER NAME, net until NET MEMBER 7d|12h|forever, net groups NET [add|del NAME | rename NAME NEW], net group NET MEMBER [NAME...],
                                   net rules NET [FILE], net test NET FROM TO ping | tcp PORT | udp PORT,
                                   net hide NET [on|off], net sees NET MEMBER, net whole NET MEMBER on|off,
                                   net subnet NET SUBNET [PLAN],
                                   net route NET add|del TARGET [via IP], net dns NET DOMAIN IP...,
                                   net broadcast NET on|off, net links NET [on|off],
                                   net strangers NET [30d|12h|forever],
                                   net rush NET [on|off|over], net replace NET MEMBER NEW, net rival NET [theirs|ours],
                                   net limit NET [30d|12h|never]
vein copy                          how the encrypted copies of a controller go. copy init makes the key for them, copy key KEY names it, then
                                   copy every HOURS, copy now, and copy restore FILE KEYFILE on a new machine: see CONSOLE.md
vein handover init                 makes handover.json, the key that can give a network another controller
vein handover sign FILE REQUEST    signs what `net take NET` prints. net handover NET [KEY] names the key, net take HANDOVER uses it
vein service install | uninstall | start | stop | status
vein console [user ...]            the page with a login, which runs in a container: see CONSOLE.md
vein block|unblock RANGE, blocked  take nothing from an IP address or a range, for whoever runs a heart
vein up                            runs in the foreground. $VEIN_JOIN has invites, and each is used once
```

## What a network may do to a machine

`vein set NETWORK SETTING=1` or `=0` counts for this machine only.

| setting | at first | |
|---|---|---|
| `allowManaged` | on | the network sets addresses and routes in private ranges. Off: neither |
| `allowGlobal` | off | also addresses and routes outside private ranges |
| `allowDefault` | off | also a default route. It is set as two halves, so that the old one stays, and the hearts and direct peers are still reached through the old gateway |
| `allowDNS` | off | names in the domain of the network are looked up there: at its name servers, or in this node if it has none |
| `on` | on | the network is up on this machine. Off, nothing is sent for it, nobody on it sees this machine, and its settings stay. The app has it as *On* in the menu of the network. In `local.json` it is `"off": true` |
| `preferForGames` | off | broadcasts and multicasts of programs that name no interface go to this network. One network at a time |
| `allowWake` | off | members may have this machine wake others on its LANs |

A network never gets the machine's own LAN or router, and a name server of the machine only with `allowDNS`. [SPEC.md](SPEC.md#what-a-controller-can-do-to-a-members-routing)
has the details.

## Files

The state directory is `/var/lib/vein` on Linux, `/Library/Application Support/Vein` on macOS and `C:\ProgramData\Vein` on Windows.

| | |
|---|---|
| `identity` | the keys of this node. Whoever has them is this machine |
| `vein.conf` | [settings](#veinconf) that you write |
| `authtoken.secret`, `controllertoken.secret`, `usertoken.secret` | tokens for the [local API](API.md#reaching-it) |
| `aorta`, `arteries.d/ID.artery`, `ID.older` beside it, `grafts.json`, `hearts` | the [hearts](ARTERIES.md) that it uses |
| `networks/`, `local.json` | networks that it is on, and what they may do |
| `hosted/` | networks that it controls. Without it nobody can change them any more, so have [copies](CONSOLE.md#start) made |
| `copies.json`, `copies/` | who can read the encrypted copies of a controller, and the last seven of them |
| `before-restore/` | what was here before a copy was put back |
| `changes.json` | who changed what in the networks that it controls, for `vein net log` |
| `handed/` | networks that it controlled until they were handed over |
| `newer.json`, `release-signers` | what it heard of the newest release, and the keys to trust for that in place of ours |
| `machines.json`, `invites.json`, `blocked.json`, `places.json` | names of machines to wake, invites that were used, blocked addresses, and where members were last reached |

## vein.conf

Settings of this machine, for a node that runs as a service. JSON, read at the start. Every key may be left out.

| key | default | |
|---|---|---|
| `port` | 9797 | UDP port, and TCP port of the local API. 0 picks one |
| `advertise` | `[]` | `"IP:PORT"` that reach this node from outside, for a port forward made by hand |
| `tcpFallback` | `true` | talk to hearts over TCP where UDP is blocked, and as a heart listen for nodes that do |
| `tcpPorts` | `[]` | where a heart listens on TCP beside its own port. Give it 443 if nothing else there needs it |
| `portMapping` | `true` | ask the router to send the port to us |
| `relayMbit` | 10 | what a heart passes on for each machine that is on none of its networks, in Mbit/s. 0 is no limit |
| `relayTotalMbit` | 100 | the same for all of them together |
| `relayStrangers` | `true` | whether it passes on anything between machines that are both on none of its networks |
| `maxClients` | 4096 | how many machines a heart keeps at one time, from 4096 to 65536, beside the members of the networks that it controls or is on. They take memory only once they are there |
| `ownHeartsOnly` | `false` | use only the hearts of the arteries of this node and those set by hand. It does not read the file `aorta`, so nothing goes to those hearts |
| `machineName` | | what the controllers of its networks hear, in place of the first part of the host name. Empty sends them neither a name nor the system and the version of Vein. Which newer settings of a network it can read they hear all the same |
| `reports` | `true` | when a route of a network leads through this machine, tell the controller of that network whether the system forwards IPv4 and IPv6. `false` also refuses what the next one does |
| `reportLinks` | `true` | when a network asks for it, tell its controller once a minute which of its members this machine has talked to, and how it reaches them. `vein networks` says whether one asks |
| `newerFrom` | | `"https://..."`: where to ask for the list of the newest release, for whoever makes packages of their own. The public keys for that go into the file `release-signers` in the state directory, in the form of `docs/release-signers`, and then count in place of ours |
| `sendRows` | | only on Linux: whether to give the system several datagrams for one peer as one message, which saves processor time. Without this key it does so unless the kernel is a 7.0 or a 7.1 before 7.1.5: those damage such rows on some network cards. Say `true` if your distribution has mended its 7.0, and `false` if sending is far slower than it should be |
| `interfacePrefixBlacklist` | `[]` | never reach peers through interfaces whose names start so |
| `copyDirectory` | | the whole path of a directory for the encrypted copies of a controller, in place of `copies` in the state directory |
| `interfacePrefixEmergency` | `[]` | use interfaces whose names start so only when nothing answers on any other. For mobile data that costs money |
| `apiListen` | | `"IP:PORT"`: the local API also listens here, for other machines. One address of this machine, and a port of its own |
| `allowManagementFrom` | `[]` | addresses and ranges that get an answer there. Nobody else does, and these need a token too |

The last two go together, and one without the other is a mistake. There any `Host` will do, a request with an `Origin` is
refused. While the node cannot listen there, it tries again every 5 seconds and `problems` says why.

`--port` and `--advertise` win over the file. An unknown key or a wrong value is an error that names it, but the node still
starts, with all defaults, and `vein status` shows the problem. Three are different. While the file has a mistake, the node says nothing about
itself, since `machineName`, `reports` or `reportLinks` may have asked for that. And if the file names `ownHeartsOnly`, even with a slip in the name, and does not say `false`, that
counts: a packet to a heart of the aorta cannot be taken back.

Members of a network that the heart controls or is on have no limit. A heart on a server of its own knows no members, so to it every
machine is a stranger, yours too: raise the limits there if your pairs are often relayed. An open network makes a member of whoever
joins it.

GET /status has `ownHeartsOnly`, and more for this: `clients`, `places`, `maxClients`, `pushedOut`, `relayedBytes`, `relayRefusedBytes`, `blockedRanges` and `blockedPackets` for a heart, `tcpFallbackActive`, `portMapping` (what the router does, in words), `mappedEndpoint`, `keptOpenings` and
`problems`. A path in GET /peer has `tcp`.
