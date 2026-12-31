---
title: CLI commands
description: Inspect a node, join a network or manage one from the controller with the vein command.
---

Run `vein help` for the syntax supported by your installed version. On Linux and macOS, prefix administrative commands with
`sudo`. On Windows, run PowerShell as administrator. Users with [desktop app access](/docs/machine/app/#local-user-access)
can run the app's operations without administrator rights.

| To list… | Run | Where |
|---|---|---|
| Networks this machine has joined | `vein networks` | On the member |
| Networks this node controls | `vein net list` | On the controller |
| Members and pending requests | `vein net members NETWORK` | On the controller |

With Docker Compose, run node commands as `docker compose exec node vein …` in the directory containing `compose.yaml`.
The controller can manage a network without joining it.

| Argument | Accepted value |
|---|---|
| `NETWORK` | 20-character network ID from `vein networks`. On the controller, `vein net` also accepts a network name. |
| `ADDRESS` | 16-character node address from `vein id` on that machine. Compare it with the pending request before approval. |
| `MEMBER`, `FROM`, `TO` | Member address or unambiguous member name. Commands that require an address are marked `ADDRESS` below, even if CLI help calls it `MEMBER`. |
| `IP` | IPv4 address assigned on the network. |
| `INVITE` | Complete invite from the network operator. Use `vein join -` for pre-approved invites to avoid shell history. |

<a id="see-how-it-is"></a>

## Status and diagnostics

| Command | Result |
|---|---|
| `vein status` | Node status, current problems and, on a heart, client and traffic counters. |
| `vein networks` | Local memberships, interfaces, assigned addresses, status, refused routes and dropped frames. |
| `vein peers` | Peers and their paths, direct or relayed through a heart. |
| `vein path NAME` | Path to a member by name, address or IP address. Includes the attempted endpoints and a suggested action if available. |
| `vein id` | This node's address and the public key used to identify it as a heart. |
| `vein health` | Fails if no heart responds or a network in `VEIN_JOIN` is down. Used by Docker. |
| `vein watch` | Prints one line of JSON on startup and another when state changes. Omit `--json`. |

For a network with `waiting for approval` in the **STATUS** column, follow [Troubleshooting](/docs/start/troubleshooting/#a-machine-cannot-join).

## Join and leave

| Command | Effect |
|---|---|
| `vein join INVITE` | Request membership. Verify approval and interface state with `vein networks`. |
| `vein join NETWORK` | the same with only the ID, if this machine can find the controller already |
| `vein join -` | reads the invite from standard input, so that a pre-approved one does not stay in the history of the shell |
| `vein leave NETWORK` | leaves it |
| `vein set NETWORK on=0` | turns it off here without leaving it. `on=1` turns it on again |
| `vein set NETWORK SETTING=1` | Enable a setting on this machine. Use `=0` to disable it. See [Network permissions](/docs/machine/permissions/#permission-settings) for available settings. |
| `vein get NETWORK SETTING` | Print `1` for enabled or `0` for disabled on this machine. |

## Wake machines

See [Wake-on-LAN](/docs/reach/wake/) for setup and verification.

| Command | Effect |
|---|---|
| `vein wake NAME` | wakes a machine that you saved |
| `vein wake MAC via MEMBER` | wakes one in the LAN of a member. Without `via` it asks every member who bridges |
| `vein wake save NAME MAC [via MEMBER]` | saves one under a name, on this machine alone |
| `vein wake list` | what is saved |
| `vein wake forget NAME` | forgets one |

## Update

| Command | Effect |
|---|---|
| `vein newer` | asks once whether there is a newer version |
| `vein newer on` | has the app in the tray ask once a day. `off` stops it |
| `vein newer read FILE` | reads the signed list from a file, for a machine without internet. `FILE.sig` has to be beside it |
| `vein check FILE` | whether a package is ours. `vein-release.txt` and `vein-release.txt.sig` have to be beside it |

## Run the node

| Command | Effect |
|---|---|
| `vein service install` | runs Vein from now on, also after a restart. `uninstall`, `start`, `stop` and `status` do what they say |
| `vein up` | runs it here, until Ctrl-C. It joins the invites in `VEIN_JOIN`, and uses each once |
| `vein start-with FILE` | gives a node that has never run the signed list of common hearts in FILE. Installers do this |
| `vein take-back` | closes what Vein opened in a router that keeps ports open forever, and on Linux removes the interfaces that Vein left. An uninstall does this too |
| `vein app allow [USER]` | lets a user join and leave networks without administrator rights |
| `vein app forbid USER` | takes that back |
| `vein app list` | who may do it |

`vein up` takes `--heart KEY@HOST:PORT`, `--serve-heart`, `--port N` and `--advertise IP:PORT`.

## Hearts

See [Heart deployment](/docs/hearts/run-a-heart/) for setup and monitoring.

| Command | Effect |
|---|---|
| `vein arteries` | the arteries that this machine uses |
| `vein graft ID KEY@HOST:PORT` | uses an artery. Without the last part it takes the file from `arteries.d`, or once a heart is known, give it an address |
| `vein sever ID` | stops using it |
| `vein artery init HOST:PORT` | makes an artery with this node as its first heart. It writes `artery.json` and `artery-next.json` |
| `vein artery sign artery.json` | signs it, and writes `ID.artery` |
| `vein artery init --aorta HOST:PORT` | the same for an aorta |
| `vein block RANGE` | on a heart: takes nothing more from an IP address or a range |
| `vein unblock RANGE` | takes that back |
| `vein blocked` | what is blocked |

## Networks

These run on the node that controls the network.

| Command | Effect |
|---|---|
| `vein net new NAME SUBNET` | creates a network. Add `open` to let anybody join, and `closed` to block everything that no rule allows |
| `vein net list` | the networks that this node controls |
| `vein net about NETWORK "TEXT"` | a note for yourself. Members do not see it |
| `vein net log [NETWORK]` | who changed what, and when |

### Invites

| Command | Effect |
|---|---|
| `vein net invite NETWORK` | prints the invite |
| `vein net invite NETWORK once [NAME]` | a pre-approved one, for one machine within 7 days |
| `vein net invite NETWORK hour` | a pre-approved one, for all machines that come within an hour |
| `vein net invite NETWORK list` | the pre-approved ones that still work |
| `vein net invite NETWORK revoke ID` | revokes one of those |

### Members

[Manage members](/docs/network/members/) shows how to use these.

| Command | Effect |
|---|---|
| `vein net members NETWORK` | who is on it, and who is pending |
| `vein net approve NETWORK ADDRESS [IP]` | approves a machine that has asked, or gives a member another IP address |
| `vein net deny NETWORK ADDRESS` | turns down a machine that has asked. `approve` takes that back |
| `vein net revoke NETWORK ADDRESS` | revokes the access of a member. `approve` restores it, with its name and address |
| `vein net expect NETWORK ADDRESS [NAME]` | approves one before it asks |
| `vein net name NETWORK ADDRESS NAME` | names one |
| `vein net owner NETWORK ADDRESS NAME` | notes who answers for it. Members do not see it |
| `vein net until NETWORK ADDRESS 7d` | its access expires after that time. Also `12h` or `forever` |
| `vein net replace NETWORK ADDRESS NEW_ADDRESS` | Transfer membership to the new address and revoke the old key. |
| `vein net bridge NETWORK ADDRESS on` | lets it [bring in a LAN](/docs/reach/bridge/). `off` takes that back |
| `vein net whole NETWORK ADDRESS on` | gives it the whole list of members, so that it can take the network over. `off` takes that back |
| `vein net strangers NETWORK 30d` | after how long a machine is removed that joined an open network without approval, and is not heard of any more. Also `12h` or `forever` |
| `vein net rush NETWORK on` | turns on approval when strangers take half of the free places of an open network within a day. `over` opens it again, and `off` ends this |

### Rules and groups

[Rules and groups](/docs/network/rules/) shows how to use these.

| Command | Effect |
|---|---|
| `vein net rules NETWORK` | shows the rules |
| `vein net rules NETWORK FILE` | Replace all rules with the contents of a file accessible to the CLI. |
| `vein net test NETWORK FROM TO tcp PORT` | Evaluate saved rules for a new connection without sending packets. Also accepts `udp PORT` or `ping`. |
| `vein net groups NETWORK` | the groups. `add NAME`, `del NAME` and `rename NAME NEW` change them |
| `vein net group NETWORK MEMBER GROUP...` | puts a member into these groups. Without a group, into none |
| `vein net hide NETWORK on` | two machines see each other only if the rules let one of them talk to the other. `off` turns it off |
| `vein net sees NETWORK MEMBER` | List visible members and the rules that make them visible. |

### Addresses, routes and names

| Command | Effect |
|---|---|
| `vein net subnet NETWORK SUBNET` | shows what [another range](/docs/reach/names/#move-a-network-to-another-range) would change, and prints the command that does it |
| `vein net route NETWORK add TARGET via IP` | adds a [route](/docs/reach/routes/). `del TARGET` removes it |
| `vein net dns NETWORK DOMAIN [IP...]` | the domain for [names](/docs/reach/names/), and name servers of your own. `off` turns names off |
| `vein net broadcast NETWORK off` | stops broadcasts other than ARP. `on` lets them pass, as at first |

### How members are connected

| Command | Effect |
|---|---|
| `vein net links NETWORK` | which members reach each other directly, which through a heart, and why |
| `vein net links NETWORK on` | has the network ask them for it. It is off at first, and it turns the network off on a machine whose Vein is too old for it |
| `vein net limit NETWORK 30d` | how long a machine stays on the network without news from the controller. Also `12h` or `never` |

## Backups and handover

See [Controller recovery](/docs/network/lost-controller/) for backup and handover procedures.

| Command | Run on | Effect |
|---|---|---|
| `vein backup init` | another machine | makes the key for backups, in `backup.key` |
| `vein backup key KEY` | controller | names that key, and turns backups on. `off` turns them off |
| `vein backup` | controller | when the last one was made, and where they are |
| `vein backup now` | controller | makes one now |
| `vein backup every HOURS` | controller | how often. At first 24 |
| `vein backup restore FILE backup.key` | new machine | makes this node that controller |
| `vein handover init` | another machine | makes the handover key, in `handover.json` |
| `vein net handover NETWORK [KEY]` | controller | names that key, or shows it |
| `vein net take NETWORK` | member | prints what to sign |
| `vein handover sign handover.json REQUEST` | where the key is | signs it, and prints the last step |
| `vein net take HANDOVER` | member | makes it the controller |
| `vein net rival NETWORK` | controller | what another controller with the same key has. `theirs` or `ours` says with which to go on |

<a id="users-of-the-page"></a>

## Console users

Run these in the console service, for example `docker compose exec console vein console user list`.

| Command | Effect |
|---|---|
| `vein console user add NAME [viewer]` | adds a user, and asks for a password |
| `vein console user password NAME` | sets a new one |
| `vein console user remove NAME` | removes a user |
| `vein console user list` | all users |

## Options

| Option | Effect |
|---|---|
| `--json` | output for scripts. For `id`, `status`, `peers`, `path`, `networks`, `arteries`, `blocked`, `newer`, `backup`, `net list`, `net log`, `net members`, `net links`, `net sees`, `net subnet`, `net test` and `wake list` |
| `--dir DIR` | another [state directory](/docs/reference/settings/#the-state-directory). `VEIN_DIR` does the same |
| `--console-dir DIR` | where the console keeps its settings and users. `VEIN_CONSOLE_DIR` does the same |
| `--port N` | the UDP port, and the TCP port of the local API. 0 picks one |
| `--advertise IP:PORT` | an address that reaches this node from outside |
| `--leave-behind` | with `vein net`: makes a change though some members have a Vein that is too old for it. Without this, Vein refuses and says who they are |

<a id="commands"></a>

## Command aliases

| Alias | Vein command |
|---|---|
| `vein info` | `vein status` |
| `vein listpeers` | `vein peers` |
| `vein listnetworks` | `vein networks` |
| `vein listmoons` | `vein arteries` |
| `vein orbit` | `vein graft` |
| `vein deorbit` | `vein sever` |

See the [Tailscale comparison](/docs/reference/from-tailscale/#common-cli-tasks) for equivalent CLI tasks.
