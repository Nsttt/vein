# Vein as a ZeroTier replacement: contract for this stage

Vein must work the way ZeroTier One does: one background service per machine, `vein join NETWORK`, and it stays
joined across restarts. This file is the contract between the parts being built. SPEC.md stays the protocol.

## 1. Vessels: aortas and arteries

A **heart** is a server that introduces nodes to each other: ZeroTier's root. A **vessel** is a signed list of hearts, where
ZeroTier says world. An **aorta**, its planet, is the set everybody uses. An **artery**, its moon, is an extra set that a user
makes and that nodes are *grafted* to: its hearts are used beside the aorta's, never instead of them.

    vessel = body || signature[64]
    body   = version u8 (1) | type u8 (1 aorta, 127 artery) | id addr[10] | timestamp u64be (Unix ms)
           | signer ed[32] | next ed[32] | heart_count u8 (1..4) | hearts
    heart  = x[32] | ed[32] | endpoint_count u8 (1..8) | endpoint[18] * endpoint_count
    signature = Ed25519(signer, "vein vessel v1" || body)

- The id of an artery is the address of the heart it was started from. The id does not change when hearts are replaced.
- A node replaces a vessel it holds only by one with the same type and id, a higher timestamp, and
  `signer == next` of the one it holds. So the key can be rotated, and a stolen heart cannot change its vessel.
- The first copy of an artery is believed when it comes from a file the user placed, or from the seed the user named: a
  node with that address, in a session that proves its key, that is itself a heart of the artery.
- An aorta comes only from the file `aorta` or from what the program was built with, then updates like an artery.
- A vessel always fits one packet. Decoding is strict, as everywhere: no trailing bytes, no duplicate hearts or
  endpoints, no endpoint `may_probe` would refuse (loopback is allowed, for tests).
- **A node that finds its own key in a vessel it holds is a heart.** It needs no other setting.

Inner messages (SPEC section 2):

| type | name | body |
|---|---|---|
| 0x0A | VESSELS | count u8 (0..16), then type u8, id[10], timestamp u64be each |
| 0x0B | VESSEL | one vessel |

A node sends VESSELS to each heart when a session with it opens, then every 10 minutes: every vessel it holds that lists this heart, and, to a seed, the
artery it wants from it, with timestamp 0. A heart answers with one VESSEL for each it holds in a newer version. VESSEL is accepted
only from a heart of that vessel, or from the seed.

`graft ID [SEED]`: without a seed the artery must be in `arteries.d/`. With a seed, the node finds the seed's key with WHOIS
through a heart it has, or uses the endpoint in `KEY@HOST:PORT`, opens a session, and sends VESSELS. It keeps asking until it
has the artery, across restarts. `sever ID` forgets the artery, and drops hearts no other vessel lists.

A heart can have several endpoints. A node tries them in turn, one second apart, and stays with the first that answers. It
keeps sessions with all hearts. For relaying it prefers those of its arteries and those set by hand, and among these the one with the lowest round trip.

### core/vessel.blood, `namespace vein`

    @derive(Copy, Eq, Show) pub enum VesselType { Aorta, Artery }
    pub struct VesselHeart { pub key: Public, pub endpoints: Vec<Endpoint> }
    pub struct Vessel { pub kind: VesselType, pub id: Addr, pub timestamp: u64, pub next: [u8; 32], pub hearts: Vec<VesselHeart> }
    pub fn Vessel.sign(w: Vessel, seed: [u8; 32]) -> Vec<u8> fails { BadInput }
    pub fn open_vessel(signed: [u8]) -> Vessel fails { BadInput }        // checks limits and that signer signed it
    pub fn vessel_signer(signed: [u8]) -> Option<[u8; 32]>
    pub fn replaces(old: Vessel, signed: [u8]) -> bool

### core/engine.blood

    pub fn Node.add_vessel(mut n, signed: [u8], now: Now) -> bool       // from a file. True if it is now in force
    pub fn Node.graft(mut n, id: Addr, seed: Option<Addr>, now: Now)
    pub fn Node.graft_at(mut n, id: Addr, key: Public, at: Endpoint, now: Now)
    pub fn Node.sever(mut n, id: Addr, now: Now) -> bool
    pub struct VesselInfo { pub kind: VesselType, pub id: Addr, pub timestamp: u64, pub waiting: bool, pub seed: Option<Addr>,
        pub hearts: Vec<VesselHeart> }
    pub fn Node.vessel_infos(n: Node) -> Vec<VesselInfo>
    pub fn Node.vessel_blob(n: Node, kind: VesselType, id: Addr) -> Option<Vec<u8>>
    Event.VesselChanged(VesselType, Addr)                                 // save it, or delete it if it is gone
    pub fn Node.is_heart(n: Node) -> bool

`PeerInfo` gains `pub role: PeerRole` (`Aorta`, `Artery`, `Heart` for one set by hand, `Member`, `Other`).

## 2. Routes and DNS

Config version 2. After `members`: `route_count u16be (0..128) | routes | dns_domain_len u8 | domain | dns_count u8 (0..4) | ip[16]*
| flags u8 (bit 0: no broadcast)`.
`route = target ip[16] | prefix u8 | has_via u8 | via ip[16]`. `via` must be the address of a member, or an address in the
subnet. No route inside the subnet may contain another member's managed address unless `via` is that member (a wider one
may: the subnet wins). A config with no routes and no DNS has zeros there. Version 1 is no longer read: nobody has one.

`IpRoute` and `Dns` are in core/netconf.blood, as fields `routes` and `dns: Option<Dns>` of `NetConfig` and `Hosted`.

What a user lets a network do, per network and on this machine only, named as in ZeroTier:

    pub struct Allow { pub managed: bool = true, pub global: bool = false, pub default: bool = false, pub dns: bool = false }
    pub fn allowed_routes(c: NetConfig, a: Allow) -> Vec<IpRoute>       // core/routes.blood
    // What the daemon calls: these also protect the hearts, the LAN and other networks. See SPEC.md section 4.
    pub fn safe_routes(c: NetConfig, a: Allow, me: Addr, u: Underlay) -> Vec<IpRoute>
    pub fn safe_subnet(c: NetConfig, a: Allow, u: Underlay) -> bool     // false: no IPv4 address on the interface

`managed` off: no addresses and no routes. `global`: also addresses and routes outside private ranges. `default`: also
0.0.0.0/0 and ::/0, set as two halves (0.0.0.0/1 and 128.0.0.0/1, ::/1 and 8000::/1) so that the old default route stays,
with host routes for every heart and direct peer through the old gateway. `dns`: use the network's name servers for its domain, or this node if it has none.

## 3. The local API

[API.md](API.md) describes it for people who write a UI. This is the short version.

HTTP/1.1 on 127.0.0.1, TCP, the same port number as UDP. Every request needs the header `X-Vein-Auth: TOKEN` or
`Authorization: Bearer TOKEN`. If it has both, they have to be equal. The token is in `authtoken.secret` (mode 0600), or in
`controllertoken.secret`, which is good for `/status`, `/peer` and `/controller` only and gets 403 for the rest, or in
`usertoken.secret`, which is good for `/status`, `/network` and `/artery`, on 127.0.0.1 only. Compared
in constant time. Requests with a `Host` that is not 127.0.0.1 or localhost, or with an `Origin`, are
refused, which stops web pages from reaching it. It replaces the Unix socket on every system. `PUT` is the same as `POST`.

| | |
|---|---|
| GET /status | address, public key, version, `apiVersion`, `access` (`full`, `controller` or `user`), online, hearts, port, and `problems` in words |
| GET /peer, GET /peer/ADDRESS | peers, with their names and addresses in our networks |
| GET /network, GET/POST/DELETE /network/ID | joined networks. POST joins, or changes `allowManaged`, `allowGlobal`, `allowDefault`, `allowDNS`, `allowWake`, `preferForGames` |
| GET /machine, GET/POST/DELETE /machine/NAME, POST /wake, GET /wake/ID | names for MAC addresses, and waking those machines. With the full token only |
| GET /blocked, POST/DELETE /blocked/RANGE | addresses that this node takes nothing from. With the full token only |
| GET /artery, GET/POST/DELETE /artery/ID | arteries. POST `{"seed": "ADDRESS"}` or `{"seed": "KEY@HOST:PORT"}` grafts |
| GET /controller | `address`, `clock`, and `arteries` with the seeds a new machine can graft to |
| GET /controller/network, POST /controller/network, GET/POST/DELETE /controller/network/ID | hosted networks |
| GET /controller/network/ID/member, GET/POST/DELETE /controller/network/ID/member/ADDRESS | their members. POST `{"authorized": true}` for one that never asked lets it in before it does |

`GET /proof` shows that the node knows a token before anybody sends it, since any program can take the port of a node that
stopped. It works on both listeners and for all tokens. It needs no token, and `X-Vein-Nonce` has to be 64 hex digits. The answer
is `{"port": PORT, "proofs": [CONTROLLER, FULL, USER]}`: HMAC-SHA256 with each token over `vein api v1 PORT N`, in hex, where PORT is
the TCP port that was asked. The console wants this before it sends its token, and so does `vein` for a user.

Most field names follow ZeroTier's JSON where the meaning is the same (`nwid`, `portDeviceName`, `assignedAddresses`, `latency`,
`paths`, `allowManaged`, `authorized`, `activeBridge`, ...). An artery has `hearts` where a moon has `roots`, and the
roles of a peer are `AORTA`, `ARTERY`, `HEART` and `NODE`.

## 4. The command line

    vein status | info            200-style one-line summary for humans, --json for the API's answer
    vein peers | networks | arteries   (aliases listpeers, listnetworks, listmoons)
    vein path NAME                     why a member is reached through a heart or not at all, what would help, and where it was looked for
    vein join INVITE | NETWORK         an invite also grafts to the artery it names, or checks the aorta
    vein leave NETWORK
    vein health                        fails unless a heart answers and the networks in $VEIN_JOIN are up
    vein watch                         a line of JSON with how the machine is, and one whenever that changes
    vein newer [on|off|read FILE]      asks whether there is a newer Vein, has the app do it once a day, or reads the signed list from a file
    vein check FILE                    whether a package is ours, by the signed list beside it
    vein app allow [USER] | forbid USER | list
                                       who may use the app in the tray, and all of the commands above but peers and path without
                                       administrator rights
    vein set NETWORK allowDefault=1    vein get NETWORK SETTING
    vein set NETWORK preferForGames=1  broadcasts and multicasts of programs that name no interface go to this network. One at a time, not on a Mac
    vein set NETWORK allowWake=1       members of that network may have this machine wake others on its LANs
    vein wake MAC|NAME [via MEMBER]    through that member, or without one through every member who bridges
    vein wake save NAME MAC | list | forget NAME
    vein graft ID [SEED] | sever ID    (aliases orbit, deorbit)
    vein artery init [HOST:PORT]...    makes artery.json with this node as the first heart, and a new signing key
    vein artery sign artery.json       writes ID.artery
    vein artery init --aorta ...       makes aorta.json, and vein artery sign aorta.json writes aorta
    vein net ...                       as before, and: net log [NET], net invite NET, net expect NET ADDRESS [NAME], net ignore NET ADDRESS, net about NET TEXT,
                                       net subnet NET SUBNET [PLAN],
                                       net route NET add|del TARGET [via IP], net dns NET DOMAIN IP...,
                                       net broadcast NET on|off, net links NET [on|off], net strangers NET [30d|12h|forever],
                                       net rush NET [on|off|over]
    vein service install | uninstall | start | stop | status
    vein console [user ...]            the page with a login, which runs in a container: see CONSOLE.md
    vein block|unblock RANGE, blocked  take nothing from an IP address or a range, for whoever runs a heart
    vein up                            runs in the foreground. $VEIN_JOIN has invites, and each is used once

Files in the state directory: `identity`, `authtoken.secret`, `controllertoken.secret`, `usertoken.secret`, `aorta`, `arteries.d/ID.artery`, `grafts.json`,
`hearts`, `networks/`, `hosted/`, `local.json`, `machines.json`, `invites.json`, `blocked.json`, `places.json`, `changes.json`, `newer.json`, `release-signers`, `vein.conf`. State directory: `/var/lib/vein` (Linux), `/Library/Application Support/Vein` (macOS), `C:\ProgramData\Vein` (Windows).

### vein.conf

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
| `maxClients` | 4096 | how many machines a heart keeps at one time, from 4096 to 65536. They take memory only once they are there |
| `ownHeartsOnly` | `false` | use only the hearts of the arteries of this node and those set by hand. It does not read the file `aorta`, so nothing goes to those hearts |
| `machineName` | | what the controllers of its networks hear, in place of the first part of the host name. Empty sends them neither a name nor the system and the version of Vein. Which newer settings of a network it can read they hear all the same |
| `reports` | `true` | when a route of a network leads through this machine, tell the controller of that network whether the system forwards IPv4 and IPv6. `false` also refuses what the next one does |
| `reportLinks` | `true` | when a network asks for it, tell its controller once a minute which of its members this machine has talked to, and how it reaches them. `vein networks` says whether one asks |
| `sendRows` | | only on Linux: whether to give the system several datagrams for one peer as one message, which saves processor time. Without this key it does so unless the kernel is a 7.0 or a 7.1 before 7.1.5: those damage such rows on some network cards. Say `true` if your distribution has mended its 7.0, and `false` if sending is far slower than it should be |
| `newerFrom` | | `"https://..."`: where to ask for the list of the newest release, for whoever makes packages of their own. The public keys for that go into the file `release-signers` in the state directory, in the form of `docs/release-signers`, and then count in place of ours |
| `interfacePrefixBlacklist` | `[]` | never reach peers through interfaces whose names start so |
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

## 5. Systems

`node/tap.blood` is the interface. Each system has `node/tap_SYSTEM.blood` and `node/service_SYSTEM.blood`, and `node/system_SYSTEM.blood` for
routes and DNS where that is more than a few lines.

    pub fn service_install(exe: str, dir: str) needs { Native } fails { ServiceError }    // and starts it, at boot too
    service_uninstall, service_start, service_stop, service_state() -> ServiceState { Missing, Stopped, Running }
    // node/service.blood picks, as tap.blood does.

- **Linux:** TAP. systemd unit. Routes with `ip`. DNS through systemd-resolved (`resolvectl`), or nothing with a clear note.
- **macOS 15+:** a pair of `feth` interfaces joined back to back. We read the far end with BPF and write to it with an
  `AF_NDRV` socket. No kernel extension. launchd daemon. Routes with `route`. DNS with `scutil`.
- **Windows 10/11 x86-64:** the `tap-windows6` driver of the OpenVPN project (GPLv2, signed, installed as it is and not linked).
  Overlapped reads, a thread of Windows that wakes the poller, and a fair queue of our own behind the driver's. A real Windows service. IP Helper API or `netsh`. DNS with NRPT.

Everything must be removed again on uninstall, and nothing of the user's may be changed that is not put back.
