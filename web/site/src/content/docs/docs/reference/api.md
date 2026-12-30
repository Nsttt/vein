---
title: The local API
description: Write a program or a page of your own.
---

Everything that `vein` and the page of [the container](/docs/network/console/) can do goes through one HTTP API. A UI of your own can use the same one. There are
two ways:

- **A program that talks to the node.** It has a token and calls the API. This file is for you.
- **A web page that the console serves.** The console does the login and passes calls on, so the page needs no server and
  no token. See [A page of your own](/docs/network/own-page/), then come back here for the calls.

If you have a UI for ZeroTier already, [Moving from ZeroTier](/docs/reference/from-zerotier/#the-local-api) says what to change.

## What stays the same

`apiVersion` in `/status` and `/controller` is 2. Within one version, fields and paths may be added. None is removed or
gets another type or meaning. So ignore fields you do not know. This is about what is in this file.

## Reaching it

The node listens on `http://127.0.0.1:PORT`, where PORT is 9797 or what the file `port` in the state directory says. The
state directory is `/var/lib/vein` on Linux, `/Library/Application Support/Vein` on macOS and `C:\ProgramData\Vein` on
Windows.

Send a token with every request, as `X-Vein-Auth: TOKEN` or `Authorization: Bearer TOKEN`. There are three, all in the state
directory:

| file | what it may do |
|---|---|
| `controllertoken.secret` | `/status`, `/peer` and `/controller`: everything about the networks this node controls, but for naming the key for backups and a handover key |
| `usertoken.secret` | `/status`, `/network`, `/watch`, `/artery` and `/newer`: joining and leaving networks. On this machine only |
| `authtoken.secret` | everything |

Give a UI the first one unless it needs more. `access` in `/status` is `controller`, `user` or `full`.

```sh
curl -H "X-Vein-Auth: $(sudo cat /var/lib/vein/controllertoken.secret)" http://127.0.0.1:9797/controller/network
```

It is HTTP/1.1, with one request per connection, and bodies need a `Content-Length`. The `Host` has to be `127.0.0.1` or
`localhost`, and a request with an `Origin` is refused: there is no CORS. So a browser cannot call it directly from your
page. Put your program or the console in between, and keep the token there.

### The token of users

Only administrators can read the state directory. `sudo vein app allow USER` puts a copy of `usertoken.secret` where that user can
read it, for the app in the tray and for `vein` without `sudo`. The first installation of the app does that for one person: [The app in the tray](/docs/machine/app/#who-can-use-it) says for whom.

Each person has to be allowed by name, also on a machine that many use. A network can change the routes of the machine, and with
`allowDefault` it gets the traffic of everybody who uses the machine. So whoever is allowed can do that to the others, and so can
any program that runs as that person. `sudo vein app forbid USER` takes it back. It makes a new token at once, so an old copy is
worth nothing. `sudo vein app list` says who is allowed. On Linux and macOS a copy is for the number of a user, which the system may give to
somebody else later. So run `vein app forbid` before you delete the account of somebody.

Users may take away arteries that a user added, and up to 8 of those can be there. They cannot change one that an administrator added.
They may wake a sleeping machine that an administrator has [saved](/docs/reference/api/#with-the-full-token-waking-machines), and no other one.

The copies are in `/var/lib/vein-app` on Linux, `/Library/Application Support/Vein App` on macOS and `C:\ProgramData\Vein App` on
Windows. For `--dir DIR` it is `DIR-app`. `port` there has the port, and each user has a file `{"user": NAME, "token": TOKEN}` that
nobody else can read. Its name starts with the number of the user, or on Windows with the SID of the account. A program of your own can use it too, but it has to ask for a [proof](/docs/reference/api/#who-gets-your-token) first, or it can run
`vein watch`, which prints how the machine is as a line of JSON, and one more whenever that changes. For each network it has a `state`, which is `ok`, `wait`, `bad`
or `off`, with a `line` and a `help` for people, and `on`, which is `false` for a network that is turned off here.

### From another machine or a container

This is off unless `vein.conf` has both of these:

```json
{
  "apiListen": "192.168.1.5:9798",
  "allowManagementFrom": ["192.168.1.20", "172.17.0.0/16"]
}
```

`apiListen` is one address of this machine with a port of its own. Only the addresses in `allowManagementFrom` get an answer, and
they need a token too. It is plain HTTP, so use it over the Vein network, between containers, or on a network you trust. A
request with an `Origin` is refused here.

### Who gets your token

When the node is off, any program on its machine can take its port, and gets the token if you send it. To be sure, ask for a
proof first: `GET /proof` with `X-Vein-Nonce: N`, where N is 64 random hex digits, new each time. It needs no token.

```json
{ "port": 9797, "proofs": ["...", "...", "..."] }
```

It is the node if the port is the one you asked and one of the proofs is HMAC-SHA256 over `vein api v1 PORT N`, in hex, with
your token as the key. The console and `vein` do this. A node from before `/proof` answers 401.

## Requests and answers

`PUT` is the same as `POST`. A POST changes only the fields it names. A field it does not know is an error, so send what
you change and not the whole object. `null` is the same as leaving the field out, except for `dns`, which it turns off.

Every answer is JSON. One that failed has a status of 400 or more and says why, in words for people:

```json
{ "error": "that address is outside the subnet, reserved or taken" }
```

| status | |
|---|---|
| 400 | the request makes no sense, breaks a limit, or wants an IPv4 address that is taken |
| 401 | no token, or a wrong one |
| 403 | the token may not do this, or the `Host`, `Origin` or address is not allowed |
| 404 | no such path, network or member |
| 405 | the path does not take this method |
| 409 | this machine is on 128 networks already, the network is full, no IPv4 address is free, the member has the key or MAC address of another one, or the name of another one where nodes answer for names. A new subnet does not fit, or the network has changed since its plan was made. For an artery: this node can hold no more |
| 411 | the body has no `Content-Length` |
| 413 | the body is over 262144 bytes |
| 431 | the headers are over 8192 bytes |
| 500 | it could not be saved, and nothing changed |
| 503 | all 32 places for clients are taken. Try again in a moment |
| 505 | it is not HTTP/1.1 |

Send the whole request within 5 seconds, and read the answer within 30. Clients with the token of the controller or of users, and
all that come from other machines, have 24 of the places while they read. If there are more, the one that has been reading
longest is cut off.

A name has to have something to see in it. Names and descriptions with control characters, marks that turn the direction of
text, or characters without width are refused with 400. A description may have line breaks and tabs.

Times are Unix milliseconds, and 0 means never or unknown. An address of a node has 16 characters and an ID of a network 20,
from `0123456789abcdefghjkmnpqrstvwxyz`. The ID starts with the address of the controller.

## The controller

| | |
|---|---|
| GET `/controller` | this controller |
| GET `/controller/network` | a list of all networks |
| POST `/controller/network` | creates one, and answers it |
| GET, POST, DELETE `/controller/network/ID` | one network |
| POST `/controller/network/ID/subnet` | what another subnet would change. It changes nothing |
| GET `/controller/network/ID/member` | a list of its members |
| GET, POST, DELETE `/controller/network/ID/member/ADDRESS` | one member |
| GET, POST `/controller/network/ID/ticket`, DELETE `/controller/network/ID/ticket/TICKET` | pre-approved invites, which need no approval: see [A pre-approved invite](/docs/reference/api/#a-pre-approved-invite) |
| GET `/controller/network/ID/member/ADDRESS/sees` | whom that member sees, if the network has `hides`: `{"revision", "sees"}` with the revision of the network that this is about, and a list of `{"address", "name", "rule", "sends"}`. `rule` is the first one that lets something pass between the two, or empty if none stops it, and `sends` whether that is about what this member sends. Otherwise 409, since everybody sees everybody |
| GET `/controller/change`, `/controller/network/ID/change` | who changed what, in all networks or in one: see [The log of changes](/docs/reference/api/#the-log-of-changes) |
| GET `/controller/handover/ID` | for a network that this node is on and does not control: `request`, the line that `vein handover sign` takes, with `id` and `name` |
| POST `/controller/network/ID/handover` | `{"key": LINE}`, the line of `vein handover init`: names the key that may give the network another controller. It answers the network, and 409 if the network has another key already. Whoever has that key can take the network for good, so this takes the token from `authtoken.secret`, and no `X-Vein-By: user`: otherwise the answer is 403 |
| POST `/controller/handover` | `{"handover": LINE}`, the answer to that: this node controls the network from now on. It answers the network |
| POST `/controller/network/ID/rival` | `{"with": "theirs"}` or `{"with": "ours"}`, when `rival` is there: goes on as the only controller, with what the other one signed or with what this one has. It answers the network |
| GET, POST `/controller/backup` | [backups of this controller](/docs/network/lost-controller/#turn-on-backups): `key`, the public key that they are encrypted for, `hours` between two, `folder`, `last`, `problem`, and `mayRestore`. A POST sets `key` and `hours`. An empty key turns them off. Whoever names the key can read the backups, so `key` takes the token from `authtoken.secret`, and no `X-Vein-By: user`: otherwise the answer is 403 |
| POST `/controller/backup/now` | makes one within a second |
| GET `/controller/backup/piece/N` | the newest backup from byte N on: `name`, `size`, `at`, and `data` in base64, at most 128 KiB |
| POST `/controller/restore/piece` | `{"at": N, "data": BASE64}`: sends a backup to be restored, from byte 0 on, at most 64 MiB. Only to a node that controls no network, and with the token of the controller only to one that is on none either |
| POST `/controller/restore` | `{"key": "AGE-SECRET-KEY-1..."}`: opens and checks it, answers `address`, `made`, `networks` and `notJoined`, and starts again a second later as that controller. With the token of the controller it does not join the networks that the old machine was on: `notJoined` has their IDs |

The console refuses the last six to network admins and to viewers, since a backup has every network in it.

DELETE answers `{"result": true}`.

### This controller

| field | |
|---|---|
| `controller` | `true` |
| `apiVersion` | 2 |
| `address` | of this node |
| `clock` | the time here |
| `arteries` | how a new machine finds this network: a list of `{"id": ID, "seeds": ["KEY@HOST:PORT", ...]}`, one for each artery this node holds. `vein graft ID SEED` uses it |
| `handedOver` | networks that this node controlled until they were handed over: a list of `{"id": ID, "name": "home", "controller": ADDRESS}` |

### A network

| field | type | POST | |
|---|---|---|---|
| `id`, `nwid` | text | | the same ID twice |
| `name` | text | yes | 1 to 63 bytes. Every member sees it |
| `description` | text | yes | up to 500 bytes. Only the controller sees it |
| `subnet` | text | yes | `10.77.0.0/24`. Needed to make a network. To change it later, send it with a `plan` and nothing else: see [Another subnet](/docs/reference/api/#another-subnet) |
| `private` | bool | yes | new machines need approval. `true` unless you say otherwise |
| `mtu` | number | yes | of every member's interface, 1280 to 1900. 1320 unless you say otherwise. One that bridges has at least 1500, and packets of that size pass on every network |
| `enableBroadcast` | bool | yes | Ethernet broadcasts other than ARP pass |
| `limitHours` | number | yes | after how many hours without news from the network a member stops, up to 8760, or 0 for never |
| `hides` | bool | yes | each member [sees only those](/docs/network/rules/#hide-machines-from-each-other) that the rules let it talk to, or that may talk to it. A new network that is `closed` has it on unless you say otherwise, and any other has it off |
| `askLinks` | bool | yes | members are asked whom they talk to and how they reach them. `false` unless you say otherwise, since it shows who talks to whom. Every member sees it, and each machine can refuse |
| `links` | object | | what they say: see [How members reach each other](/docs/reference/api/#how-members-reach-each-other). Only in the answer about one network, and only while `askLinks` is `true` |
| `strangerHours` | number | yes | while the network is open: after how many hours a member with `stranger` is removed when it is not heard of, up to 87600. 0 is never. 720 in a new network. Members do not see it |
| `turnedAway`, `lastTurnedAway` | number, time | | how many strangers found that others from the same place hold all that one place can have in an open network, since this node started, and when the last one asked. They wait and are not on the list of members. A machine counts once, however often it asks, and while very many come at once it can take a while until each does |
| `fullShares` | number | | from how many places strangers hold all that one place can have: one IPv4 address, one IPv6 /56 or /64, or a heart that does not say where its clients are. 0 in a private network |
| `approvalInRush` | bool | yes | while the network is open: turn on approval when strangers have taken half of the free places within a day, and at least 8. **Honest machines wait then too**, until you open it again. `false` unless you say otherwise. Members do not see it. [The protocol](https://github.com/Nsttt/vein/blob/main/docs/SPEC.md#strangers-in-an-open-network) has the reasons |
| `approvalSince` | time | 0 | since when the network has required approval because of that, or 0. `private` stays `false` meanwhile, and new machines are on the list with `authorized` false. POST `0` to open it again: those who are pending get in within a minute. Any other value is an error. `"private": true` and `"approvalInRush": false` end it too |
| `newestVersion` | text | | the Vein that members should have: the newest that this node has, that the signed list of the newest release names, or that at least two members say they have or surpass. One member alone cannot raise it, and strangers in an open network do not count |
| `behindMembers` | number | | how many members say that they have an older one. Who says nothing is not counted |
| `revoked` | list | | who was revoked, as long as a member has not said that it knows, as `{"address", "name", "revision", "time", "notHeard"}`. `revision` is the first one of the network without it, and `notHeard` how many members have not said that they have it. If the network hides its members, `missedBy` has the addresses of those, since only who saw that machine counts. Each of those may still talk to it, or has heard of it from another member and cannot reach this node. An empty list is no proof that nobody does: a member can say that it has what it does not use. Not in here: whoever went at its expiry date, since members go by the date that they know, and a `stranger` that went because it was silent. The last 64 |
| `routes` | list | yes | `[{"target": "192.168.1.0/24", "via": "10.77.0.2"}]`. The subnet is always there and not in it. To send it is an error |
| `gateways` | list | | each `via` of `routes` once, as `{"via": "10.77.0.2", "forwards": false}`. `forwards` is what the member at that address says of its system: `true` if it passes packets on, `false` if it drops them, and `null` if that is not known. That is so for a member that has not said it in the last three minutes or has `"reports": false` in its `vein.conf`, and for an address that no member has, such as one behind a bridge. Right after a route is added it is `null` for a moment |
| `dns` | object | yes | `{"domain": "home.example", "servers": ["10.77.0.1"]}`. Without servers each member's node answers for the names of members itself: `servers` then has the one address where it does that, and `builtIn` is `true`. An empty domain turns it off, whatever `servers` says, and so does `null`. A new network has its name under `internal`, unless you say otherwise |
| `rules` | list of text | yes | one rule a line, as `vein net rules` takes them |
| `closed` | bool | | a rule is just `drop`, which ends the list, so only what a rule allows passes, and the answers to it |
| `groups` | list | yes | the groups that rules can name, as `[{"name": "servers", "members": 3}]`. To change them, POST the names alone: `["laptops", "servers"]`. One that is not in the list goes, unless a rule names it (409). A group that comes with the rules that name it is there first |
| `renameGroup` | object | only | `{"name": "servers", "to": "machines"}`. Its members stay, and rules that name it follow |
| `invite` | text | | one line with all that a new machine needs: `vein join INVITE`, or pasted into the app. Empty while this node is on no artery and has no aorta |
| `handoverKey` | text | | the key that may give the network another controller, or empty. POST `/controller/network/ID/handover` names it |
| `handovers`, `notFollowed` | number | | how often the network was handed over, and how many members have not followed the last time yet |
| `tickets` | list | | the [pre-approved invites](/docs/reference/api/#a-pre-approved-invite) that still work |
| `rival` | object | | what another controller with the same key has signed, if that is newer, or `null`: `revision`, `signed` (a time), `known` (whether a member has said what is in it) and `changes`, a sentence for each difference. Until then every change answers 409 |
| `backedUpAt` | time | | when the backup was made that the network was restored from, as long as no member has said that it knows nothing newer. Otherwise 0 |
| `creationTime` | time | | |
| `revision` | number | | rises with every change that members see |
| `leaveBehind` | true, false | only | makes the change also if some members have a Vein that is too old for it. Without it such a change answers 409 with their names, and their addresses in `leftBehind` beside `error`, and nothing changes. The same in a change to a member |
| `changes` | number | | rises with every change, also with those members do not see: a description, `private`, `strangerHours`, `approvalInRush`, `approvalSince`, who is expected, pending or denied, and what a machine says about itself. While it stays the same, only `gateways`, `links`, `turnedAway` and `lastTurnedAway`, and `lastSeen`, `online` and `physicalAddress` of members can be new. 0 before the first change |
| `authorizedMembers`, `waitingMembers`, `totalMembers` | number | | those who are expected count as authorized. `waitingMembers` are the pending ones, and those who are denied do not count there |

DELETE takes the network away for good. Members that are on it lose it at once, and so does this node if it is one of them. They
stay joined and show `REQUESTING_CONFIGURATION` until somebody leaves the network there. A member that is off hears of it
when it comes back, but only if this node still controls another network or is a heart. Otherwise this node answers no
strangers, and that member keeps the last settings it got until it leaves.

The ID of a network that was deleted is not given out again before 32,768 others were deleted too. If an old backup of the state directory is restored, it can be. So
keep notes of your own with `id` and `creationTime` together, or in `description`.

### How members reach each other

With `askLinks`, each member says once a minute whom it has talked to in the last minute, and how. GET `/controller/network/ID` has that in `links`. The list of all networks does not.

| field of `links` | |
|---|---|
| `direct`, `relayed`, `unconnected`, `mixed` | how many pairs of members talk directly, through a heart, have no connection although both are online, and do not agree on it |
| `telling`, `silent` | how many members have said something in the last three minutes, also if that was "I talk to nobody", and how many are online and have not. Those have an administrator who refuses, or have just come |
| `unnamed` | how many others the members left out, since each names 64 at most |
| `pairs` | a list of at most 1000 pairs, those with a trouble first |

A pair:

```json
{
  "members": ["1c5g7q2w8e4r9t3y", "9kq8yn4b7tz2m5c1"], "names": ["nas", "laptop"], "path": "MIXED",
  "says": [
    { "path": "DIRECT", "reason": "", "latency": 23.4, "asked": 64, "lost": 2 },
    { "path": "RELAYED", "reason": "UDP is blocked where laptop is.", "latency": null, "asked": 0, "lost": 0 }
  ]
}
```

`says` has what each of the two says, in the order of `members`, and `null` for one that has said nothing about the other: **do not show that as
if both agreed**. `path` is `DIRECT`, `RELAYED` or `NONE`, and for the pair also `MIXED`. `latency` is the round trip in ms, or `null` if it is not known. `lost` of the
last `asked` small questions along the direct path had no answer. With `asked` 0, loss is not known, and that is always so through a heart. One
or two lost ones can be chance: [The protocol](https://github.com/Nsttt/vein/blob/main/docs/SPEC.md#how-members-reach-each-other) says how good the number is. `reason` is for people and may change.

### Testing rules

POST to `/controller/network/ID/test` says whether one member may open something to another. Nothing is sent, and nothing changes:

```sh
curl -H "X-Vein-Auth: $TOKEN" -d '{"from": "ADDRESS", "to": "ADDRESS", "protocol": "tcp", "port": 22}' http://127.0.0.1:9797/controller/network/ID/test
```

`protocol` is `tcp`, `udp` or `ping`, and a ping has no `port`. With `rules`, a list as above, it goes by those and not by the ones of the network. The answer is
`{"results": [...]}`, with one for IPv4, if both have such an address, and one for IPv6:

| field | |
|---|---|
| `ip` | `IPv4` or `IPv6` |
| `passes` | whether it arrives |
| `rule`, `text` | the rule that decides, counted from 1, and what it says. 0 and nothing if none fits |
| `answered` | whether the answer comes back. In a network that is not `closed` a rule may drop it |
| `answerRule`, `answerText` | the rule that drops the answer, if one does |

It is about the two members. A machine behind one of them has other addresses, which rules may name. The port on the side of `from` is taken to be 50000.

### Another subnet

A change of the subnet moves everybody at once, so look first. POST the new one to `/controller/network/ID/subnet`:

```sh
curl -H "X-Vein-Auth: $TOKEN" -d '{"subnet": "10.9.8.0/24"}' http://127.0.0.1:9797/controller/network/ID/subnet
```

| field | |
|---|---|
| `from`, `to` | the subnet now, and the new one |
| `revision` | the revision of the network that this was worked out for |
| `changes` | a list of all that gets another address, as `{"kind", "address", "name", "from", "to"}`. `kind` is `member`, `expected`, `away` (one that is not in now and keeps an address), `route`, `nameServer` or `rule`. `address` and `name` are empty for the last three. For a route or a rule, `from` and `to` have all of it |
| `problems` | why it cannot be done as things are, one sentence each, with what to do about it |
| `plan` | text to send along with the change. Empty while there are problems |

Then POST `{"subnet": "10.9.8.0/24", "plan": PLAN}` to `/controller/network/ID`. It does what `changes` said, in one revision. If the
network has changed since, so that the same subnet would now do something else, it answers 409 and nothing changes: look again.

A member keeps the last part of its address, or all of it if it is in the new subnet too. What names a member or the whole
subnet follows. These are problems: an address whose last part does not fit, a route or a name server at an address that no member
has, a rule or a route about a part of the old subnet, and a rule that would begin or cease to be about the network. IPv6
addresses never change.

### A member

| field | type | POST | |
|---|---|---|---|
| `id`, `address` | text | | the address of the node, twice |
| `nwid` | text | | |
| `identity` | text | | its public key, or empty while it is only expected |
| `name` | text | yes | up to 63 bytes, or empty for none. Every member sees it |
| `description` | text | yes | up to 500 bytes. Only the controller sees it |
| `owner` | text | yes | who answers for the machine, up to 63 bytes, or empty. Only the controller sees it |
| `until` | time | yes | when its access expires, or 0 for never. It has to be ahead, and before the year 2201. All members see it. It stays after it has come, and `authorized` is false then: to approve that machine again, send a later one or 0 with `"authorized": true`, or the answer is 409 |
| `authorized` | bool | yes | it is approved, or an open network let it in |
| `denied` | bool | yes | it asked, and you turned it down. It is told so |
| `expected` | bool | | you approved it before it ever asked |
| `stranger` | bool | | the network was open and let it in without approval, and nobody has done anything about it since. Any POST that sets `authorized`, `name`, `description`, `groups`, `owner`, `until`, `activeBridge` or `ipAssignments` makes it stay |
| `groups` | list of text | yes | the names of all groups that it is in. An empty list takes it out of all |
| `replacedBy` | text | only | the address of the machine that gets the place of this one: its name, IPv4 address, `activeBridge`, `description`, `owner`, `until` and `groups`. It is a member at once, or as soon as it asks. This one is revoked and `denied` then. It goes with no other field, and the answer is the new member. 409 if that is a member already, or if the expiry date of this one has come |
| `activeBridge` | bool | yes | may bring other machines behind it |
| `ipAssignments` | list of text | yes | its IPv4 address, or none. An empty list has one picked, or keeps the one it has |
| `ipv6` | text | | its fixed IPv6 address |
| `dnsName` | text | | what finds it by name, such as `nas.home.internal`. Empty where nodes do not answer for names, and for a member whose name has no letter or digit that DNS knows, or has the same one there as another, which `dnsNameShared` says |
| `dnsNameShared` | bool | | another member has the same name in DNS, so neither is found by it. New ones cannot come about while nodes answer for names |
| `creationTime` | time | | when it first asked |
| `lastSeen` | time | | when the controller last heard from it. A member asks for news every minute. This is saved once a day and when the node stops, so after a crash it can be a day old |
| `online` | bool | | heard from in the last three minutes |
| `notFollowed` | bool | | the network was handed over to this node, and this member has not heard of it yet |
| `mayMiss` | number | | the first revision of the network that it may not know, going by what it said it has, or 0 if it said that it has the newest, or none. It may still talk to whoever is in `revoked` with that revision or a later one, unless `missedBy` is there and does not name it. 1 if it has not said anything. A member that lies about this is not found out |
| `sees` | number | | how many others it sees, if the network has `hides`. Only for a member that is in and has come |
| `whole` | bool | yes | it gets the whole list of members, whatever it sees, so that it can take the network over. `true` only if the network has `hides`: otherwise 409, since everybody has the whole list |
| `canTakeOver` | bool | | with `whole`: it has said that it has the whole list, so it could take the network over now |
| `claimedName`, `claimedSystem`, `claimedVersion` | text | | what the machine says it is called, its system and its version of Vein, for one that is pending too. **Anybody can say anything**, so show it as that. Empty if it does not say. Control characters and marks that turn text around are replaced by `?` |
| `tooOldFor` | list | | what the network uses now that the Vein there is too old for, in words. It goes by what the machine said when it last asked, so one that has been off since this node was updated can be better than this says |
| `cutOff` | true, false | | with `tooOldFor`: whether the network is off for it because of that. If not, only the members who have such a thing are out of its reach |
| `behind` | bool | | that version is older than `newestVersion` of the network |
| `usedTwice` | list | | two machines use its key: the `IP:PORT` of each, or an empty text if that is not known, which is so for a controller that is neither a heart nor a member. Empty while there is only one. `problems` in `/status` has it in words |
| `invitedBy` | text | | who created the [pre-approved invite](/docs/reference/api/#a-pre-approved-invite) that it came with, or empty |
| `physicalAddress` | text | | the `IP:PORT` it was last heard from, or empty if that was through a heart. That is so for most members, unless the controller is a heart or a member itself |

An open network lets machines in without approval. Those who come within three seconds share one `revision`, and until it is signed they are on
the list with `authorized` true and hear that they wait. When the strangers from one address hold their share of the places, the next one
from there waits and is not on the list. `turnedAway` of the network counts those. POST `{"authorized": true}` for its address approves it all the same.

A machine that asks to join a private network, or one with `approvalSince`, is **pending**: it shows up with `authorized` and `denied` false. To approve it:

```sh
curl -H "X-Vein-Auth: $TOKEN" -d '{"authorized": true, "name": "nas"}' http://127.0.0.1:9797/controller/network/ID/member/ADDRESS
```

Approving it does not take `claimedName` for its `name`. The page does that when somebody clicks *Approve*, by sending both as above.

To approve a machine before it asks, POST the same to its address. It is `expected` until it comes. Its address is a hash of
its keys, so nobody else can come in its place. DELETE takes that back, and so does `"authorized": false`. If it comes and cannot
be let in after all, `problems` in `/status` says so.

`"authorized": false` revokes the access of a member, which keeps its name and address for when you restore it. DELETE removes it. In a
private network it can then ask again, and in one that is open it comes straight back.

### The log of changes

A list, the newest first. The last 500 changes of each network are kept, and 2000 in all. When there are more, the network with the most of them loses its oldest. The log
of all networks also has those that were deleted.

| field | |
|---|---|
| `at` | when |
| `from`, `by` | who: `user` with the name in `by`, `command` for `vein` on the machine of the controller, `program` for one that did not say who uses it, `invite` for a machine that came with a pre-approved invite, with who created that in `by`, or `date` for one whose expiry date has come |
| `network`, `networkName` | which network, and what it was called after the change |
| `member`, `memberName` | whom it is about, and both empty for a setting |
| `what` | `made`, `deleted`, `name`, `description`, `access`, `subnet`, `mtu`, `strangers`, `rush`, `rushOver`, `broadcast`, `links`, `limit`, `hides`, `handoverKey`, `tookOver` (this node is the controller since then), `wentOn` (with `theirs` or `ours`, after another controller with the same key), `backupKey` and `backupHours` (of no network), `dns`, `routes`, `groups`, `rules`, and for members `approved`, `denied`, `pending` (not denied any more), `revoked`, `ended` (its expiry date came), `replaced` (`now` is the address of who has the place), `expected`, `unexpected`, `removed`, `name`, `description`, `owner`, `until`, `address`, `bridge`, `groups`, `whole`, and `ticketMade` and `ticketGone` for pre-approved invites. There may be more later |
| `was`, `now` | what was there before and what is there now, for those that have it. Long ones are cut. For `routes`, `rules` and the `groups` of a network the lines that went, and those that came |
| `text` | all of it but the time and who did it, as a sentence for people. It may be worded differently later |

It has what is different after a request, and not what the request said. So one that changes nothing is not in it, nor is one that was refused. What
machines do by themselves is not in it either: that they ask, or that an open network lets them in.

If your UI has users of its own, say with each request who asks, as `X-Vein-By: user NAME`. A name has 1 to 63 bytes, and a header that makes no
sense is answered with 400. The node believes it, since whoever has the token could do all of this in any case. So take the name from your own login, and never pass on such a
header from a browser. The console does both.

## Peers and status

| | |
|---|---|
| GET `/status` | this node: `address`, `publicIdentity`, `version`, `apiVersion`, `access`, `online`, `isHeart`, `hearts`, `heartsOnline`, `ownHeartsOnly` (it uses no heart of the aorta: a setting in `vein.conf`), `aorta` (the ID of the one it uses, or empty), `direct` and `relayed` (how many members of its networks it reaches directly, and through a heart), `networks` (how many it is on), `port`, `clock`, `problems` (what its owner should look at, one line each), `keptOpenings` (what it opened in routers that keep an opening until somebody removes it, in use or left over, one sentence each), `cards` (each network card that leads out of this machine, if there is more than one: `name`, `main` for the one that the system uses, and `emergency`), `slow` (up to 8 members that this node is talking to through a heart because it found no direct path, each with `address`, `name`, `reason` and `help`), `newer` (what [`/newer`](/docs/reference/api/#with-the-token-of-a-user-or-the-full-one) says), `refused` (packets that were not for this node, or were forged), `tcpFallbackActive` (UDP is blocked here, and hearts are reached over TCP), `portMapping` (how the router sends the port of this node to it, or why it does not, in words), `mappedEndpoint` (its `IP:PORT` there, or empty), and more. `online` means that a heart answers, or that this node is one. It takes up to half a minute to notice that none does any more |
| GET `/peer`, `/peer/ADDRESS` | nodes it talks to: `address`, `role` (`AORTA`, `ARTERY`, `HEART` or `NODE`), `member` (it is on a network with this node), `name`, `ipAssignments`, `online`, `latency` in ms or -1, `relayed`, `paths` (the one in use, and then a second one that has answered, with `preferred` false. `active` is `true` for both. `card` names the network card if it is not the one that the system uses, and `tcp` says whether it is over TCP), `lastReceive`, `rxBytes`, `txBytes`, `relayedBytes` (what this node passed on for it as a heart), `outdated` (`peer` or `self` when one of the two has a Vein too old for the other, so that nothing passes, and otherwise empty), `reason` and `help` (why it is not reached directly in one sentence, and what would help), `tried` (each `IP:PORT` where this node looked for it) and `leftOut` (`address`, an `IP:PORT`, and `reason` of each that it named and this node does not use) |

`reason` says only what the node knows. Whether a router gives every connection another port shows when two hearts see the same machine, so
with one heart it says that this is not known. The words are for people and may change: do not look for one of them in a program. The
token of users gets `reason` in `slow`, without any address of the member.

A controller does not have to be on its own networks. It then knows its members as peers, but not how they reach each other, unless the network [asks them](/docs/reference/api/#how-members-reach-each-other).

### An invite

`vein1/NETWORK/ARTERY/KEY@HOST:PORT/` says which artery to graft to, where to get that, and which network to join. A controller on no artery
gives `vein1/NETWORK/aorta/ID/` instead, with the ID of its aorta, the list of hearts that it started with. The other machine needs the same one, and `vein join` says so if
it has another one, none, or `ownHeartsOnly`. For a network that was handed over it is `vein2/NETWORK/.../.../CONTROLLER/`, with the key of its controller. Such an invite, without a ticket, is no secret and no permission: on a private network somebody still has to approve the machine. Take it as it
is, since later versions may look different.

### A pre-approved invite

`vein1-secret/NETWORK/TICKET/ARTERY/KEY@HOST:PORT/`, or the same with `aorta/ID` or as `vein2-secret` with `CONTROLLER/` at the end, gets the machine in without approval. **Whoever has it gets in**, so share it like a password. POST to `/controller/network/ID/ticket`:

| field | |
|---|---|
| `once` | `true`, for one machine, unless you say `false`, for all that come |
| `hours` | how long it is good, up to 2160. 168 for one machine, and 1 for all, unless you say otherwise |
| `name` | what the machine will be called, for one machine only |

The answer is `{"id", "invite", "once", "until"}`. It is the only time that anybody sees the invite: the controller keeps a hash. GET has those that still work, each with `id`,
`once`, `until`, `made`, `by`, `name` and `used`, which is how many have come with it. DELETE revokes one. Those who have come with it already keep their access.

409 says that there is no invite yet, that somebody has the name, or that 64 of them are there. A machine that you revoke or deny does not come back with one. One that you *remove* does, so revoke the invite
too.

## With the token of a user, or the full one

| | |
|---|---|
| GET `/network`, and GET, POST, DELETE `/network/ID` | networks this machine is on: `id` and `nwid` (the same twice), `name`, `mac` (of this machine there), `mtu`, `bridge` (this machine may bring others behind it) and `dns`, as the controller has them. `status` is `ENDED` when the access of this machine has expired and the controller cannot be asked. It is `OFF`, and `on` is `false`, for one that the user has turned off here without leaving it: a POST with `on` does that, and turns it on again. An invite turns it on, too. POST joins, or changes `allowManaged`, `allowGlobal`, `allowDefault`, `allowDNS`, `allowWake`, `preferForGames`, and takes the TICKET of a [pre-approved invite](/docs/reference/api/#a-pre-approved-invite) as `ticket`. What came of that is in `invite`: `ASKING`, `GONE` (used, expired or revoked), `NOT_FOR_THIS_MACHINE` (denied or revoked), `NO_ROOM`, or empty without such an invite and once this machine is in. It also takes `controller`, a key from an invite, for a network that this machine is not on yet: 409 if it is on it with another one. `controller` in the answer is an address. `portDeviceName` is what the system calls the interface, and `portError` why there is none or what is wrong with it, or empty. `assignedAddresses` has the addresses of this machine on it, such as `10.77.0.2/24`. `netconfRevision` is the `revision` of the network that this machine has, and `broadcastEnabled` its `enableBroadcast`. `allowWake` lets members of the network have this machine wake others on its LANs. `preferForGames` sends the broadcasts and multicasts of programs that name no interface to this network. It is on for one network at most, so turning it on turns it off for the others. On macOS that is answered with 501. `status` is `OK`, `REQUESTING_CONFIGURATION`, `AUTHORIZATION_PENDING`, `ACCESS_DENIED`, `PORT_STARTING`, `PORT_ERROR`, or `OUT_OF_TOUCH` (off, because the network has an offline limit and nobody on it was heard for longer than that), `VEIN_TOO_OLD` when the network uses something that this Vein does not know and has to: it is off then, until Vein is updated. `routes` has those that this machine uses, and `refusedRoutes` the others that the network lists, each with `target`, `via` and a `reason`. `askLinks` says that the network asks its members whom they talk to, and `tellsLinks` that this machine answers. `dropped` counts the frames that this machine refused, and `droppedBy` by reason: `oversize` (too long, see [The protocol](https://github.com/Nsttt/vein/blob/main/docs/SPEC.md#long-frames)), `rule`, `storm`, `broadcast`, `noRoute`, `spoofedSource`, `spoofedAddress`, `looped`, `notMember` and `runt`. `hides` is `true` for one that shows this machine only those members that it may talk to, or that may talk to it, and `members` counts only them and this machine |
| GET `/artery`, and GET, POST, DELETE `/artery/ID` | arteries it is grafted to: `id`, `timestamp` (when the version in force was made, a time as above), `waiting` (the artery has not arrived yet), `seed`, and `hearts`, each with `address`, `identity` and `stableEndpoints`, the `IP:PORT` where it is. POST `{"seed": "ADDRESS"}` or `{"seed": "KEY@HOST:PORT"}` |
| GET `/watch` | `{"status", "networks", "machines"}`: what GET `/status`, `/network` and `/machine` say, in one answer. `vein watch` asks for this every two seconds |
| GET `/newer` | whether there is a newer Vein, as far as this machine has heard: `state` is `newer`, `current`, `old` (the list says nothing about today any more) or `unknown`, `line` says it in words, `newest` and `released` are the version and its day, and `signed` and `asked` are when the list was signed and when a good one last came, in Unix milliseconds or 0. `from` is where to ask, and `on` whether the app asks once a day |
| POST `/newer` | `{"list": "...", "signature": "..."}` hands over `vein-release.txt` and `vein-release.txt.sig` as they are. The node checks them: 400 if nobody it knows has signed the list, 409 if it is older than one that the node has seen. `{"on": true}` takes the full token |

## With the full token: waking machines

The token of a user reads the names, and wakes a machine that is among them, with the same `mac` and `via`. All else is answered with 403.

| | |
|---|---|
| GET `/machine`, and GET, POST, DELETE `/machine/NAME` | names for MAC addresses, on this machine alone. POST `{"mac": "02:11:22:33:44:55"}`, with `"via": "ADDRESS"` for a member who wakes it |
| POST `/wake` | `{"mac": "...", "via": "ADDRESS"}` asks that member to wake a machine on its LAN. Without `via` the packet goes to the LAN behind every member who bridges. It answers at once with `{"id": "...", "ways": [...]}`, one way for each member who is asked: its `address` and `name`, the `network` that it is asked on and `networkName`, `bridge` (it bridges, so the packet goes behind it), `state` and `lans`. 404 if `via` is no other member, and 409 if nobody bridges |
| GET `/wake/ID` | the same again. The `state` of a way is `ASKING` at first and then one of `SENT` (on how many LANs is in `lans`), `BRIDGED` (on its way, and nobody says whether it arrived), `NOT_ALLOWED`, `TOO_OFTEN`, `NO_LAN`, `AWAY`, `NO_BROADCAST`, `RULE` and `UNKNOWN`. That takes 12 seconds at most, and is kept for a minute |

## With the full token: running a heart

| | |
|---|---|
| GET `/status` | for a heart it also has `clients` (machines that are there now), `places` that are taken, also by machines that are only just coming or have gone, of `maxClients` and one more for each member of the networks that this node controls or is on, `pushedOut` (strangers that had to make room for others), `relayedBytes`, `relayRefusedBytes` (dropped because strangers have limits), `blockedRanges` (how many this node has blocked) and `blockedPackets` (how many packets came from there). All count from the start of the node, and none names anybody |
| GET `/blocked` | the addresses and ranges that this node takes nothing from, as a list of texts such as `"203.0.113.0/24"` |
| POST, DELETE `/blocked/RANGE` | blocks one or takes it back, at once and for good: `/blocked/203.0.113.7`, `/blocked/2001:db8::/32`. Both answer the new list. 400 for everybody at once, 404 for one that is not blocked, 409 for a range that has a heart of this node in it, or when 1024 are blocked |

[Settings and files](/docs/reference/settings/#veinconf) has the settings behind these.
