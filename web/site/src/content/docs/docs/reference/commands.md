---
title: Commands
description: Every command of vein, by what it is for.
---

`vein help` prints this list on your machine. Words in capitals are for you to fill in:

| | |
|---|---|
| `NETWORK` | the ID of a network, which `vein networks` shows. For `vein net` on the controller, its name will do too |
| `MEMBER` | the name of a machine on that network, or its address |
| `ADDRESS` | the 16 letters and digits of a machine, which `vein id` prints there |

**Rights.** On Linux and macOS put `sudo` before a command, and on Windows use a prompt that you opened as administrator. A user who may use
[the app](/docs/machine/app/#who-can-use-it) can also run the commands of the app without that.

**In the container,** put `docker compose exec node` before a command.

## See how it is

| command | what it does |
|---|---|
| `vein status` | how this machine is, and what is wrong. On a heart also how full it is, and what it passed on. `vein info` is the same |
| `vein networks` | the networks that it is on, the routes that it does not use, and why it dropped frames |
| `vein peers` | the nodes that it talks to: *direct*, or *relayed* through a heart |
| `vein path NAME` | why a member is reached through a heart or not at all, what would help, and where Vein looked for it. NAME is a name, an address or an IP address |
| `vein id` | the address of this machine, and the key with which others name it as a heart |
| `vein health` | fails and says why, unless a heart answers and each network in `VEIN_JOIN` is up. For scripts and Docker |
| `vein watch` | a line of JSON with how it is now, and one more whenever that changes. For programs |

## Join and leave

| command | what it does |
|---|---|
| `vein join INVITE` | joins a network. It says whether the machine is in, or somebody has to approve it |
| `vein join NETWORK` | the same with only the ID, if this machine can find the controller already |
| `vein join -` | reads the invite from standard input, so that a pre-approved one does not stay in the history of the shell |
| `vein leave NETWORK` | leaves it |
| `vein set NETWORK on=0` | turns it off here without leaving it. `on=1` turns it on again |
| `vein set NETWORK SETTING=1` | allows the network something on this machine. `=0` takes it back. [What a network may do](/docs/machine/permissions/#what-you-can-allow) has the settings |
| `vein get NETWORK SETTING` | how that setting is |

## Wake machines

[Wake a machine that sleeps](/docs/reach/wake/) shows how to use these.

| command | what it does |
|---|---|
| `vein wake NAME` | wakes a machine that you saved |
| `vein wake MAC via MEMBER` | wakes one in the LAN of a member. Without `via` it asks every member who bridges |
| `vein wake save NAME MAC [via MEMBER]` | saves one under a name, on this machine alone |
| `vein wake list` | what is saved |
| `vein wake forget NAME` | forgets one |

## Update

| command | what it does |
|---|---|
| `vein newer` | asks once whether there is a newer version |
| `vein newer on` | has the app in the tray ask once a day. `off` stops it |
| `vein newer read FILE` | reads the signed list from a file, for a machine without internet. `FILE.sig` has to be beside it |
| `vein check FILE` | whether a package is ours. `vein-release.txt` and `vein-release.txt.sig` have to be beside it |

## Run the node

| command | what it does |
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

[Run your own heart](/docs/hearts/run-a-heart/) shows how to use these.

| command | what it does |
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

| command | what it does |
|---|---|
| `vein net new NAME SUBNET` | creates a network. Add `open` to let anybody join, and `closed` to block everything that no rule allows |
| `vein net list` | the networks that this node controls |
| `vein net about NETWORK "TEXT"` | a note for yourself. Members do not see it |
| `vein net log [NETWORK]` | who changed what, and when |

### Invites

| command | what it does |
|---|---|
| `vein net invite NETWORK` | prints the invite |
| `vein net invite NETWORK once [NAME]` | a pre-approved one, for one machine within 7 days |
| `vein net invite NETWORK hour` | a pre-approved one, for all machines that come within an hour |
| `vein net invite NETWORK list` | the pre-approved ones that still work |
| `vein net invite NETWORK revoke ID` | revokes one of those |

### Members

[Manage members](/docs/network/members/) shows how to use these.

| command | what it does |
|---|---|
| `vein net members NETWORK` | who is on it, and who is pending |
| `vein net approve NETWORK MEMBER [IP]` | approves a machine that has asked, or gives a member another IP address |
| `vein net deny NETWORK ADDRESS` | turns down a machine that has asked. `approve` takes that back |
| `vein net revoke NETWORK MEMBER` | revokes the access of a member. `approve` restores it, with its name and address |
| `vein net expect NETWORK ADDRESS [NAME]` | approves one before it asks |
| `vein net name NETWORK MEMBER NAME` | names one |
| `vein net owner NETWORK MEMBER NAME` | notes who answers for it. Members do not see it |
| `vein net until NETWORK MEMBER 7d` | its access expires after that time. Also `12h` or `forever` |
| `vein net replace NETWORK MEMBER NEW` | revokes a member, and gives its place to the machine with the address NEW |
| `vein net bridge NETWORK MEMBER on` | lets it [bring in a LAN](/docs/reach/bridge/). `off` takes that back |
| `vein net whole NETWORK MEMBER on` | gives it the whole list of members, so that it can take the network over. `off` takes that back |
| `vein net strangers NETWORK 30d` | after how long a machine is removed that joined an open network without approval, and is not heard of any more. Also `12h` or `forever` |
| `vein net rush NETWORK on` | turns on approval when strangers take half of the free places of an open network within a day. `over` opens it again, and `off` ends this |

### Rules and groups

[Rules and groups](/docs/network/rules/) shows how to use these.

| command | what it does |
|---|---|
| `vein net rules NETWORK` | shows the rules |
| `vein net rules NETWORK FILE` | replaces them |
| `vein net test NETWORK FROM TO tcp PORT` | whether one member may open that to another, and which rule says so. Also `udp PORT` or `ping` |
| `vein net groups NETWORK` | the groups. `add NAME`, `del NAME` and `rename NAME NEW` change them |
| `vein net group NETWORK MEMBER GROUP...` | puts a member into these groups. Without a group, into none |
| `vein net hide NETWORK on` | two machines see each other only if the rules let one of them talk to the other. `off` turns it off |
| `vein net sees NETWORK MEMBER` | whom a machine sees then, and by which rule |

### Addresses, routes and names

| command | what it does |
|---|---|
| `vein net subnet NETWORK SUBNET` | shows what [another range](/docs/reach/names/#move-a-network-to-another-range) would change, and prints the command that does it |
| `vein net route NETWORK add TARGET via IP` | adds a [route](/docs/reach/routes/). `del TARGET` removes it |
| `vein net dns NETWORK DOMAIN [IP...]` | the domain for [names](/docs/reach/names/), and name servers of your own. `off` turns names off |
| `vein net broadcast NETWORK off` | stops broadcasts other than ARP. `on` lets them pass, as at first |

### How members are connected

| command | what it does |
|---|---|
| `vein net links NETWORK` | which members reach each other directly, which through a heart, and why |
| `vein net links NETWORK on` | has the network ask them for it. It is off at first, and it turns the network off on a machine whose Vein is too old for it |
| `vein net limit NETWORK 30d` | how long a machine stays on the network without news from the controller. Also `12h` or `never` |

## Backups and handover

[If the controller is lost](/docs/network/lost-controller/) shows how to use these.

| command | where | what it does |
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

## Users of the page

These run in the container of the page: `docker compose exec console vein console user list`.

| command | what it does |
|---|---|
| `vein console user add NAME [viewer]` | adds a user, and asks for a password |
| `vein console user password NAME` | sets a new one |
| `vein console user remove NAME` | removes a user |
| `vein console user list` | all users |

## Options

| option | what it does |
|---|---|
| `--json` | output for scripts. For `id`, `status`, `peers`, `path`, `networks`, `arteries`, `blocked`, `newer`, `backup`, `net list`, `net log`, `net members` and `net test` |
| `--dir DIR` | another [state directory](/docs/reference/settings/#the-state-directory). `VEIN_DIR` does the same |
| `--console-dir DIR` | where the console keeps its settings and users. `VEIN_CONSOLE_DIR` does the same |
| `--port N` | the UDP port, and the TCP port of the local API. 0 picks one |
| `--advertise IP:PORT` | an address that reaches this node from outside |
| `--leave-behind` | with `vein net`: makes a change though some members have a Vein that is too old for it. Without this, Vein refuses and says who they are |

For people who come from ZeroTier, `listpeers`, `listnetworks`, `listmoons`, `orbit` and `deorbit` work too.
