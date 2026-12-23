# Vein as a ZeroTier replacement: contract for this stage

Vein must work the way ZeroTier One does: one background service per machine, `vein join NETWORK`, and it stays
joined across restarts. This file is the contract between the parts being built. SPEC.md stays the protocol.

## 1. Worlds: planets and moons

A **world** is a signed list of root servers. A **planet** is the set everybody uses. A **moon** is an extra set that a
user makes and *orbits*: its roots are used beside the planet's, never instead of them.

    world  = body || signature[64]
    body   = version u8 (1) | type u8 (1 planet, 127 moon) | id addr[10] | timestamp u64be (Unix ms)
           | signer ed[32] | next ed[32] | root_count u8 (1..4) | roots
    root   = x[32] | ed[32] | endpoint_count u8 (1..8) | endpoint[18] * endpoint_count
    signature = Ed25519(signer, "vein world v1" || body)

- The id of a moon is the address of the root it was started from. The id does not change when roots are replaced.
- A node replaces a world it holds only by one with the same type and id, a higher timestamp, and
  `signer == next` of the one it holds. So the key can be rotated, and a stolen root cannot change its world.
- The first copy of a moon is believed when it comes from a file the user placed, or from the seed the user named: a
  node with that address, in a session that proves its key, that is itself a root of the moon.
- A planet comes only from the file `planet` or from what the program was built with, then updates like a moon.
- A world always fits one packet. Decoding is strict, as everywhere: no trailing bytes, no duplicate roots or
  endpoints, no endpoint `may_probe` would refuse (loopback is allowed, for tests).
- **A node that finds its own key in a world it holds is a root.** It needs no other setting.

Inner messages (SPEC section 2):

| type | name | body |
|---|---|---|
| 0x0A | WORLDS | count u8 (0..16), then type u8, id[10], timestamp u64be each |
| 0x0B | WORLD | one world |

A node sends WORLDS to each root when a session with it opens, then every 10 minutes: every world it holds, and every
moon it wants, with timestamp 0. A root answers with one WORLD for each it holds in a newer version. WORLD is accepted
only from a root of that world, or from the seed.

`orbit ID [SEED]`: without a seed the moon must be in `moons.d/`. With a seed, the node finds the seed's key with WHOIS
through a root it has, or uses the endpoint in `KEY@HOST:PORT`, opens a session, and sends WORLDS. It keeps asking until it
has the moon, across restarts. `deorbit ID` forgets the moon, and drops roots no other world lists.

A root can have several endpoints. A node tries them in turn, one second apart, and stays with the first that answers. It
prefers the root with the lowest round trip for relaying, and keeps sessions with all of them.

### core/world.blood, `namespace vein`

    @derive(Copy, Eq, Show) pub enum WorldType { Planet, Moon }
    pub struct WorldRoot { pub key: Public, pub endpoints: Vec<Endpoint> }
    pub struct World { pub kind: WorldType, pub id: Addr, pub timestamp: u64, pub next: [u8; 32], pub roots: Vec<WorldRoot> }
    pub fn World.sign(w: World, seed: [u8; 32]) -> Vec<u8> fails { BadInput }
    pub fn open_world(signed: [u8]) -> World fails { BadInput }        // checks limits and that signer signed it
    pub fn world_signer(signed: [u8]) -> Option<[u8; 32]>
    pub fn replaces(old: World, signed: [u8]) -> bool

### core/engine.blood

    pub fn Node.add_world(mut n, signed: [u8], now: Now) -> bool       // from a file. True if it is now in force
    pub fn Node.orbit(mut n, id: Addr, seed: Option<Addr>, now: Now)
    pub fn Node.orbit_at(mut n, id: Addr, key: Public, at: Endpoint, now: Now)
    pub fn Node.deorbit(mut n, id: Addr, now: Now) -> bool
    pub struct WorldInfo { pub kind: WorldType, pub id: Addr, pub timestamp: u64, pub waiting: bool, pub seed: Option<Addr>,
        pub roots: Vec<WorldRoot> }
    pub fn Node.world_infos(n: Node) -> Vec<WorldInfo>
    pub fn Node.world_blob(n: Node, kind: WorldType, id: Addr) -> Option<Vec<u8>>
    Event.WorldChanged(WorldType, Addr)                                 // save it, or delete it if it is gone
    pub fn Node.is_root(n: Node) -> bool

`PeerInfo` gains `pub role: PeerRole` (`Planet`, `Moon`, `Root` for one set by hand, `Member`, `Other`).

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
    // What the daemon calls: these also protect the roots, the LAN and other networks. See SPEC.md section 4.
    pub fn safe_routes(c: NetConfig, a: Allow, me: Addr, u: Underlay) -> Vec<IpRoute>
    pub fn safe_subnet(c: NetConfig, a: Allow, u: Underlay) -> bool     // false: no IPv4 address on the interface

`managed` off: no addresses and no routes. `global`: also addresses and routes outside private ranges. `default`: also
0.0.0.0/0 and ::/0, set as two halves (0.0.0.0/1 and 128.0.0.0/1, ::/1 and 8000::/1) so that the old default route stays,
with host routes for every root and direct peer through the old gateway. `dns`: use the network's name servers for its domain.

## 3. The local API

HTTP/1.1 on 127.0.0.1, TCP, the same port number as UDP. Every request needs the header `X-Vein-Auth: TOKEN`, where the
token is in `authtoken.secret` (mode 0600). Compared in constant time. Requests with a `Host` that is not 127.0.0.1 or
localhost, or with an `Origin` that is not our own, are refused, which stops web pages from reaching it. It replaces
the Unix socket on every system.

| | |
|---|---|
| GET /status | address, public key, version, online, roots, port, and `problems` in words |
| GET /peer | peers, with their names and addresses in our networks |
| GET /network, GET/POST/DELETE /network/ID | joined networks. POST joins, or changes `allowManaged`, `allowGlobal`, `allowDefault`, `allowDNS` |
| GET /moon, GET/POST/DELETE /moon/ID | moons. POST `{"seed": "ADDRESS"}` or `{"seed": "KEY@HOST:PORT"}` orbits |
| GET /controller/network, POST /controller/network, GET/POST/DELETE /controller/network/ID | hosted networks |
| GET /controller/network/ID/member, GET/POST/DELETE /controller/network/ID/member/ADDRESS | their members |

`GET /`, `/page.css`, `/page.js` and `/icon.svg` are the control page. They need no token, hold no secrets and check Host and
Origin like the rest. With `X-Vein-Nonce: N` the answer has `X-Vein-Proof`: HMAC-SHA256 with the token over
`vein page v1 PORT N`, in hex. The page checks that before it sends the token, since any program can take the port of a node
that stopped.

Field names follow ZeroTier's JSON where the meaning is the same (`nwid`, `portDeviceName`, `assignedAddresses`, `role`, `latency`,
`paths`, `allowManaged`, `authorized`, `activeBridge`, ...).

## 4. The command line

    vein ui [link]                opens the control page in the browser, or prints its address
    vein status | info            200-style one-line summary for humans, --json for the API's answer
    vein peers | networks | moons      (aliases listpeers, listnetworks, listmoons)
    vein join NETWORK | leave NETWORK
    vein set NETWORK allowDefault=1    vein get NETWORK SETTING
    vein orbit ID [SEED] | deorbit ID
    vein moon init [HOST:PORT]...      makes moon.json with this node as the first root, and a new signing key
    vein moon sign moon.json           writes ID.moon
    vein moon init --planet ...        makes planet.json, and vein moon sign planet.json writes planet
    vein net ...                       as before, and: net route NET add|del TARGET [via IP], net dns NET DOMAIN IP...,
                                       net broadcast NET on|off
    vein service install | uninstall | start | stop | status
    vein up                            runs in the foreground

Files in the state directory: `identity`, `authtoken.secret`, `planet`, `moons.d/ID.moon`, `orbits.json`, `roots`, `networks/`, `hosted/`,
`local.json`, `vein.conf`. State directory: `/var/lib/vein` (Linux), `/Library/Application Support/Vein` (macOS), `C:\ProgramData\Vein` (Windows).

### vein.conf

Settings of this machine, for a node that runs as a service. JSON, read at the start. Every key may be left out.

| key | default | |
|---|---|---|
| `port` | 9797 | UDP port, and TCP port of the local API. 0 picks one |
| `advertise` | `[]` | `"IP:PORT"` that reach this node from outside, for a port forward made by hand |
| `tcpFallback` | `true` | talk to roots over TCP where UDP is blocked, and as a root listen for nodes that do |
| `tcpPorts` | `[]` | where a root listens on TCP beside its own port. Give it 443 if nothing else there needs it |
| `portMapping` | `true` | ask the router to send the port to us |
| `interfacePrefixBlacklist` | `[]` | never reach peers through interfaces whose names start so |

`--port` and `--advertise` win over the file. An unknown key or a wrong value is an error that names it, but the node still
starts, with all defaults, and `vein status` shows the problem.

GET /status has more for this: `tcpFallbackActive`, `portMapping` (what the router does, in words), `mappedEndpoint` and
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
