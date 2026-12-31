---
title: Local HTTP API
description: Query a Vein node, manage network membership and configure the networks it controls.
---

The CLI and console use the same HTTP API. The node can control a network without joining it.
Choose the endpoint that matches the node's role.

| Operation | Endpoint | Equivalent CLI command |
|---|---|---|
| Inspect this node | [GET /status](/docs/reference/api/#get-status) | `vein status` |
| List networks this node joined | [GET /network](/docs/reference/api/#get-network) | `vein networks` |
| List networks this node controls | [GET /controller/network](/docs/reference/api/#the-controller) | `vein net list` |
| Check a rule without sending traffic | [POST /controller/network/ID/test](/docs/reference/api/#testing-rules) | `vein net test` |

<a id="what-stays-the-same"></a>

## API versioning

`GET /status` and `GET /controller` report `apiVersion` 2. Within a version, the API can add fields and paths.
Documented fields and paths keep their types and meanings. Ignore unknown response fields.

<a id="reaching-it"></a>

## Connection and authentication

The node listens on `http://127.0.0.1:9797` by default. Read `port` in the [state directory](/docs/reference/settings/#the-state-directory)
for the current port. The local listener accepts `Host` values of `127.0.0.1` and `localhost`. The node rejects requests with an `Origin` header.

For a [custom console page](/docs/network/own-page/), use the same-origin `/api/` proxy. The console authenticates the user and
keeps the node token out of the browser. Console permissions still apply.

For a native client, verify the node first. Then send one of `X-Vein-Auth: TOKEN` or `Authorization: Bearer TOKEN`.
Choose the least privileged token that supports the request. `GET /status` reports the token's scope in `access`.

| Scope | File in the state directory | Access |
|---|---|---|
| `controller` | `controllertoken.secret` | `/status`, `/peer` and `/controller`. Setting backup and handover keys requires full access. |
| `user` | `usertoken.secret` | Local requests to `/status`, `/network`, `/watch`, `/artery`, `/newer` and restricted machine and wake operations. |
| `full` | `authtoken.secret` | All node operations. |

<a id="who-gets-your-token"></a>

### Verify the node before sending a token

When the node stops, another program can listen on the same port. Before sending a token, verify that the listener knows it.
The console uses this check. The CLI also uses it when it cannot verify the node's port lock.

1. Generate a fresh nonce `N` of 64 random hexadecimal digits. Send `GET /proof` with `X-Vein-Nonce: N`, no body and no token.
2. Check that the returned `port` matches the requested port. A response has this shape.

   ```json
   { "port": 9797, "proofs": ["...", "...", "..."] }
   ```

3. Check that an entry in `proofs` matches the hexadecimal HMAC-SHA256 of `vein api v1 PORT N` with the token as the key.
   Substitute the decimal port and the nonce. Stop if verification fails. Older nodes without `/proof` return 401.

<a id="the-token-of-users"></a>

### User tokens

Administrators can grant the desktop app and CLI access without `sudo`. The [desktop app installer](/docs/machine/app/#local-user-access)
initially grants access to one user. `sudo vein app allow USER` installs a copy of the user token for another user.
`sudo vein app list` lists grants. `sudo vein app forbid USER` revokes the grant and rotates the token, invalidating old copies.

:::caution[Warning]
Programs running as an authorized user can change routing for everyone on the machine, including the default route.
Revoke access before deleting a system account. Linux and macOS can reassign its numeric ID.
:::

The copy directory is `/var/lib/vein-app` on Linux, `/Library/Application Support/Vein App` on macOS and `C:\ProgramData\Vein App`
on Windows. With `--dir DIR`, use `DIR-app`. The directory contains `port` and one private JSON file per user with `user` and `token`.
Each filename starts with the numeric user ID or Windows SID.

Users can add up to eight arteries and remove user-added arteries. They cannot modify an administrator's arteries.
They can [wake saved machines](/docs/reference/api/#post-wake) using the saved settings.

For a read-only display, `vein watch` prints an initial JSON line and another whenever the state changes. Each network has a
`state` (`ok`, `wait`, `bad` or `off`), display text in `line` and `help`, and an `on` flag.

### From another machine or a container

Remote access is off by default. Set both keys in [vein.conf](/docs/reference/settings/#veinconf) to enable another listener.

```json
{
  "apiListen": "192.168.1.5:9798",
  "allowManagementFrom": ["192.168.1.20", "172.17.0.0/16"]
}
```

Use a local IP address and a dedicated port for `apiListen`. Only clients in `allowManagementFrom` receive a response.
They need a controller or full token. HTTP is unencrypted. Keep this connection inside a trusted network, between local containers
or on a Vein network.

<a id="requests-and-answers"></a>

## Requests and responses

The node accepts one HTTP/1.1 request per connection. Include `Content-Length` for a body.
`PUT` behaves like `POST`. Updates change only the fields supplied. Unknown fields cause an error.
`null` leaves a field unchanged, except for `dns` where it disables DNS.

Responses use JSON. Errors have HTTP status 400 or higher and an `error` message for display.

```json
{ "error": "that address is outside the subnet, reserved or taken" }
```

| HTTP status | Cause |
|---|---|
| 400 | Invalid input, a limit violation or an IPv4 address already in use. |
| 401 | Missing or invalid token. |
| 403 | Insufficient permissions, disallowed host, origin or client address. |
| 404 | Unknown path or resource. |
| 405 | Unsupported method for this path. |
| 409 | Conflict with current state. Check capacity, available addresses, duplicate names or keys, and subnet changes. |
| 411 | Missing `Content-Length`. |
| 413 | Body exceeds 262,144 bytes. |
| 431 | Headers exceed 8,192 bytes. |
| 500 | The node could not save the change. State is unchanged. |
| 501 | Unsupported operation on this platform. |
| 503 | All 32 client slots are occupied. Retry later. |
| 505 | The request requires HTTP/1.1. |

Send the request within 5 seconds and read the response within 30 seconds. Remote clients and local clients with user or
controller tokens share 24 slots while reading. When they exceed that limit the node disconnects the oldest reader.

Names need a visible character. Invalid control characters, direction overrides and zero-width characters in names and descriptions
return 400. Descriptions may include tabs and line breaks.

Times are Unix milliseconds. Zero means never or unknown. A node address has 16 characters, a network ID has 20.
Both use `0123456789abcdefghjkmnpqrstvwxyz`. A network ID starts with the original controller's address.

<a id="with-the-token-of-a-user-or-the-full-one"></a>

## Joined networks

### GET /network

Lists the networks this node has joined, including networks turned off locally.
Use a user or full token. The node returns HTTP 403 for a controller token. To list the networks this node **manages**, use
[GET /controller/network](/docs/reference/api/#the-controller).

HTTP 200 returns an array. This example shows selected fields for a network turned off locally.

```json
[
  {
    "name": "work",
    "status": "OFF",
    "on": false,
    "assignedAddresses": []
  }
]
```

#### Network fields

| Field | JSON type | Meaning |
|---|---|---|
| `id`, `nwid` | string | Two names for the same 20-character network ID. |
| `name` | string | Network name, if known. |
| `controller` | string | Controller address. The POST request uses a key instead. |
| `on` | boolean | `false` keeps the membership but turns off the network here. |
| `status` | string | State of this membership and its local interface. See the table below. |
| `invite` | string | State of the pre-approved invite, independent of `status`. |
| `mac` | string | MAC address of the node on this network. |
| `mtu` | number | Interface MTU in bytes. |
| `portDeviceName` | string | Interface name on this system. |
| `portError` | string | Interface problem, or an empty string. Check this even when `status` is `OK`. |
| `assignedAddresses` | array | IP addresses with prefix lengths, such as `10.77.0.2/24`. An IPv6 address may be the only entry. |
| `bridge` | boolean | Whether this member may bridge a LAN. |
| `broadcastEnabled` | boolean | The controller's `enableBroadcast` setting. |
| `dns` | object | Network DNS configuration, as in [the controller response](/docs/reference/api/#network-settings). |
| `netconfRevision` | number | The network revision this node has received. |
| `hides`, `members` | boolean, number | When `hides` is true, the count includes this node and only the members it can see. |
| `askLinks`, `tellsLinks` | boolean | Whether the network requests connection reports and whether this node sends them. |

The response also includes the local permissions `allowManaged`, `allowGlobal`, `allowDefault`, `allowDNS`, `allowWake` and
`preferForGames` as booleans. [Network permissions](/docs/machine/permissions/#permission-settings) lists defaults and effects.

#### Network states

| `status` | Meaning |
|---|---|
| `REQUESTING_CONFIGURATION` | Waiting for the controller to send the network configuration. |
| `AUTHORIZATION_PENDING` | The machine is waiting for approval. Check `invite` if you supplied a ticket. |
| `ACCESS_DENIED` | The controller denied or revoked access. |
| `PORT_STARTING` | The node is creating the interface. |
| `PORT_ERROR` | The interface failed to start. Inspect `portError`. |
| `OK` | The network is up. Check `assignedAddresses` before using a particular address family. |
| `OFF` | The user turned this network off locally. |
| `OUT_OF_TOUCH` | The offline limit expired. The network resumes when the node receives a recent update. |
| `ENDED` | Access expired while the controller was unreachable. |
| `VEIN_TOO_OLD` | A required network setting needs a newer version of Vein. Update the node. |

An empty `invite` means there is no ticket to process. Otherwise the value is `ASKING`, `GONE` (used, expired or revoked),
`NOT_FOR_THIS_MACHINE` (denied or revoked) or `NO_ROOM`. The node clears this field after admission.

#### Routes and dropped frames

`routes` lists the routes the node uses. Each entry in `refusedRoutes` identifies a `target`, a `via` gateway if specified,
and the `reason` the node rejected that route.

`dropped` counts rejected frames. The `droppedBy` object breaks down the total by cause.

| Counters | Meaning |
|---|---|
| `runt`, `oversize` | Frame too short or too large. See [long frames](https://github.com/Nsttt/vein/blob/main/docs/SPEC.md#long-frames). |
| `rule`, `broadcast`, `storm` | A traffic rule, broadcast setting or rate limit blocked the frame. |
| `noRoute`, `notMember`, `looped` | No route, a missing membership or a loop. |
| `spoofedSource`, `spoofedAddress` | The claimed source or address failed a check. |

### GET /network/ID

Returns one network object with the same fields. A valid ID that this node has not joined returns HTTP 404.

### POST /network/ID

Joins the network or updates local settings. Returns the network object. Check `status` for approval and interface state.
A successful HTTP request can still leave the machine pending.

| Request field | Effect |
|---|---|
| `on` | `false` turns the network off without leaving it. Set it to `true` to resume. Joining with an invite also turns it on. |
| `allowManaged`, `allowGlobal`, `allowDefault`, `allowDNS` | Set individual routing, addressing and DNS permissions on this node. |
| `allowWake` | Allow members to ask this node to wake machines on its LANs. |
| `preferForGames` | Select this network for broadcasts and multicasts when an application specifies no interface. Enabling it deselects any other network. Unsupported on macOS (501). |
| `ticket` | Ticket from a pre-approved invite. Keep it secret. |
| `controller` | Controller key from an invite for the initial join. If this node has already joined with another key, the request returns 409. |

For example, to enable DNS on a joined network, send this JSON body to `/network/ID` with its network ID.

```json
{ "allowDNS": true }
```

### DELETE /network/ID

Leaves the network on this machine. Returns `{"result": true}`. Use `{"on": false}` with POST to keep the membership and settings.

## Peers and status

### GET /status

Returns the local node's status for any valid token. `online` means that at least one heart responds or this node is a heart.
It can take up to 30 seconds to detect that all hearts have stopped responding. Check [GET /network](/docs/reference/api/#get-network)
for the state of each network.

| Field | Meaning |
|---|---|
| `address`, `publicIdentity` | Node address and public identity. |
| `version`, `apiVersion` | Vein release and HTTP API version. |
| `access` | Token scope for this request. |
| `port`, `clock` | Local port and Unix time in milliseconds. |
| `isHeart`, `hearts`, `heartsOnline` | Whether this node is a heart, how many hearts it knows and how many respond. |
| `ownHeartsOnly`, `aorta` | Whether the node excludes hearts from its aorta, and the aorta ID or an empty string. |
| `networks`, `direct`, `relayed` | Active network count and counts of members reached directly or through a heart. |
| `tcpFallbackActive` | Whether the node uses TCP to reach hearts when UDP is blocked. |
| `portMapping`, `mappedEndpoint` | Router port mapping status and external `IP:PORT`, or an empty endpoint. |
| `keptOpenings` | Persistent port mappings, including ones left over from earlier runs. |
| `cards` | Network cards when several are available. Each has a `name`, `main` (the system default) and `emergency` flag. |
| `refused` | Count of forged packets and packets addressed to another node. |
| `slow` | Up to eight active relayed connections. Each entry has `address`, `name`, `reason` and `help`. User tokens receive a reason without the member's address. |
| `problems`, `newer` | Messages for the administrator and the [update status](/docs/reference/api/#get-newer). |

#### Heart statistics

On a heart, these totals cover the current run. They contain no client identities.

| Field | Meaning |
|---|---|
| `clients`, `places` | Current clients and occupied slots, including pending and recently disconnected clients. |
| `maxClients` | Client capacity. The heart also reserves a slot for each member of networks it controls or joins. |
| `pushedOut` | Strangers displaced to make room. |
| `relayedBytes`, `relayRefusedBytes` | Bytes relayed and bytes refused because of limits on strangers. |
| `blockedRanges`, `blockedPackets` | Blocked ranges and packets received from those ranges. |

### GET /peer

A controller or full token can list peers. `GET /peer/ADDRESS` returns one peer, or 404 for an unknown peer.
The controller can know a member without joining its network. To see connections **between** members, enable
[connection reports](/docs/reference/api/#how-members-reach-each-other).

| Field | Meaning |
|---|---|
| `address`, `role` | Node address and role (`AORTA`, `ARTERY`, `HEART` or `NODE`). |
| `member`, `name`, `ipAssignments` | Whether the peer shares a network with this node, its name and assigned IP addresses. |
| `online`, `lastReceive` | Connection state and last receive time. |
| `latency` | Round-trip time in milliseconds, or -1 if unknown. |
| `relayed`, `relayedBytes` | Whether this node reaches the peer through a heart and how many bytes this node relayed for the peer as a heart. |
| `rxBytes`, `txBytes` | Bytes received and sent. |
| `paths` | Current path first, then a second responding path if available. Each has an `address`, `active`, `preferred`, `tcp` and `card`. Both can be active. Only the first is preferred. `card` identifies a non-default network card. |
| `outdated` | `peer` or `self` identifies an incompatible older node. Empty otherwise. |
| `tried`, `leftOut` | Endpoints attempted and skipped. A skipped endpoint has an `address` and `reason`. |
| `reason`, `help` | Diagnosis and suggested action when there is no direct path. |

Display diagnostic text as written. Its wording may change. Some causes, such as a router assigning a different port to each connection,
require observations from two hearts. With only one heart the cause can be unknown.

## The controller

Use a controller or full token. `ID` identifies a network, `ADDRESS` a node. Successful DELETE requests return `{"result": true}`.

| Method and path | Result |
|---|---|
| GET `/controller` | [Controller details](/docs/reference/api/#controller-fields). |
| GET `/controller/network` | Array of networks managed by this controller. |
| POST `/controller/network` | Create and return [a network](/docs/reference/api/#network-settings). |
| GET, POST, DELETE `/controller/network/ID` | Read, update or delete one network. |
| POST `/controller/network/ID/subnet` | [Preview an IPv4 subnet change](/docs/reference/api/#subnet-changes) without applying it. |
| GET `/controller/network/ID/member` | Array of member records, including pending requests. |
| GET, POST, DELETE `/controller/network/ID/member/ADDRESS` | Read, update or remove [a member](/docs/reference/api/#member-management). |
| GET, POST `/controller/network/ID/ticket` | List or create [pre-approved invites](/docs/reference/api/#pre-approved-invites). |
| DELETE `/controller/network/ID/ticket/TICKET` | Revoke a pre-approved invite. |
| POST `/controller/network/ID/test` | [Test traffic rules](/docs/reference/api/#testing-rules) for two members. |
| GET `/controller/network/ID/member/ADDRESS/sees` | List [visible members](/docs/reference/api/#visible-members). |
| GET `/controller/change`, `/controller/network/ID/change` | [Change log](/docs/reference/api/#change-log) for all networks or one network. |

<a id="this-controller"></a>

### Controller fields

| Field | Meaning |
|---|---|
| `controller`, `apiVersion` | `true` and `2`. |
| `address`, `clock` | Local node address and current time. |
| `arteries` | Array of arteries this node uses. Each contains `id` and `seeds`, a list of `KEY@HOST:PORT` strings for `vein graft ID SEED`. |
| `handedOver` | Networks transferred to a different controller. Each record contains `id`, `name` and the new `controller` address. |

<a id="a-network"></a>

### Network settings

Create a private network by sending a body like this to `POST /controller/network`. Choose a subnet that does not overlap a member's LAN.

```json
{ "name": "work", "subnet": "10.77.0.0/24", "private": true }
```

For updates use `POST /controller/network/ID`. The following tables distinguish writable settings from response fields.
The `renameGroup` and `leaveBehind` fields are request-only.

#### Settings

| Field | Type | Effect |
|---|---|---|
| `name` | string | 1–63 bytes, visible to members. |
| `description` | string | Up to 500 bytes, visible only on the controller. |
| `subnet` | string | Required on creation. To update, send only `subnet` and the [preview plan](/docs/reference/api/#subnet-changes). |
| `private` | boolean | Defaults to `true`. New machines need approval. |
| `mtu` | number | 1280–1900 bytes, default 1320. A bridge uses at least 1500. Every network can carry 1500-byte packets. |
| `enableBroadcast` | boolean | Allow Ethernet broadcasts other than ARP. |
| `limitHours` | number | Offline limit in hours, up to 8760. Zero disables the limit. |
| `hides` | boolean | [Hide unreachable members](/docs/network/rules/#hide-machines-from-each-other). Defaults to true for networks created closed, false otherwise. |
| `askLinks` | boolean | Request connection reports. Off by default. Members can see the request and opt out. |
| `strangerHours` | number | Remove inactive strangers on an open network after this many hours. Default 720, maximum 87600, zero disables removal. Only the controller sees it. |
| `approvalInRush` | boolean | On open networks, require approval if strangers take half the free places and at least eight within one day. Off by default. Only the controller sees it. |
| `approvalSince` | time | Start of temporary approval, or 0. Only 0 is writable. See below. |
| `routes` | array | Example `[{"target":"192.168.1.0/24","via":"10.77.0.2"}]`. The network subnet is implicit. Including it is an error. |
| `dns` | object | Domain and name servers, for example `{"domain":"work.example","servers":["10.77.0.1"]}`. See DNS behavior below. |
| `rules` | string array | One rule per string, in evaluation order. See [Rules and groups](/docs/network/rules/). |
| `groups` | array | Read group records with `name` and `members` (count). Write the complete list of names, such as `["laptops","servers"]`. |
| `renameGroup` | object | Send `{"name":"servers","to":"machines"}`. Membership and rule references follow the rename. |
| `leaveBehind` | boolean | Set to `true` to apply a change that older members cannot use. The same option applies to member updates. |

During temporary approval, `private` remains false. New machines stay pending with `authorized: false`.
Posting `approvalSince: 0` admits pending machines within a minute. Setting `private` to true or `approvalInRush` to false
also ends temporary approval.

A new network uses its name under `internal` for DNS. Omit name servers for built-in resolution. The response then includes
`builtIn` set to `true` and one local resolver in `servers`. Set an empty domain or send `dns: null` to disable DNS.

Omitting a group from an updated list removes it, unless a rule still refers to it (409). When one request updates both groups and
rules, the controller creates groups before evaluating rules. If a change would leave members behind, the default response is 409
with names in `error` and addresses in `leftBehind`. The controller applies no change.

#### Network response fields

| Field | Type | Meaning |
|---|---|---|
| `id`, `nwid` | string | The same network ID. |
| `creationTime` | time | When the controller created the network. |
| `revision` | number | Increases on changes visible to members. |
| `changes` | number | Increases on all recorded changes, including controller-only settings and pending requests. Starts at zero. |
| `closed` | boolean | A bare `drop` ends the rule list. Only explicitly allowed traffic and its replies pass, subject to the [rule semantics](/docs/network/rules/#how-rules-work). |
| `authorizedMembers`, `waitingMembers`, `totalMembers` | number | Authorized includes expected machines. Waiting counts pending requests and excludes denied requests. |
| `links` | object | [Connection reports](/docs/reference/api/#how-members-reach-each-other) on a single network when `askLinks` is true. |
| `gateways` | array | One object per distinct `via` in `routes`. Each includes `via` and `forwards`. |
| `turnedAway`, `lastTurnedAway` | number, time | Strangers turned away because their source reached its limit since startup, and the most recent occurrence. |
| `fullShares` | number | Sources at their limit, grouped by IPv4 address, IPv6 /56 or /64, or a heart withholding client locations. Zero on a private network. |
| `newestVersion` | string | Most recent version known from this node, its signed release list or reports from at least two members. Strangers do not count. |
| `behindMembers` | number | Members reporting a version older than `newestVersion`. Excludes members that reported no version. |
| `revoked` | array | Up to 64 recent revocations awaiting acknowledgement. See below. |
| `invite` | string | Regular invite. Empty if the node has neither an artery nor an aorta. |
| `tickets` | array | Active pre-approved invites. |
| `handoverKey` | string | Key authorized for a handover, or empty. |
| `handovers`, `notFollowed` | number | Total handovers and members yet to follow the latest one. |
| `rival` | object or null | Newer state signed by another controller with the same key. Changes return 409 until resolved. |
| `backedUpAt` | time | Backup timestamp after a restore, until a member confirms it knows no newer state. Otherwise 0. |

Even if `changes` stays constant, `gateways`, `links`, `turnedAway`, `lastTurnedAway` and member fields `lastSeen`, `online`
and `physicalAddress` may change. `forwards` is the gateway's report of system forwarding. It is `null` until reported,
after three minutes of silence, when reporting is disabled, or when the address belongs to no member.

Strangers that exceed a source limit wait outside the member list. Each machine counts once. The count can lag during a surge.

Each `revoked` record includes `address`, `name`, `time`, `revision` (first revision without the member) and `notHeard`
(number of missing acknowledgements). When members are hidden, `missedBy` lists the affected peers that previously saw the member.
Some peers may still exchange traffic. Others may have learned about the change from a peer without reaching this controller.

An empty list cannot prove enforcement. A member can misreport its revision. Expired members and inactive strangers removed
automatically do not appear in this list.

#### Deleting a network

`DELETE /controller/network/ID` permanently removes the network. Connected members lose access immediately, including this node
if it was a member. They stay joined with `REQUESTING_CONFIGURATION` until they leave locally.

An offline member learns of deletion when it reconnects only if this node still controls another network or acts as a heart.
Otherwise the member keeps its last configuration until it leaves.

The controller waits for 32,768 more deletions before reusing a deleted network ID. Restoring an old state directory can reuse
an ID sooner. Store `creationTime` alongside `id` in external records or keep notes in `description`.

### How members reach each other

When `askLinks` is enabled, members report connections from the preceding minute once per minute.
Only `GET /controller/network/ID` includes the `links` object. The list endpoint omits it.

| Field in `links` | Meaning |
|---|---|
| `direct`, `relayed` | Number of pairs that communicate directly or through a heart. |
| `unconnected`, `mixed` | Pairs with no connection despite both members being online, and pairs whose reports disagree. |
| `telling`, `silent` | Members reporting in the last three minutes, including empty reports, and online members without a recent report. A member can decline reporting. |
| `unnamed` | Peers omitted from reports. Each member can report up to 64 peers. |
| `pairs` | Up to 1,000 pairs, with connection problems first. |

Example of one pair with conflicting reports

```json
{
  "members": ["1c5g7q2w8e4r9t3y", "9kq8yn4b7tz2m5c1"], "names": ["nas", "laptop"], "path": "MIXED",
  "says": [
    { "path": "DIRECT", "reason": "", "latency": 23.4, "asked": 64, "lost": 2 },
    { "path": "RELAYED", "reason": "UDP is blocked where laptop is.", "latency": null, "asked": 0, "lost": 0 }
  ]
}
```

`says` follows the order of `members`. A null entry means the member did not report this pair.
`path` is `DIRECT`, `RELAYED` or `NONE`. A pair can also be `MIXED`. `latency` is the round trip in milliseconds or null if unknown.

`lost` counts unanswered probes among the last `asked` probes on the direct path. When `asked` is zero, including relayed paths,
packet loss is unknown. A few lost probes can occur by chance. See [measurement limits](https://github.com/Nsttt/vein/blob/main/docs/SPEC.md#how-members-reach-each-other).
Use `reason` only for display.

### Testing rules

`POST /controller/network/ID/test` evaluates a connection without sending traffic or changing any settings.
Supply two distinct member addresses. This example tests SSH from a laptop to a server.

```json
{ "from": "1c5g7q2w8e4r9t3y", "to": "9kq8yn4b7tz2m5c1", "protocol": "tcp", "port": 22 }
```

Set `protocol` to `tcp` or `udp` with a destination `port`, or `ping` without a port. The test assumes source port 50000.
Include an optional `rules` array to test a draft in place of saved rules. The result applies to these members' addresses.
A machine behind a bridge may match different rules.

The `results` array includes IPv6 and, when both members have IPv4 addresses, IPv4.

| Field | Meaning |
|---|---|
| `ip` | `IPv4` or `IPv6`. |
| `passes` | Whether the rules permit the initial packet. |
| `rule`, `text` | Matching rule number (starting at 1) and text. Zero and an empty string mean no match. |
| `answered` | Whether the rules also permit the reply. |
| `answerRule`, `answerText` | Number and text of a rule that blocks the reply. |

<a id="another-subnet"></a>

### Subnet changes

`POST /controller/network/ID/subnet` with `{"subnet":"10.9.0.0/16"}` previews the change without applying it.

| Field | Meaning |
|---|---|
| `from`, `to` | Current and proposed subnet. |
| `revision` | Network revision used for the preview. |
| `changes` | Array of changes with `kind`, `address`, `name`, `from` and `to`. |
| `problems` | Blocking conditions and suggested actions. |
| `plan` | Confirmation string. Empty while there are problems. |

The `kind` identifies a `member`, `expected` machine, `away` machine with a reserved address, `route`, `nameServer` or `rule`.
The last three kinds have empty `address` and `name`. Routes and rules include the full old and new values.

To apply the preview, send the same `subnet` and the returned `plan` together to `POST /controller/network/ID`.
The controller applies all changes in one revision. If the result would differ from the preview, it returns 409 and makes no changes.
Request a new preview.

A member keeps its IPv4 address if it fits the new subnet, otherwise it retains its host portion. IPv6 addresses stay unchanged.
The preview reports conflicts if host bits do not fit, a route or name server points to a nonmember, a rule or route names
part of the old subnet, or the change would alter whether a rule applies to the network.

<a id="a-member"></a>

### Member management

Use `GET /controller/network/ID/member/ADDRESS` to read a member. A pending request has both `authorized` and `denied`
set to false. Verify the address against the one on the joining machine before you approve it. A machine can claim any name.

To approve the request and assign the name `web`, send this body to `POST /controller/network/ID/member/ADDRESS`.

```json
{ "authorized": true, "name": "web" }
```

The API does not automatically copy `claimedName` to `name`. The console can send both the approval and a name.
Posting approval before a machine requests access marks it as `expected`. Its address derives from its keys.
If it cannot join later, check `problems` in `/status`.

| Action | Request | Effect |
|---|---|---|
| Deny a pending request | POST `{"denied":true}` | Reject the request and notify the machine. |
| Revoke access | POST `{"authorized":false}` | Keep the member's name and IP for later restoration. For an expected machine, cancel pre-approval. |
| Restore access | POST `{"authorized":true}` | For expired access, also supply a future `until` or 0, otherwise the request returns 409. |
| Remove a record | DELETE | Discard the record. The machine can request access again, or immediately rejoin an open network. |

On an open network, machines joining within three seconds share one revision. They can appear as authorized while still waiting
for the signed revision. If a source has reached its limit, further requests wait outside the member list. The network counts
these in `turnedAway`. Explicitly approving the address overrides that limit.

#### Writable member fields

| Field | Type | Constraints and effect |
|---|---|---|
| `authorized`, `denied` | boolean | Membership approval and request denial as described above. Open networks can authorize a machine automatically. |
| `name` | string | Up to 63 bytes, empty for no name. Visible to members. |
| `description`, `owner` | string | Controller-only note (up to 500 bytes) and owner (up to 63 bytes). The owner has no additional rights. |
| `until` | time | Expiry in Unix milliseconds. Use a future date before 2201, or 0 for no expiry. Visible to members. Expiry clears authorization but keeps the date. |
| `groups` | string array | Replace group membership. An empty array removes the member from all groups. |
| `activeBridge` | boolean | Permit this member to bridge other machines. |
| `ipAssignments` | string array | One IPv4 address or none. Sending an empty array preserves an existing address or selects one. |
| `whole` | boolean | Send the whole list for a possible handover. Setting true requires `hides`, otherwise the response is 409. |
| `replacedBy` | string | Write only. Send the replacement machine's address by itself. Returns the replacement record. |

Replacement transfers the name, IPv4 address, bridge permission, description, owner, expiry and groups.
The original machine loses access and is marked denied. The replacement becomes a member immediately or when it first requests access.
An existing member as the replacement or expired access on the original returns 409.

#### Additional member response fields

| Field | Meaning |
|---|---|
| `id`, `address`, `nwid` | The first two identify the same node. `nwid` is its network ID. |
| `identity` | Public identity, empty for a machine that has only been pre-approved. |
| `expected` | Approved before the first request. |
| `stranger` | Joined an open network automatically. Setting `authorized`, `name`, `description`, `groups`, `owner`, `until`, `activeBridge` or `ipAssignments` ends automatic removal. |
| `ipv6` | Fixed IPv6 address derived from the member's key. |
| `dnsName`, `dnsNameShared` | Built-in DNS name or empty when disabled, invalid or shared. The flag marks a collision. Built-in DNS rejects new collisions. |
| `creationTime`, `lastSeen` | First request and last contact. Members check in every minute. The controller saves last contact daily and on shutdown, so it can be a day old after a crash. |
| `online` | The controller heard from this member within three minutes. |
| `notFollowed` | This member has not yet followed the latest handover to this controller. |
| `mayMiss` | Earliest revision this member might lack. Zero means no known gap. A member may still reach machines revoked at or after this revision unless excluded by `missedBy`. |
| `sees` | Count of visible peers for a member that has joined a network with `hides`. |
| `canTakeOver` | The member reports receiving the whole list needed for handover. |
| `claimedName`, `claimedSystem`, `claimedVersion` | Self-reported name, OS and version, even for pending machines. Empty when withheld. Unsafe control and direction characters become `?`. |
| `tooOldFor`, `cutOff` | Unsupported features based on the last report. `cutOff` indicates the network is off for this member. Otherwise only affected peers are unreachable. |
| `behind` | The reported version precedes the network's `newestVersion`. |
| `usedTwice` | Endpoints of machines sharing this key. An unknown endpoint is an empty string. An empty array indicates no known conflict. See `/status` for details. |
| `invitedBy` | Creator of the pre-approved invite, or empty. |
| `physicalAddress` | Last known `IP:PORT`, empty for contact through a heart. |

<a id="an-invite"></a>

### Regular invites

A regular invite describes how to reach a network. On a private network it grants no access by itself.
Pass the entire line to `vein join` or the app. Avoid parsing invites in clients. Their format can change.

| Form | Meaning |
|---|---|
| `vein1/NETWORK/ARTERY/KEY@HOST:PORT/` | Add the specified artery and contact its heart. |
| `vein1/NETWORK/aorta/ID/` | Requires the same aorta and access to its hearts. A missing or different aorta or `ownHeartsOnly` prevents this join. |
| `vein2/NETWORK/.../.../CONTROLLER/` | After a handover, the invite also carries the new controller key. |

<a id="a-pre-approved-invite"></a>

### Pre-approved invites

:::caution[Warning]
A pre-approved invite authorizes its holder to join. Treat it as a password. The controller stores only a hash and returns the
invite once. Keep the invite out of logs.
:::

A pre-approved invite begins with `vein1-secret/NETWORK/TICKET/` or `vein2-secret/NETWORK/TICKET/`.
It carries the same heart selection and, after a handover, the controller key.

`POST /controller/network/ID/ticket` accepts the following fields.

| Field | Default and constraints |
|---|---|
| `once` | `true` for single use. Set to `false` to allow multiple machines. |
| `hours` | 168 for single use or 1 for multiple uses. Maximum 2160. |
| `name` | Optional machine name for a single-use invite. |

The response includes `id`, `invite`, `once` and `until`. HTTP 409 means the network has no invite yet, the name is taken
or 64 active invites already exist. GET lists active tickets with `id`, `once`, `until`, `made`, `by`, `name` and `used` (join count).

Revoking a ticket leaves existing members connected. A denied or revoked machine cannot use a ticket, but a removed machine can.
Revoke the ticket too if necessary.

### Visible members

`GET /controller/network/ID/member/ADDRESS/sees` returns the network `revision` and a `sees` array.
Each record has an `address`, `name`, first matching `rule` that permits traffic (empty for implicit access)
and `sends` indicating whether the named source sends that traffic. If `hides` is off, the node returns 409.

### Handover and conflicting controllers

To register a handover key or backup key, use the full token without an `X-Vein-By: user` header.
The node returns 403 otherwise. The console cannot register these keys. See [controller recovery](/docs/network/lost-controller/).

| Method and path | Request and result |
|---|---|
| POST `/controller/network/ID/handover` | Send `key` from `vein handover init`. Returns the network or 409 if another key is already set. |
| GET `/controller/handover/ID` | On a member that does not control this network, returns `id`, `name` and the `request` to sign with `vein handover sign`. |
| POST `/controller/handover` | Send the signed `handover`. This node takes control and returns the network. |
| POST `/controller/network/ID/rival` | Set `with` to `"theirs"` to accept the other controller's signed state or `"ours"` to keep local state. Returns the network. |

A non-null `rival` contains `revision`, `signed` (time), `known` (a member reported this state) and `changes`
(one description per difference). Resolve the conflict before making further changes.

### Backups and restore

A backup covers every network on the controller. Only console admins can access backups through the console.

| Method and path | Request and result |
|---|---|
| GET `/controller/backup` | Encryption `key`, interval in `hours`, `folder`, `last` backup, `problem` and `mayRestore`. |
| POST `/controller/backup` | Set `hours` or `key`. An empty key disables backups. Key changes require full access as described above. |
| POST `/controller/backup/now` | Request a backup within one second. |
| GET `/controller/backup/piece/N` | Read the newest backup from byte N. Returns `name`, `size`, `at` and base64 `data` in chunks of up to 128 KiB. |
| POST `/controller/restore/piece` | Upload chunks with byte offset `at` and base64 `data`. Start at zero. Maximum backup size is 64 MiB. |
| POST `/controller/restore` | Send the decryption `key`. The node verifies the backup, returns `address`, `made`, `networks` and `notJoined`, then restarts as the restored controller after one second. |

The receiving node must control no networks. With a controller token, it must also have joined none.
In that case the node skips rejoining the original controller's networks and returns their IDs in `notJoined`.

<a id="the-log-of-changes"></a>

### Change log

`GET /controller/change` includes deleted networks. `GET /controller/network/ID/change` filters by network.
Both return changes in reverse chronological order. The controller keeps up to 500 changes per network and 2,000 overall.
When space runs out, it discards the oldest entry from the network with the most entries.

| Field | Meaning |
|---|---|
| `at` | Event time. |
| `from`, `by` | Source and actor. Sources include `user` (console username), `command` (local CLI), `program`, `invite` (invite creator) and `date` (expiry). |
| `network`, `networkName` | Network ID and name after the change. |
| `member`, `memberName` | Member address and name. Both are empty for settings. |
| `what` | Change type. Clients should accept new types. |
| `was`, `now` | Previous and current values where applicable, truncated for long values. For routes, rules and network groups these are the removed and added lines. |
| `text` | Display message without the time or actor. Its wording may change. |

| Scope | Values of `what` |
|---|---|
| Network | `made`, `deleted`, `name`, `description`, `access`, `subnet`, `mtu`, `strangers`, `rush`, `rushOver`, `broadcast`, `links`, `limit`, `hides`, `dns`, `routes`, `groups`, `rules` |
| Controller | `handoverKey`, `tookOver`, `wentOn` (with `theirs` or `ours`), `backupKey` and `backupHours` (the last two have no network) |
| Membership | `approved`, `denied`, `pending`, `revoked`, `ended`, `replaced` (`now` holds the replacement address), `expected`, `unexpected`, `removed` |
| Member details | `name`, `description`, `owner`, `until`, `address`, `bridge`, `groups`, `whole` |
| Invites | `ticketMade`, `ticketGone` |

The log records actual changes. It excludes rejected requests, requests that change nothing, join requests and automatic admission to open networks.

A trusted application can identify its authenticated user with `X-Vein-By: user NAME`. Names must be 1–63 bytes.
An invalid header returns 400. The node trusts the caller's attribution. Derive the username from the authenticated session
and discard any such header supplied by a browser.

## Arteries and updates

These operations accept a user or full token. A user token works only on the local machine.

### GET /artery

Returns the node's arteries. `GET /artery/ID` returns a single artery or 404.

| Field | Meaning |
|---|---|
| `id`, `timestamp` | Artery ID and timestamp of the active version. |
| `waiting` | The signed list has not arrived yet. |
| `seed` | Initial contact for the artery, if supplied. |
| `hearts` | Each heart has an `address`, public `identity` and `stableEndpoints` (an array of `IP:PORT` strings). |

### POST /artery/ID

Adds an artery. Supply `{"seed": "ADDRESS"}` for a known node or `{"seed": "KEY@HOST:PORT"}` for an initial connection.
`DELETE /artery/ID` stops using it. A user token cannot change an artery added by an administrator.

### GET /watch

Returns `status`, `networks` and `machines` from `/status`, `/network` and `/machine` in one object.
`vein watch` polls this endpoint every two seconds and prints a JSON line on each change.

### GET /newer

| Field | Meaning |
|---|---|
| `state` | `newer`, `current`, `old` (release list expired) or `unknown`. |
| `line` | Human-readable status. |
| `newest`, `released` | Latest known version and release date. |
| `signed`, `asked` | Last signature time and last successful check, in Unix milliseconds or 0. |
| `from`, `on` | Update source and whether the app checks daily. |

### POST /newer

Submit `{"list": "...", "signature": "..."}` with the contents of `vein-release.txt` and `vein-release.txt.sig`.
An untrusted signature returns 400. An older list returns 409. Setting `{"on": true}` requires the full token.

<a id="with-the-full-token-waking-machines"></a>

## Wake-on-LAN

### GET /machine

List saved machines or read one with `GET /machine/NAME`. A full token can save a machine with `POST /machine/NAME`
or remove it with `DELETE /machine/NAME`. The request body contains `mac` and an optional `via` member address.

### POST /wake

Send a wake request to a member on the target LAN. A user token can only use a saved combination of `mac` and `via`.
A full token can specify another target. Omit `via` to ask every member that bridges a LAN.

```json
{ "mac": "02:11:22:33:44:55", "via": "1c5g7q2w8e4r9t3y" }
```

A `via` address that identifies no other member returns 404. No bridge or too many concurrent requests returns 409.
A successful request returns an `id` and a `ways` array immediately. Each entry describes one member asked to send the packet.

| Field | Meaning |
|---|---|
| `address`, `name` | Member address and name. |
| `network`, `networkName` | Network ID and name. |
| `bridge` | Whether the packet travels through a bridge. |
| `state` | Initially `ASKING`. Results include `SENT`, `BRIDGED`, `NOT_ALLOWED`, `TOO_OFTEN`, `NO_LAN`, `AWAY`, `NO_BROADCAST`, `RULE` and `UNKNOWN`. |
| `lans` | Number of LANs the member sent the packet to when `state` is `SENT`. |

### GET /wake/ID

Poll the same result for up to 12 seconds. The node retains it for one minute. `BRIDGED` has no delivery confirmation.
Even `SENT` only confirms transmission. Check that the target responds separately.

<a id="with-the-full-token-running-a-heart"></a>

## Heart access controls

Use a full token to manage blocked addresses. [GET /status](/docs/reference/api/#heart-statistics) includes counters.

| Method and path | Result |
|---|---|
| GET `/blocked` | Array of blocked IP addresses and ranges, such as `"203.0.113.0/24"`. |
| POST `/blocked/RANGE` | Block an address or range immediately and persist the change. Returns the updated list. |
| DELETE `/blocked/RANGE` | Remove the block and return the updated list. |

Examples include `/blocked/203.0.113.7` and `/blocked/2001:db8::/32`. Blocking all addresses returns 400.
Removing an unknown range returns 404. The node returns 409 for a range containing a heart it uses, or when the list is full (1,024 ranges).

See [Node configuration](/docs/reference/settings/#veinconf) for persistent settings.
