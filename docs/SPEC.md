# Vein: protocol and module contract

Vein is a virtual Ethernet switch that spans the internet. Machines join a
network by id and behave as if they were plugged into the same switch. Every frame is end-to-end encrypted.

- **VL1** (peer to peer): identities, sessions, relaying through hearts, NAT hole punching.
- **VL2** (Ethernet): networks, a controller that signs membership, a switch, ARP/ND proxying, flow rules.

The core (`core/`, package `vein`) does no I/O and has no capabilities. The caller passes in datagrams,
frames and the time, and gets back datagrams and frames to send. The same code runs in tests, in the
simulator, in a browser and in the daemon (`node/`, package `veind`).

## 1. Identity

- Secret: 96 bytes, an X25519 secret, an Ed25519 seed, and 32 bytes that the **lasting keys** follow from. Those are the two that a quantum computer is not known to break.
  With `derive(what, secret) = BLAKE2s-256("vein derive v1" || what || secret)` and `s` for the last 32 bytes:
  - `slh`, an SLH-DSA-SHA2-128f key (FIPS 205) made of the first 48 bytes of `derive("node slh-dsa 1", s) || derive("node slh-dsa 2", s)`. It signs what a controller says.
  - an ML-KEM-768 key (FIPS 203) with the seed `derive("node ml-kem 1", s) || derive("node ml-kem 2", s)`. It shows in each [key exchange](#the-second-key-exchange)
    who is there. `kem` is `BLAKE2s-256("vein kem v1" || its public key)`.
- `Public { x, ed, lasting }` are the public keys as they are written down everywhere: 96 bytes, with `lasting = BLAKE2s-256("vein lasting v1" || slh || kem)`.
- **Address** (80 bits): the first 10 bytes of `BLAKE2s-256("vein addr v2" || x || ed || lasting)`. Text form is 16
  characters of lower-case Crockford base32.
- **Card** (192 bytes): `x || ed || slh || kem || Ed25519(ed, "vein card v2" || all before it)`. It proves the holder of `ed`
  vouches for `x`. A reader checks the signature. For the lasting keys it proves nothing by itself: the address does, or a certificate.
- **A lasting signature** (17,152 bytes) of a node is `slh || kem || SLH-DSA(context, message)`. A reader checks that the hash of the first two is `lasting`.
- **A key that people keep in a file**, for lists of hearts and handovers, is a secret `t` of 32 bytes. Two keys follow from it: Ed25519 with the seed `derive("hand ed25519", t)`,
  and SLH-DSA-SHA2-128s made of 48 bytes of `derive("hand slh-dsa 1", t) || derive("hand slh-dsa 2", t)`. Its public half is `BLAKE2s-256("vein signer v1" || ed || slh)`, and a
  signature by it (7984 bytes) is `ed || slh || Ed25519[64] over context || message || SLH-DSA(context, message)`. **It holds only if both do.** The code is in `core/session/signing.blood`.
- **Network id** (96 bits): controller address, then a big-endian u16, drawn at random from the free ones above 0. Text form is
  20 characters.
- **Member MAC**: the first 6 bytes of `BLAKE2s-256("vein mac v1" || netid(12) || addr(10))` with bit 0 of
  byte 0 cleared and bit 1 set (unicast, locally administered).
- **Member IPv6**: byte 0 is `0xfd`, bytes 1..6 are the first 5 bytes of `BLAKE2s-256("vein v6 v1" || netid)`,
  bytes 6..16 are the node address. The prefix length on the interface is 48.

## 2. Sessions

The outer packets are **exactly WireGuard's** (types 1 to 4, `Noise_IKpsk2_25519_ChaChaPoly_BLAKE2s`, the
construction and identifier strings, `mac1`, `mac2`, cookies, TAI64N, 8-byte little-endian counters). The
preshared key is the result of [a second key exchange](#the-second-key-exchange), or zero for the first session of a pair. This lets the Linux kernel's WireGuard check our handshake, and
`lab/cases/wireguard.sh` does that with a plain WireGuard peer built on these two modules (`lab/checks/wireguard`).

Timers start from the WireGuard paper: rekey after 120 s (initiator only), reject after 180 s, keepalive after
10 s of one-way frames, new handshake after 15 s without an answer to a frame. These differ:

- A handshake is retried after 1 s twice, then every 2 s, and after 20 tries every 5 s, plus up to 333 ms of
  jitter. A retry goes through each live heart in turn, and also to the last direct endpoint that worked.
- Either side renews a session in use once it is 150 s old, in case both think the other is the initiator.
- When both sides open a session at once, the one with the lower X25519 key drops its own handshake. Whoever
  answers an initiation starts none of its own for 2 s.
- An initiator whose HELLO is not answered within 5 s starts again.
- Requests (NET_HELLO, NET_FETCH, and PROBE to a heart) are answered at once, so 4 s of silence means a dead session.
- An initiation with an old timestamp is still answered, because the sender's clock may have gone back. It cannot
  displace a handshake in progress, and it changes nothing else until its sender proves it has the keys. An
  initiation with the same timestamp as one of the last two is dropped: a start has [two](#the-second-key-exchange).

Plaintext is padded with zeros to a multiple of 16. The inner format is ours. Its first byte never has 4 or 6
in the high nibble, so it cannot be mistaken for an IP packet.

    inner = type u8 | zero u8 | len u16be | body[len] | zero padding to a multiple of 16

An empty plaintext is a WireGuard keepalive.

| type | name | body |
|---|---|---|
| 0x01 | HELLO | version u8, oldest u8, flags u8 (bit 0: sender is a heart), fields |
| 0x02 | PROBE | txid u64be |
| 0x03 | PROBE_ACK | txid u64be, endpoint (where the probe came from) |
| 0x04 | WHOIS | addr[10] |
| 0x05 | WHOIS_OK | fields |
| 0x06 | RELAY | dst addr[10], packet (to a heart) |
| 0x07 | RELAYED | src addr[10], packet (from a heart) |
| 0x08 | ENDPOINTS | count u8 (at most 16), endpoint[count] |
| 0x09 | UNREACHABLE | addr[10] (the heart has no session with it, for WHOIS or RELAY) |
| 0x0A | VESSELS | count u8 (at most 16), then type u8, id[10], timestamp u64be each |
| 0x0B | VESSEL | one signed vessel (8184 to 9033 bytes, so it goes in [pieces](#long-messages)) |
| 0x0C | OUTSIDE | u8: how others see the sender. 1 its port stays the same, 2 it changes from place to place, 3 no UDP, all else not known |
| 0x0D | OFFER | algorithm u8, number u64be, public key (1184 bytes), ciphertext (1088 bytes). See [The second key exchange](#the-second-key-exchange) |
| 0x0E | ANSWER | algorithm u8, number u64be, two ciphertexts (1088 bytes each) |
| 0x0F | KEY | the lasting ML-KEM public key of the sender (1184 bytes), or nothing to ask for that of the other one |
| 0x10 | NET_HELLO | netid[12], have_revision u64be, fields |
| 0x11 | NET_STATUS | netid[12], status u8: to somebody who is not a member, or for whom there is nothing new |
| 0x12 | LONG | number u32be, size u16be, index u8, bytes: a piece of a [long message](#long-messages) |
| 0x14 | NET_HEAD | the signed head of a network's config, 162 bytes: to a member |
| 0x15 | NET_FETCH | netid[12], from u64be, to u64be, chunk u16be. With the top bit of `chunk` the rest of it counts quarters of 256 bytes. See [Fetching](#fetching) |
| 0x16 | NET_PART | netid[12], from u64be, to u64be, size u32be, chunk u16be as asked for, bytes (1024 or 256, or fewer in the last one) |
| 0x17 | HANDOVER | netid[12], number u32be, 0 or 1 signed handover of 8161 bytes. See [Handovers](#handovers) |
| 0x18 | NET_REPORT | netid[12], fields with numbers of their own: what a member tells the controller. See [Reports](#reports-of-members) |
| 0x19 | NET_TICKET | netid[12], mark[32], u8 what came of the ticket with that mark: 0 the sender is in, 1 no such ticket, 2 not for this machine, 3 no room now, 4 and all else not known: later. See [Tickets](#tickets) |
| 0x1A | NET_ASK | netid[12], number u32be (of handovers that the sender knows), have_revision u64be: has another member something newer? See [Members pass it on](#members-pass-it-on). Where members are [hidden](#hidden-members) it goes to the controller too |
| 0x1B | NET_NEWS | number u32be (the same), the signed head that the sender has in force, 162 bytes: to another member |
| 0x20 | FRAME | tag u32be, Ethernet frame without FCS |
| 0x21 | FRAME_PART | tag u32be, number u32be, piece u8 (0 or 1), size u16be of the whole frame (at most 1522), bytes. See [Long frames](#long-frames) |
| 0x22 | GROUPS | tag u32be, boot u64be, number u32be, kind u8 (0 these, 1 everything, 2 heard), mac[6] each (at most 64, rising, only with kind 0). See [Multicast](#multicast) |
| 0x23 | WAKE | netid[12], txid u64be, mac[6]. Please wake that machine on your LAN |
| 0x24 | WAKE_OK | txid u64be, u8 what came of it: 0 sent, 1 not allowed, 2 too often, 3 on no LAN, all else not known, u8 on how many LANs |

An endpoint is 18 bytes: ip[16] (IPv4-mapped for IPv4), port u16be.
NET_STATUS status: 0 a member, and what it has is all that there is for it, 1 pending authorization, 2 denied, 3 no such network.
The frame tag is the first 4 bytes of `BLAKE2s-256("vein tag v1" || netid)`.

### Versions and features

    field = kind u16be | len u16be | value[len]

Fields fill the rest of the body, each kind at most once and in rising order. Kind 0 is not used.

| kind | name | value | in |
|---|---|---|---|
| 1 | CARD | card[192]: x[32], ed[32], slh[32], kem[32], signature[64] | HELLO, WHOIS_OK |
| 2 | BOOT | u64be, random and new at each start of the node | HELLO |
| 4 | NAME | what the machine calls itself, UTF-8, at most 63 bytes | NET_HELLO |
| 5 | SYSTEM | its operating system, UTF-8, at most 32 bytes | NET_HELLO |
| 6 | VEIN | its version of Vein, UTF-8, at most 32 bytes | NET_HELLO |
| 8 | PLACE | near[8], wide[8]: where the client is, as numbers of the heart. See [Strangers](#strangers-in-an-open-network) | WHOIS_OK |
| 13 | KNOWS | which kinds in a config that must be known the sender knows. See [What a member knows](#what-a-member-knows) | NET_HELLO |
| 14 | EXCHANGE | one byte for each algorithm of the [second key exchange](#the-second-key-exchange) that the sender can do. 1 is ML-KEM-768 | HELLO |
| 16 | TICKET | 16 random bytes that let the sender into the network by itself. See [Tickets](#tickets) | NET_HELLO |
| 18 | PART | nothing: the sender has only its own part of the list. See [Hidden members](#hidden-members) | NET_HELLO |
| 19 | HEARD | u64be, the revision of a later charter that it has heard of from other members | NET_HELLO |

A reader **skips fields and flags it does not know**. So a new feature is a new field in HELLO, and both sides use it once both have
named it. Never conclude from the version that a peer has a feature. Another kind of key is a field beside CARD, or instead of it.

What every node of this version can do has no field. 3, 9 to 12, 15 and 17 said such things before version 5 of the protocol. They are given out, so the next free kind is 20.

`version` is 5, and it is for changes that a node cannot leave out. Before 1.0.0 a new version may leave all older ones behind, and 5 does: `oldest` is 5 as well. `oldest` is the oldest version the sender still talks to, which
rises only when an older one is not safe any more. Two nodes fit if neither version is below the other's `oldest`. If they do not, each
answers the HELLO of the other with its own, so both know, and takes nothing else from it until a HELLO that fits. `/peer` says which of
the two is too old.

**One key on two machines** (`core/network/twice.blood`). Each start of a node has another BOOT. So a restart shows a new number, and when an older one comes back, two machines
have one key: a copied disk or container volume, or a stolen key. A node says so if a HELLO with an older number comes in a session that began at least 5 s after the first HELLO
with the newest number. Only a machine that is on and has the key can begin a session, so this holds whatever somebody on the way repeats or holds back.

- It remembers 8 starts of each peer, with the place that each was heard from, or that it named in ENDPOINTS if its HELLO came through a heart, for nodes that it has dealings with (`Node.knows`), in memory. A heart keeps nothing of this about strangers.
- The two get in each other's way at once: each new session of one ends that of the other, which begins another one after 4 s of silence. A node that finds its heart again
  asks its controllers for news, so the controller notices in about half a minute, also when neither has anything to say.
- It is in `problems` and in the list of members for 10 minutes after the last sign, and in the log once in that time. Nothing else follows from it. No node hears from another one that
  its key is used twice, and none gives up its key.

To add a feature: take the next free kind, write it into this table, let a node act on it only when the peer has sent it too, and add a
test with a peer that has not. `core/wire_tests.blood` has a HELLO from the future, and `core/sim/vectors_tests.blood` the exact bytes of
today's, so that nobody changes them by accident. `lab/cases/mixed.sh` runs the program of the last release and the new one on one network. When no version that we still talk to is
without the feature, its field goes, and with it the code for those who had none.

A node says all that it has to say in each NET_HELLO. It says it once more when it hears of its first config, before it asks for the pieces: in an open network the controller may first have to
[ask a heart](#strangers-in-an-open-network) where the newcomer is, and keeps nothing of a stranger meanwhile. So it knows what a member knows by the time
that this one has the network.

Of a HELLO with a version below 2 only that byte counts. No release had one.

A decoder must accept arbitrary bytes. It returns `.None` or fails. **It never traps**: a trap kills the
daemon, so any reachable trap on untrusted input is a remote denial of service.

### Long messages

OFFER, ANSWER, VESSEL and HANDOVER do not fit into one packet. Such a message, without its padding, is cut into pieces of 1144 bytes and a last one, and each goes in a LONG with
the `size` of the whole message and its place. A packet with a full piece has 1200 bytes, or 1248 through a heart.

- `number` is the first 4 bytes of the BLAKE2s-256 of the message. So the pieces of one that is sent again fill the gaps of the first. Nobody asks for a missing piece: whoever sent
  the message repeats it as if it had been one packet that got lost.
- A message has at most 9216 bytes. One that would have fitted into a packet is not taken this way, and no other kinds than these four.
- A node puts together two messages of one peer at once, and 512 of all. The oldest one makes room, and each has 10 seconds. The code is in `core/session/long.blood`.

### The second key exchange

X25519 can be broken once there is a large quantum computer. Whoever records traffic today can wait for one, and whoever has one can pose as anybody. So each pair
makes a second exchange, with ML-KEM-768 (FIPS 203), **inside** a session that is there already. Its result is the preshared key of the
next handshake. That is the place WireGuard has for this, so the packets outside stay WireGuard's. Whoever wants to read such a session has to
break both. `core/session/exchange.blood` has all of it.

A session is **bare** if its handshake had no preshared key, and **sealed** if it had one. There are three ML-KEM exchanges in each: one with a key pair that is new each time, which
protects what is recorded, and one with the lasting key of each side, which only its holder can open. So **a sealed session is one with the holder of the lasting key**, on both sides.
Whoever has only the X25519 and Ed25519 keys of a node gets no further than a bare one.

**The messages.** The value of the HELLO field EXCHANGE is a list of numbers, one byte each: the algorithms its sender can do. There is one, 1 for
ML-KEM-768. A number that a reader does not know is skipped. With several, both use the highest that both have. Without one that both have, the two do not fit, as with a version that is too old.

    KEY    (0x0F) = the lasting public key[1184], or nothing
    OFFER  (0x0D) = algorithm u8 | number u64be | new public key[1184] | ciphertext for the lasting key of who answers[1088]
    ANSWER (0x0E) = algorithm u8 | number u64be | ciphertext for the new key[1088] | ciphertext for the lasting key of who offered[1088]

Each side sends its KEY once in each bare session, along with its HELLO, and again when the other one asks with an empty KEY, which it does twice a second at most. Whoever is asked while an offer of its
own is out sends that again too. A reader takes a KEY only if its hash is the `kem` of the card that it has of the peer, and keeps it. One that comes before the card waits for it.
`number` is random and new for each key pair, and the answer repeats it. Both sides then have

    key = BLAKE2s-256("vein exchange v2" || algorithm || number || the three ML-KEM secrets, in the order new key, who answered, who offered
                      || x, ed and lasting of who offered || those of who answered || BLAKE2s-256(value of OFFER || value of ANSWER))
    id  = 1 + (the first 2 bytes of BLAKE2s-256("vein exchange id v1" || key), as u16be) mod 1023

The values are what comes behind `number`.

**What passes in a bare session.** Only what makes a session and opens a path: HELLO, PROBE, PROBE_ACK, ENDPOINTS, OUTSIDE, OFFER, ANSWER, KEY, and LONG with one of those in it. Everything
else waits for a sealed one, for at most 10 seconds and 32 messages as it waits for a session: all from 0x10 on, so frames and all that is said about networks, the lists of hearts, and WHOIS,
WHOIS_OK, RELAY, RELAYED and UNREACHABLE, which say who looks for whom. A heart counts as there only when its session is sealed. **A reader drops all of that if it comes in a bare one.**

**Who a peer is.** A config, a vessel and the hearts file name all three keys, and a session shows only `x`. So a peer has the place of a member or of a heart only if its card has the other two as
well. One with another card is another machine, whatever its `x`.

**Which key a handshake uses.** The preshared key enters only with the response, so the one who responds decides, and has to know what the other one
has. The initiation says it, in the only place it has: **the last 10 bits of the nanoseconds in its timestamp are the `id` of the key that the
sender would like, or 0 for none.** That is a time like any other to WireGuard, at most a microsecond off, and it is encrypted.

- The responder uses the key with that `id` if it has one, and otherwise none.
- Of one peer a node takes an initiation every 20 ms. The first one that names a new key may come sooner: on a LAN it does.
- The initiator tries all keys it has on the response, and then none. The X25519 part is computed once for all of them.
- Of two keys that one pair has at the same time, no two have the same `id`: whoever answers draws again.

The other way would be to guess: to respond with the key, and without it when nothing comes of that. It needs a second handshake after each
restart and after each lost packet, and cannot tell the two apart.

**Who has which key.** Each side has at most two for a peer: the one that a session has been made with (*proven*), and a newer one that none has (*new*).

| what happens | what it does |
|---|---|
| We need a key | Draw a seed and a number, send OFFER. Again with the same ones after half a second, three times, then every 2 s and later every 5 s, for as long as we need it |
| OFFER comes | Draw 32 random bytes, answer, keep the key as *new*. The same number again gets the same answer again. One that we had before that gets nothing |
| OFFER comes while ours is out | The side with the lower X25519 key drops its own and answers. The other one ignores it, and its own goes on. After 3 seconds without an answer it gives way as well |
| ANSWER comes to the number we have out | Keep the key as *new*, wipe the seed, start a handshake at once that names it |
| ANSWER comes to anything else | Nothing |
| A handshake was made with the *new* key, and its session is in use | It is *proven* now, and the one before is wiped. So is what we would need to answer again |
| A bare session comes into use whose handshake began after a key was made | The other side does not have that key, so it has restarted or its time is up. Wipe it |
| A key is too old | Wipe it |

The initiator of a bare session offers as soon as it has the KEY of the other side. If there is no offer within
3 seconds the other side makes one. So a bare session between two that can always leads to a sealed one, whatever was lost.

| lost, late or twice | then |
|---|---|
| OFFER lost, or ANSWER lost | The same OFFER again after half a second. The same ANSWER to it, since the 32 bytes are kept until the key is proven |
| Both offer at once, in one session or in two | The rule of the lower key leaves one of the two exchanges. If one side never saw the offer of the other, there was only one |
| An answer comes after we dropped our offer | It has the wrong number. Nothing happens |
| The handshake with the new key is lost | It is repeated like any other, and names the same key |
| Its response is lost | The initiator repeats, the responder has the key still. It counts as proven only when a packet comes in the new session |
| One side has restarted | It names 0, or gets a response without the key. Both show the other side at once that the key is gone, and the bare session starts an exchange |
| An initiation from before is played back | One of the last two gets no answer. One from before those gets a response that goes nowhere, and no key is touched, since only a session in use counts |

**How long a key is used.** With each key pair new, whoever steals a node's memory gets nothing for sessions whose keys are gone.

- A key that frames went under is used for **3 minutes** at most, as long as a session is. A pair that talks makes a new one for each session: when it is time to renew
  after 120 s, the initiator offers first, and the handshake follows when the answer is there. If none has come after 10 s it goes ahead with the key it has.
  If no exchange works, the key opens its last session within the 3 minutes, and that one lasts for 3 more. Then the frames stop. That is loud, but going on
  quietly is what this has to prevent.
- A key that carried no frames is used for **an hour** at most, and a new one is made after 50 minutes. That is so with a heart, and with a controller that is
  not a member we talk to. A new one every 2 minutes would send 4.7 KB each time, and make an idle machine cost its heart more than twice of what it does now.
- The key of a pair that has stopped talking is wiped when its time is up, and its next frame needs a new exchange.

**What it costs in time.** Three round trips more, before the first frame of a pair that has not met since either of them started: the greeting with both KEYs, the exchange and the second handshake. Two when
they still have the KEY of each other. While a pair talks, it costs nothing: the next key is made while the session before goes on.

**Sizes.** Of the UDP datagrams, and with the headers of IPv6 and UDP:

| | directly | with headers | through a heart | with headers |
|---|---|---|---|---|
| KEY | 1232 | 1280 | 1280 | 1328 |
| OFFER, in two | 1200 and 1184 | 1248 | 1248 and 1232 | 1296 |
| ANSWER, in two | 1200 and 1088 | 1248 | 1248 and 1136 | 1296 |

1280 is what every IPv6 link has to carry. A KEY through a heart is 48 bytes over that, still less than a full frame through a heart (up to 1500). On a path
that cannot carry it the system cuts the datagram, as it does with those frames.

**What others can make a node do.** An exchange needs a session, so a stranger has paid for a handshake first, which costs us more than an answer.

- Of one peer, 4 offers are answered at once, and then one a second. An answer costs three ML-KEM operations, about 60 microseconds together.
- A public key is checked before anything is computed with it. A bad one gets no answer.
- Only an answer to the offer that is out is opened, and only one. A wrong one makes a key that the other side does not have, and then all of it
  starts again. We draw 4 key pairs for one peer at once, and then one a second.
- All of it has a fixed size and a place in the peer's entry. Nothing is allocated.
- A response is tried with two keys and without, but the slow part is done once.

## 3. Paths

A path to a peer is direct (a UDP endpoint) or relayed (through a heart). Hearts come from vessels (below), or are
set by hand by public key and endpoint. A node keeps a session with each heart and sends it a PROBE every 20 s,
which keeps the NAT mapping open, or every 5 s while the heart relays for it. The PROBE_ACK tells the node its
public endpoint there. A heart that leaves probes unanswered for 4 s is passed over for any other that answers. A heart
says UNREACHABLE for a client it has not heard from for 45 s.

A heart may have several endpoints. A handshake goes to the one in use, then to each of the others, a second apart, and
the node stays with the first that answers. A retry that carries a cookie goes back to the endpoint that asked for it.
Endpoints inside one of our own networks are passed over, for hearts and for members: a tunnel that runs through itself is a loop.
For IPv4 that means the ranges that lead into a network on this machine. A range that the machine may not use, because its LAN has
the same one, is not among them, so two members on that LAN find each other there. The daemon names the ranges
(`Node.set_inside`): one counts from the moment the interface is asked to have it until the interface no longer has it. Until the
daemon has said anything, the range of every network counts. When a range comes into use, each path and candidate inside it goes at
once, and no packet goes there, not even an answer. The candidates are kept aside, and are tried when the range goes out of use.

A peer may have only IPv4 or only IPv6. So a node that has endpoints of both kinds for a heart keeps one of each kind of its own:

- It sends a PROBE to one of the other kind than the endpoint in use, every 20 s, and right after it one to the endpoint in
  use. A heart with one kind gets nothing more than before.
- The answer counts only for its own kind: not for whether the heart answers at the endpoint in use, nor for its round trip.
- After 5 such probes without an answer, a second apart, the node stops offering its address of that kind, and goes on asking
  every 20 s. Another try goes to the next endpoint of that kind, if there is one.
- When an address changes or is first learned, peers hear of it at once, also those with a direct path over the other kind: it can be their
  second path.
- For a heart, a client stays where it was if a PROBE comes from an endpoint of the other kind. It moves with anything else, or
  after 45 s of silence from the old one. A heart that does not know this rule follows the PROBE, which is why the one to the
  endpoint in use comes last.
- A heart that is set by a DNS name with both is known at one of each.

Nothing of this is on the wire: PROBE and ENDPOINTS are what they were.

The daemon names the machine's own addresses (`Node.set_local`), at most 8 of each kind. For IPv6 those are the ones in 2000::/3 and
fc00::/7 that will last. An address starting with fe80 means something only together with an interface, and one that a system
makes for privacy ends while a connection uses it. Each system says in its own way which those are, and an address that it says
nothing about is left out:

| system | from | left out |
|---|---|---|
| Linux | `/proc/net/if_inet6` | flags TEMPORARY, OPTIMISTIC, DADFAILED, DEPRECATED, TENTATIVE |
| macOS | `SIOCGIFAFLAG_IN6` for each address | flags ANYCAST, TENTATIVE, DUPLICATED, DETACHED, DEPRECATED, TEMPORARY, OPTIMISTIC, CLAT46 |
| Windows | `GetUnicastIpAddressTable` | a random suffix, any state but Preferred, no preferred lifetime left, SkipAsSource |

The daemon looks at the IPv6 addresses every second and at everything else every 30 s. When one has changed, peers hear of it at
once, over the direct path too, so a peer on the LAN finds the new one without a heart.

Hearts are asked in one order. **A node's own come first**: those set by hand and those of its arteries, also one that is in the aorta as well.
Those that are in the aorta alone come after them, whatever is nearer, and help out while none of its own answers. Among its own, and among the others, the one
with the lowest round trip comes first. A session is opened through the first, and both sides then relay through that one while it answers. A
renewal, every 120 s, goes back to a heart of its own, or to one that is more than a fifth nearer. When a heart of its own begins to answer, a node that talks
to a peer through one of the aorta does not wait for that: it opens a new session 2 to 5 s later, once for each time that the heart comes. That goes through its
own heart, also when a handshake there was refused a moment ago.

A heart knows only who has a session with it. If the peer is not there, the heart says so, and the handshake goes to the next one after 100 ms:

- **Both have the artery:** they meet at its heart.
- **Only one has it:** they meet at a heart that both have, such as the aorta's. The one with the artery asks its own heart first, at the
  start and at each renewal, which costs a round trip there. No way leads through the artery until the other one has it too, because its heart has
  no session with that one. Then the pair moves there within seconds.
- **They have none in common:** they cannot reach each other, unless a direct endpoint of an earlier session still works.

While a pair moves to another heart, packets of the session before are still on their way through the old one. They say nothing about where the peer is
now: only those of the session in use do.

With `ownHeartsOnly` in its settings a node does not load the aorta. So it has no key and no address of those hearts, nothing goes there over UDP or TCP, from
the first packet on, and it takes no version of the aorta from anybody. It then reaches only who shares one of its own hearts.

To reach peer B, node A sends the handshake as `RELAY{B, packet}` to a heart, which forwards
`RELAYED{A, packet}`. The packet inside is a normal encrypted session packet between A and B, so a heart sees only
ciphertext. When the session is up, each side sends ENDPOINTS through it (its public endpoints as reported by
hearts, and its local addresses, with IPv6 and IPv4 in turn, so that neither takes all 16 places, and none that lies inside one of
its own networks, on whatever interface it is). A side that receives ENDPOINTS first sends each candidate one PROBE with a hop
limit of 4, which opens its own NAT and dies on the way, and 600 ms later starts to PROBE every candidate for real.
The order matters: a Linux gateway without a firewall gives a port to whoever uses it first, so a probe that
arrives before the peer has sent anything would move the peer to another port. A PROBE_ACK from an endpoint
proves that path works both ways, and traffic moves to it. While frames flow, and for 60 s after, each side probes
the direct path every 5 s, and sooner when nothing comes back: see [When a path dies](#when-a-path-dies). A pair that fails to find a
direct path tries again after 6, 12, 30, 60 and 120 s, then every 300 s, and at once when an endpoint changes.
With no heart left, or none that has answered within a second of being asked, the last direct endpoint that worked is used. So two machines on a
LAN without internet go on as soon as the LAN works again, though a heart counts as there for 45 s. The endpoint that worked last may be over a
network card or a router that is gone. So while no heart answers and there is no direct path, a pair that talks sends a PROBE to every endpoint that the
peer has named, over every lane, once a second. Without a session its handshakes go to all of them too. Both have the limit for
endpoints that a peer only named.

### Without any heart

A node remembers where it last reached each member of its networks directly, and tries that when no heart answers (`core/paths/alone.blood`). The daemon saves these places in
`places.json`, so it works after a restart too.

- When no heart has answered for 3 s, the node **calls** the 64 members that it reached last, one every 250 ms, and all of them again every 20 s. A call is a handshake, or an empty
  packet if there is a session in which something has come within 60 s. A pair that talks is left out. It does this whether anybody wants to talk or not, since two behind routers find each other
  only if both send at about the same time, and a router closes such an opening after half a minute.
- The place that a new session came from is asked with a PROBE. So one side may have a new address, or a new port, as long as the other is where it was.
- This finds nobody who has moved while the other one moved too, nobody behind two routers that both pick a new port, and no two that are both behind a Linux gateway without a firewall,
  where the first call takes the port that the other one needs.
- Only a PROBE_ACK makes a place one to remember. At most 256 are saved, the latest first, at most once a minute. Who is not a member any more goes from the file within seconds.
  The controller of a network that is off because this Vein is too old stays in it, if it was a member: only it can say when that is over.
  A heart that finds its clients by itself saves nothing.
- With a new session, a node that no heart answers also tells the member which version of the **aorta** it has, in VESSELS. A member that has a newer one sends it. So a node that was off while the only heart
  was replaced gets the new list. Nothing is said about arteries, which are nobody else's business.
  The question or the answer can get lost, and a member that has nothing newer says nothing. So it asks again after 1, 2, 4 and 8 s, and after a new version at once.
  From then on it asks once with each new session, until a heart has answered.

### When a path dies

While frames flow, a node keeps a **second path** to a peer: another endpoint that has answered a PROBE and has another IP address than
the one in use, such as IPv6 beside IPv4. It looks for one when it finds the first, and asks it every 15 s. The peer sees nothing
but PROBEs, so this works with every version, and each side decides for itself (`core/paths/paths.blood`).

1. **Doubt.** Frames went out on the path in use and nothing has come from there for 250 ms and a round trip. Or a PROBE there had no answer
   for as long. From then on the node asks this path and the second one every 200 ms, and every heart once.
2. **Going around it.** After another 250 ms and a round trip, so after two PROBEs without an answer, the node takes the second path, if that has
   answered since the doubt began. If there is none, frames go through the heart, if that has answered since.
3. **Dead.** After 2 s and two round trips the path in use is given up, and the pair looks for a new one.

So a ping is without an answer for about 0.6 s and two round trips, and not for 4 to 9 s as before. Taking the other way for nothing costs little,
since it has just answered. That is why two lost PROBEs are enough for it, and not for giving up a path.

- Only a PROBE_ACK keeps a path alive. A frame that comes from there puts the question off, but the PROBE every 5 s stays. If only
  one direction dies, one side hears nothing and goes around it. The other then gets frames from another place than before. It follows at
  once if that is its second path or a heart, and otherwise asks. Whoever has moved within the last 2 s only asks, or two
  that move at the same moment would swap places for ever. That ends as soon as a frame of the peer comes along the new path, 250 ms and a round trip
  after the move or later: then both are there, and when the peer leaves it does not cross us. It does not end when the peer would lead us to a network card that
  the system does not use: after a start one slow answer is enough for a peer to try that one.
- Two equal paths may be first for one side and second for the other. When the frames of a peer keep coming along our second path, we use that too: the
  side with the lower X25519 key after 2 s, the other after 6 s. The path that was left for this is not taken again for being faster.
- A peer that only listens has nothing to say, so a node that sends to one would ask all the time. After two answers with no frame between it waits
  1 s, and then asks the path in use alone first.
- The path that was left becomes the second one, and is asked every 15 s. There is no way back only because it answers again: both work, so nothing is
  gained. A node moves to its second path only if that was a quarter faster four times in a row, which takes 45 s, or once while it looks
  for paths because an address has changed. The second does not hold for one that has died before.
  So two equal paths do not take turns, nor does one that comes and goes.
- A pair that has sent no frame for 60 s asks nothing of this. An idle machine sends what it always did.

### More than one way out

A machine with a cable and Wi-Fi, or a router with fibre and LTE, has two ways to the internet, and the system sends everything along one of
them. The other is no second path unless a node uses it on purpose. So the daemon opens one more UDP socket for each **network card** that has a
default route of its own and is not the one the system uses, at most 4, and binds it to that network card. To the engine such a socket is a **lane**, a number from 1. Lane 0 is the main
socket, which goes where the system sends it.

An [[Endpoint]] in the engine has a lane beside address and port. It is never on the wire. So "this peer at this address, over this
network card" is a path like any other, and all of [When a path dies](#when-a-path-dies) holds for it. What is special:

- **Two on one network card are one.** Paths over different network cards are preferred as first and second, and only then different addresses of the peer. The daemon
  says which network card lane 0 uses now.
- **The system's choice counts.** A path over another network card is never taken because it is faster: that network card may cost money or battery. It is
  taken when the path over the system's network card dies, or when there is none. Four answers in a row there, 45 s, and traffic goes back. Both work then, so
  that costs no frame. A network card that comes and goes sooner than that is left alone.
- **Hearts.** When something went through a heart and nothing came from it for 250 ms and two round trips, it gets a PROBE. If it passes on nothing
  anyway, that is at most one a second. This holds for every node. While a pair talks, the node asks each heart over each lane every 15 s. That tells it its address there, which goes
  into ENDPOINTS, so peers can open their routers for it. When the heart says nothing on the lane in use, although it was asked, the node asks on
  all lanes every 200 ms, and goes on where the heart answers. The peers hear of that at once.
- **A heart follows its client.** It answers where the last packet came from, also after a PROBE. So after each PROBE to a heart on another lane, and
  once more after its answer, the node sends one on the lane in use. Between the two the heart may use the other lane, which has just worked.
- **For emergencies only** (`interfacePrefixEmergency` in `vein.conf`). Nothing at all goes over such a network card while anybody answers on
  another. When a heart or a peer owes an answer for 2 s, and nobody has answered on the others for as long, the lane is used. The others are then asked every 5 s,
  and when a heart has answered there four times in a row, the lane rests again. If the system itself uses that network card, the node does too.
- **A VPN that takes all traffic** may not be gone around, or hearts and members would see an address that it hides. It may use a default route, two routes
  for a half each, or rules with a table of its own, so the node does not guess from routes. It asks the system over which interface it would reach
  `192.0.2.1`, `2000::1` and up to two hearts of each kind on the internet (`node/net/exits.blood`). Every answer has to be the network card of the cheapest default route of that kind, and that no
  tunnel. Otherwise, or when the system does not say, the node closes all lanes: a VPN for IPv4 alone also counts for IPv6, and the other way round. It asks once a
  second, and again right before anything leaves on a lane. If the answer has changed, nothing leaves. What remains is the moment between that answer and
  the call that sends, some microseconds.
- **A network of ours with the default route** (`allowDefault`) is no VPN, since our own packets go around it. So an answer that leads into one says
  nothing, and the hearts decide: they always have a route of their own beside it. If there is no heart on the internet to ask about, lanes stay closed.
- **A network card that goes.** When the system takes the route away, because somebody pulled the cable, the lane goes at once, and its paths with it. When the system
  chooses another network card, every path of lane 0 is in doubt.
- **Between two network cards.** When the network card in use goes, macOS has no default route for up to a second, only those that count for one network card each, and sends nothing
  anywhere. That looks like a VPN that lets nothing out. So for 3 s at most the lanes stay, but nothing leaves on them. After that it counts as a VPN.
- An idle node sends nothing on other lanes, unless it needs one to be reached. A heart uses none.

| system | how a socket is bound to a network card |
|---|---|
| Linux | `SO_BINDTODEVICE`. What comes in on another network card does not reach it |
| macOS | `IPV6_BOUND_IF`, which on an IPv6 socket holds for IPv4 too |
| Windows | `IP_UNICAST_IF` and `IPV6_UNICAST_IF`, which choose the network card for what goes out |

Each such socket has a port of its own that the system picks. With our port on both, the systems would let other programs in on it, or take turns.
The daemon looks at the routes every second. Interfaces of ours, tunnels and those in `interfacePrefixBlacklist` get no lane. TCP to a heart
goes where the system sends it.

### Why a path is relayed

`vein path` says why a pair has no direct path (`core/paths/outside.blood`), and says so when nobody can know. Two routers that give every
connection another port cannot be punched. Whether one does that shows only when hearts at two places see the same node:

- **Changes:** two hearts see it at the same IPv4 address and at different ports, and both did so at the same time. That is why a node keeps
  since when and until when each heart saw it where it does. A router that has forgotten a node gives it another port too, but not at the same time.
- **Stays:** two hearts at different addresses see the same endpoint. Or the node has a public address, an opening in its router, or
  one that its administrator advertises.
- **No UDP:** hearts answer it over TCP only.
- **Not known** in all other cases, so always with one heart and a private address.

A node cannot see this of its peer, so each says it of itself: OUTSIDE goes out before ENDPOINTS, and to every peer in use when it
changes. It is only for people. Nothing else depends on it, a peer that lies gets a wrong sentence, and a node that does not know the
message skips it, as it does with every type it does not know. With more than one heart a node asks each once more a second after it first
hears of an address, so that there is something to compare.

A heart need not pass on everything. Ours counts what it relays for strangers, who are all nodes that are on none of its networks: for
each key 10 Mbit/s, for each IPv4 address or IPv6 /56 four times as much, and for all together 100 Mbit/s, unless its administrator says
otherwise. Every allowance holds one second. Packets of up to 400 bytes may use all of it and longer ones three quarters, so the first
packets of a pair still pass when others have filled the heart. What is over is dropped, as on a full link. Answers to WHOIS, vessels
and UNREACHABLE count for the last of the three, and each client gets 30 of them a second.

KEY, OFFER and ANSWER are long, and nothing between two nodes goes on without them. A heart cannot read them, but knows their packets by their length:
1232, 1200, 1184 and 1088 bytes. Of packets with one of these, each key may have 16 at once and then 4 a second use all of an allowance too. They count
like any other, so strangers get no more of a heart than before.

This keeps one stranger, or one address with a thousand keys, from using up a heart. It does not stop somebody with many addresses: with
the limits above three can fill the last allowance with short packets, and then strangers have to share what is left. Whoever has many
could as well fill the line of the heart. With more than 4096 addresses in a second only the limit for all counts for the rest.

A node answers handshakes only from public keys it knows: configured hearts, and members of its networks. Hearts and
controllers answer anyone. A node sends ENDPOINTS only to peers that share a network with it.

Limits on what others can make a node do:

- Above 100 handshakes a second it asks for a cookie, and then answers 20 a second from each address (each /64 for
  IPv6).
- It keeps 4096 peers, or up to 65,536 if its administrator says so (`Node.set_room`), and as many more as the networks that it controls or is on have members. When the table is full, a stranger makes room by pushing out one that never finished its
  handshake, or the quietest one from the address that holds the most places. If there are more than there should be, since a large network is gone, two go for each that comes. Hearts, members and controllers stay. A look at the whole table picks 64 at once, so
  that a full heart does not look at everybody for each stranger. Whoever speaks after that look stays.
- Nothing counts from an address that an administrator has blocked (`core/hearts/blocked.blood`): at most 1024 ranges, sorted, so that a packet costs a few comparisons.
- Strangers in an open network: one revision every 3 s, and a part of the places for each origin. See [Strangers](#strangers-in-an-open-network).
- Probes to endpoints a peer only named: 160 at once, then 5 a second for each peer.
- NET_HELLO from somebody who is no member of that network: 20 at once, then two a second for each peer. A controller goes through its list for each of these, and through it several times if the network is open. A member it finds at once.
- WHOIS_OK and VESSEL, which are longer than their question: 300 at once, then 30 a second for each peer.
- NET_PART, which is longer than its question too: twice as many at once as the list or the part of that member has pieces, 300 at least, then 30 a second for each peer. A quarter counts as a quarter. A server that sees 10,000 others needs 1757 for all of its part.
- Signatures of vessels, handovers and heads from one peer: 32 checked at once, then one a second. Heads from the controller have an allowance of their own.
- New heads of one network from its controller: a member checks the signatures of 80 at once, then one a second.
- Pieces for other members: 600 at once for each network, then 100 a second. See [Members pass it on](#members-pass-it-on).
- WAKE from one member: 5 at once, then one every 10 s, and from all together 20 at once, then one a second. The same `txid` again is only
  answered again.
- Changes of one network: a member fetches 40 at once, then one every 5 seconds, and always ends up with the newest. Each
  has the system set up an interface again, and everything else waits for that.
- 16 vessels: the aorta and 15 arteries.
- UNREACHABLE counts only for a path that runs through the heart that sent it, or for a handshake that went there last, once for each. If that one went straight to the peer's old
  place as well, its answer still counts until the next handshake: the heart may be nearer than the peer.
- A config may pair a session key with a false signing key. The peer's own card overrules it.
- A frame that waited for a session is dropped if the peer has left the network meanwhile.
- Multicast groups: 64 for each member of a network, and only what members say of themselves.
- Pieces of long frames: 16 for each peer, for 256 peers at once, a second each. See [Long frames](#long-frames).

### Hearts over TCP

Where UDP is blocked, a node talks to its hearts over TCP (`core/paths/streams.blood` decides when, `node/net/tcp.blood` has the
sockets). A heart listens on TCP on the port it has for UDP, and on more if its administrator says so. A node tries both that port
and 443 for each endpoint of a heart, because a vessel has no place for TCP ports. In the stream each packet is

    length u16be (1..2048) | what a UDP datagram would hold

and any other length ends the connection. Sessions, relaying and everything above do not change. A session does not
belong to a way, so it goes on when the way changes. To its peers such a node is relayed.

- **Endpoints.** The engine knows no sockets. A connection has a made-up endpoint in 100::/64, the range the internet
  discards: 8 bytes that say whose it is (the IPv4 address, or the first half of the IPv6 address), and a number as
  port. So limits per address still count. Nobody outside can name one: it is refused in ENDPOINTS, vessels, `--advertise`
  and the key and place of a heart or seed, and a UDP datagram that claims to come from one is dropped.
- **When.** After 5 s without an answer from any heart or seed over UDP. An answer is a PROBE_ACK, a handshake response or
  a cookie. Other packets prove nothing, since a firewall may let them in and ours not out.
- **Doubt.** When a heart owes an answer for 1 s, or a direct path is [in doubt](#when-a-path-dies), the node sends a PROBE to every heart, and then one a second to
  each that stays silent. So the 5 s for all hearts pass side by side, together with the time for a direct path.
- **Connecting.** The next place is tried 250 ms after the one before, while that one still has its 6 s.
- **Meanwhile** a PROBE goes to each UDP endpoint of the heart every 10 s. The heart answers it over UDP, but keeps the
  connection as the way to the client until something other than a PROBE comes over UDP.
- **Back.** The first answer over UDP moves everything there, and peers hear of our endpoints anew. The connection stays
  for 10 s more. If UDP is silent for 4 s in that time, it is used again.
- A connection on which a heart says nothing for 8 s, although it was asked, is closed. The next place is tried a second
  later, and after all of them there is a rest of 5 s, 10 s and so on up to a minute.

How long a call over a direct path is silent when UDP gets blocked under it:

| part | takes | why not less |
|---|---|---|
| until the node doubts the direct path, and asks the hearts | 0.25 s and a round trip | an answer needs that long |
| until the hearts count as silent | 5 s | five or six tries of each. After a shorter time, a moment without Wi-Fi would count as a network without UDP |
| until the connection is there | a round trip | 250 ms more if the port of the heart is blocked and 443 is not |
| until the first answer comes through it | a round trip | the session goes on, so there is no handshake |

Together 5.5 to 6 s. The direct path is given up inside the time for the hearts, and what is sent until the connection is there
is lost. If nothing comes back anyway, as with a stream in one direction, the doubt comes a second later. A relayed pair waits for the next
PROBE to its heart instead, also 0 to 5 s.

What a stranger can make a heart hold: 512 connections (fewer if the system gives us fewer descriptors) and 32 from one
address or IPv6 /64. When all are taken, the address with the most gives up its quietest one. A connection has 10 s to
show a session, and ends after 60 s without a packet. 128 KiB wait for one that reads slowly, then packets are dropped,
and after 20 s in which it takes nothing it is closed. Of what comes in, only the start of one packet is kept.

### Port mapping

A node behind a router that translates addresses asks it to send its UDP port to it: with PCP (RFC 6887), then NAT-PMP
(RFC 6886), then UPnP (WANIPConnection 1 and 2, WANPPPConnection 1). The router is the machine's IPv4 default gateway,
and only its answers count. The address and port it gives become one more endpoint in ENDPOINTS. Two symmetric gateways can
then be direct, if one of them maps ports.

- It asks for two hours, renews after ten minutes or half the time it got, and takes the mapping away when it stops. If
  the router is gone, it counts on the mapping until its end.
- An address outside must be one others can send to: not private, and nothing `may_probe` refuses. So a router behind
  another router gives nothing. A machine with a public address does not ask.
- With UPnP it first asks who has the outside port, because some routers would take it from a neighbour, and then tries
  up to three others. URLs in the router's description must be on the router itself.
- An opening to our address and port that somebody else made is used as it is, and stays when the node goes.
- Some routers refuse an opening that ends (error 725). For those the node asks without an end, and gives the opening a name of
  its own as the description, `Vein` and 12 random hex digits. Router (its address and its UDN), outside port, inside address, inside
  port and name are in `openings.json` before the question goes out, and are crossed out after the router says that the opening is gone.
  So a crash leaves nothing that is not written down.
- When the gateway has the address of a router in that file, the node first looks at each opening there that it does not use. It
  removes one only if the router still has it with the same inside address and port and the same name. A router that keeps no
  descriptions has to be the one that is written down, by its UDN, and the opening has to lead to the address this machine has now.
  All else is left alone. UPnP cannot look and remove in one step, so in the moment between the two the port could change hands.
- What the router no longer has, or has given to somebody else, is forgotten, but only when its UDN is the one written down: the next
  router with the address 192.168.1.1 says nothing about ours. If a router does not let go, for example because it lets a machine
  remove only what leads to that machine, the node tries again every 30 minutes, and `problems` says what to remove by hand.
- `vein take-back` does the same without a node, for 6 seconds at most. Every uninstaller calls it.
- The worst a lying router can do is to have our peers send probes to an address of its choice, as any peer can.
- After a router that does none of it, it asks again after 2, 4 and up to 30 minutes, and at once on another network.

### Interfaces to leave alone

An administrator can name interfaces by the start of their names. Their addresses are not offered to peers, nothing goes to an
endpoint in their subnets, and a datagram from there is dropped. Link-local addresses are the exception, as every
interface has the same. The main socket is not bound to an interface, so if the default route itself leads through such
an interface, packets for the rest of the world still go there.

### Vessels

A **vessel** is a signed list of hearts. The **aorta** is the one that a node starts with, mostly the common one that comes with Vein. An **artery** is one
more that somebody makes and that nodes are *grafted* to. The hearts of an artery are used beside those of the aorta, and [before them](#3-paths).

    vessel = body || signature[7984] by the key `signer` with the context "vein vessel v2" over body. See [Identity](#1-identity)
    body   = version u8 (2) | type u8 (1 aorta, 127 artery) | id addr[10] | timestamp u64be (Unix ms, not 0)
           | signer[32] | next[32] | heart_count u8 (1..4) | hearts
    heart  = x[32] | ed[32] | lasting[32] | endpoint_count u8 (1..8) | endpoint[18] * endpoint_count

No two hearts of a vessel share an X25519 or an Ed25519 key, and no heart lists an endpoint twice. A vessel has at most 9033
bytes, nearly all of them for the signature.

- A vessel we hold is replaced only by one of the same type and id, with a higher timestamp, signed by the key that ours
  names as `next`, and only when a heart of ours sent it, or for the aorta a member of a network of ours, or it came from a file. So a stolen heart key changes nothing, and neither does a
  member that lies.
- The first copy of an artery comes from a file, or from the **seed** the user named: the peer whose keys hash to that
  address, if it is itself a heart of the artery. An aorta comes only from a file, and the first one stays.
- A node whose own keys, all of them, are in a vessel it holds is a heart. When the last such vessel drops it, it
  forgets the strangers it served.
- A vessel vouches for its hearts' signing keys no more than a config does: a heart's own card overrules it.
- VESSELS names the vessels that the one who gets it is a heart of, and with timestamp 0 an artery that the sender wants from it as the seed. Nobody else could
  give a version that the node takes, and which other arteries it uses is not for them. It goes to each heart when a session
  opens after an absence, and every 10 minutes. A heart answers with a VESSEL for each it holds in a newer version. A seed
  is asked every 10 s until it has the artery, and its session is renewed every 30 s, since a seed that restarted would
  otherwise go unnoticed.

Graft only arteries whose signer you trust. The signer cannot read or change traffic, and cannot replace the other hearts.
But with a new version it can:

- make any node that is grafted to the artery a heart, which then relays for strangers;
- list an address in the range of a network, which every node grafted to the artery then keeps out of that network, or
  send traffic for that address past an exit node;
- list a member of your networks as a heart at a false address, which makes it hard to reach.

A version is never sent to anyone who did not ask, so a change takes up to 10 minutes to reach a node.

**When the key has changed more than once** (`core/hearts/versions.blood`). A node takes a version only by the key that its own names, so one that has missed two changes of the key needs the version
between them. Each node keeps, beside the version in force, the last one that each key before has signed, as far as they lead to it step by step: at most 16, the oldest goes first. It
answers VESSELS with every version it has that is newer than the one named, the oldest first, each in a VESSEL of its own and out of the allowance for long answers. For timestamp 0 it
sends the one in force alone. A node that has taken a version asks whoever sent it again at once, since there may be more and packets get lost. Nothing on the wire is new, so an older
node follows too, if the heart is new. The daemon saves them in `arteries.d/ID.older` and `aorta.older`, each with its length before it as u16be, with the one in force last: whoever puts a
new file in the place of the artery while the node is off would otherwise take that one away.

A node that was away while every heart it knew was replaced can only ask the members that it [finds without a heart](#without-any-heart), and only for the aorta. So keep one old heart
for a while.

## 4. Networks

[CERTIFICATES.md](CERTIFICATES.md) says why this is as it is, and what can come next.

The controller says what holds in pieces: a **charter** with the settings, rules, routes and DNS, a **certificate** for each member, with
its full public keys, and a **head** with the hashes of all of them. It signs the head, and that vouches for the rest. Who is in the network is who has a certificate under the head that
counts. Each node decides by itself who may send it frames, from that. Neither hearts nor other members can add anyone.

### The pieces

All three begin with the same 14 bytes. Dates are Unix seconds.

    start       = version u8 (5) | suite u8 (1) | netid[12]
    charter     = start | issued_at u64be | fields
    certificate = start | addr[10] | issued_at u64be | fields
    head        = start | revision u64be | issued_at u64be | member_count u32be | charter_hash[32] | members_hash[32]
                | signature[64] over ("vein head v5" || all before it)

Suite 1 is Ed25519, SLH-DSA-SHA2-128f and BLAKE2s-256. `charter_hash` is the hash of the whole charter. `members_hash` is the hash of the
hashes of all certificates, each whole, one after the other in the order of the addresses. Without members it is the hash of nothing. In a network that
[hides its members](#hidden-members) the two last fields of the head stand for something else. A
reader checks both signatures of the head and the hashes. A charter or a certificate alone proves nothing.

**The head has two signatures.** The one in it fits into a packet, and says that there is something to fetch. A quantum computer could forge it, so nothing counts by that alone. The other one is a
[lasting signature](#1-identity) over all 162 bytes of the head, with the context "vein head v5". It comes first in every fetch.

A piece keeps its bytes, and so its date, for as long as it says the same. Only what has changed has to be fetched.

Fields are written like those of HELLO, each kind at most once and in rising order. **A kind with the highest bit (0x8000) must be known.** A
reader skips any other kind that it does not know. What a field says when it is not set is written by leaving it out, so there is one way
to write each piece. A value of another length or form than here is refused. A new form is a new kind.

| in | kind | name | value |
|---|---|---|---|
| charter | 1 | name | UTF-8, 1 to 63 bytes |
| charter | 2 | routes | 1 to 128 routes |
| charter | 3 | DNS | domain_len u8, domain, 1 to 4 times ip[16] |
| charter | 9 | groups | 1 to 128 times: number u16be, name_len u8, name. The numbers rise and are not 0. A name has 1 to 32 bytes: `a` to `z`, digits, `-` and `_`, and begins with a letter or digit. Not `none` |
| charter | 10 | handover key | number u32be, not 0, then the public half of the [key](#1-identity) that may sign the handover with that number. See [Handovers](#handovers) |
| charter | 11 | ask links | empty: members are asked [how they reach each other](#how-members-reach-each-other) |
| charter | 0x8004 | MTU | u16be. Always there |
| charter | 0x8005 | IPv4 subnet | net u32be, prefix u8 |
| charter | 0x8006 | no broadcast | empty |
| charter | 0x8007 | rules | 1 to 256 times: len u16be, rule[len] |
| charter | 0x800C | limit | u32be, 1 to 8760: after how many hours without a later date a member stops. See [A limit for silence](#a-limit-for-silence) |
| charter | 0x800D | hides | empty: each member gets only its part of the list. See [Hidden members](#hidden-members) |
| charter | 0x800E | old numbers | 1 to 1024 times number[16], rising: certificates that count no more. Only with 0x800D |
| charter | 0x800F | oldest | u64be, not 0 and not above the revision of the head: a part of an earlier revision counts no more. Only with 0x800D |
| certificate | 1 | name | UTF-8, 1 to 63 bytes |
| certificate | 10 | whole list | empty: this member gets the whole list, whatever it sees. Only with 0x800D in the charter |
| certificate | 0x8002 | X25519 key | 32 bytes. Always there |
| certificate | 0x8003 | Ed25519 key | 32 bytes. Always there |
| certificate | 0x8004 | IPv4 address | u32be |
| certificate | 0x8005 | bridge | empty |
| certificate | 0x8006 | groups | 1 to 16 numbers of groups, u16be, rising and not 0 |
| certificate | 0x8007 | end | when it is no member any more: Unix seconds u64be, not 0. See [End dates](#end-dates) |
| certificate | 0x8008 | lasting keys | 32 bytes: `lasting`. Always there, and `addr` follows from the three |
| certificate | 0x8009 | number | 16 bytes. Always there with 0x800D in the charter, and never without |

    route = target ip[16] | prefix u8 | has_via u8 (0 or 1) | via ip[16] (zeros without one)

Section 5 has the rule. To add a field: take the next free number of that table, with the bit if a node that skips the field would be less
safe than its administrator thinks, and write it down here. One with the bit also goes into `core/network/known.blood`. No number is used both with and without the bit.

**What a node does not know and must:**

- In the charter or in a rule, whatever else is in there, it takes the network down and says that this Vein is too old for it (`VEIN_TOO_OLD` in the API). The config is
  in force and saved all the same, so a restart does not bring back the older settings. A later one without that field ends it.
- In its own certificate, the same.
- In the certificate of another member, it has nothing to do with that member. It opens no session with it and takes no frames from it. The
  address, and the IPv4 address if there is one, still belong to that member, and are guarded like those of any other.

### What a member knows

A field that must be known costs a member the network if its Vein is older than the field. So a member says in each NET_HELLO that has
fields which of them it knows, and the operator hears who would be left behind before anything is signed (`core/network/known.blood`):

    knows = kinds of the charter | kinds of a certificate | kinds of a rule | actions of a rule
    kinds = count u8 | kind u16be [count], rising

- In the first two lists are the kinds with the highest bit. In the others are all, as a rule has no kind that may be skipped.
- Whoever has not said it yet counts as knowing only the first ones: 0x8004 to 0x8007 of the charter, 0x8002 to 0x8005 and 0x8008 of a certificate, 1 to 7
  of a rule, and the actions 0 and 1. A field that cannot be read, or an empty one, says the same. After the four lists there may be more one
  day, and a reader skips that.
- A NET_HELLO without any fields changes nothing. If one has fields and not this one, what was said before does not count any more.
- The controller keeps the lowest 32 kinds of each list, and only for who is on its list. Like a name it causes no write and no revision, and is saved with the next change.
- It is part of the protocol and not of what a machine says about itself, so it is there also when `machineName` is empty.

**Before a change is signed for members**, `Hosted.left_behind` compares the signed config with the one before. It finds each member that
would lose the network, because something is new in the charter, a rule or its own certificate, and each that would lose other members, because
of something new in theirs. The API refuses such a change with their names, unless it is told to leave them behind. That looks at the bytes that were signed, so a new kind needs nothing but its
number in `core/network/known.blood` and its word in `node/networks/known.blood`. Nobody is kept out for being too old: whoever comes later shows as too old in the list.

A member that lies about this harms itself, or has the operator asked once more. One that has not been heard of since the
controller was updated counts as older than it may be.

### Fetching

The pieces travel together, and a signed config is saved as `head || pieces`:

    pieces = lasting signature[17152] | charter_len u32be | charter | count u16be | entry[count]
    entry  = len u16be | certificate[len], or 0 u16be | addr[10] for a member that is gone

Entries are in the order of the addresses, each address once. `charter_len` is 0 when the charter stays. A reader takes a charter of up to
65,535 bytes, a certificate of up to 1024, and up to 32,768 entries. In a network that hides its members a [proof](#hidden-members) follows, and
nothing may follow anywhere else. The charter is checked against the head and read before anything
that stands behind it. If it needs a newer Vein, the network goes down, also if the rest has a form that the reader does not know, or breaks a limit such as the number of members.

A member says which revision it has in force (NET_HELLO), and the controller answers with the head. The controller also sends the head
when there is a new one, and repeats that for a minute to each member that has not said that it has it. One that asks for the pieces gets 6 s for that first, and hears of
it again if it has them and its word got lost. A member polls every 60 s, every 2 s while it waits for
an answer, and at once when a heart comes back or a stranger tries to open a session, who may be a member it has not heard of.

If the head is worth fetching, the member asks for the pieces that lead `from` its revision `to` that of the head (NET_FETCH), chunk by
chunk: first chunk 0, which says how long they are together, then the others. `from` 0 asks for everything. The answer names the revision that
it builds on. That is 0, so that everything comes, if the controller does not remember a revision that old. It remembers the last 1024
changes since it started. If there is no such chunk of everything, the answer is chunk 0 of it, or the first quarter. The pieces hold what is true now for whatever has changed since, so they can hold one that changed back.

**Quarters.** A heart that others have filled drops long packets first, and a chunk is one, but a quarter of it passes as a short one. So when a chunk has not come
within 0.2 s and the way there leads through a heart, the member asks for its quarters as well: only for the first until it knows how long all of it is, and only for one chunk
every 0.4 s. While quarters come and no whole chunk has for a second, it asks for all the rest in quarters, and for one chunk every 0.4 s whole, to see whether that
works again. Until quarters come it does not ask for both at once, or the short packet would go ahead and take the room that the chunk needs in a full heart.

The member puts the pieces into a copy of what it has, or takes them by themselves if they are everything. It checks the hashes and every
limit below. Then all of it comes into force at once. If it does not fit, the member asks for everything. If that does not fit either, it goes on with what it had.

The controller keeps up to 16 sets of pieces it was serving, so a fetch can finish while the network changes. Those that lead to a revision
that was replaced go last, since it could not make them again. Whoever asks for pieces and is not a member hears NET_STATUS. If it cannot serve
revision `to` any more, it answers with the present head.

### Which head counts

A node keeps two apart: the head in force, whose pieces it has, and the one it is fetching. For a new one the first of these decides:

1. It has the same revision as one of the two, and another count or hash. It is refused, and the node says so once: the controller has signed
   two different things. Only if it was being fetched, and neither that head nor a piece has come for 10 seconds, the other one is fetched.
2. It has the same revision as one of the two, and says the same. There is nothing new. A fetch that has stopped goes on where it was. It
   starts afresh if the controller has been there for 10 seconds and no piece fitted.
3. Its revision is lower than that of either. It changes nothing.
4. A fetch is under way, and pieces have come within the last 2 seconds. That one is finished first, and then the node asks for news at once.
   Else a network that keeps changing would never be fetched.
5. It is fetched, in place of a fetch that has stopped.

After "denied" or "no such network" the node forgets all pieces and what was on its way, takes the network down, and asks again. It keeps
only the head it had, to compare, and saves it alone in place of the config. Until it has asked, no head counts. A node that waits for approval and has nothing
yet takes one at any time. The head it kept may come back, and is then fetched whole.

A controller that has not been updated yet has no heads, and a member goes on with what it has saved from that time. When such a controller
is updated, it signs the same settings anew. The other way round, a member that has not been updated does not understand heads. It hears when
it is put out itself, since NET_STATUS is what it was. But it goes on with the settings and the members it has, and may take frames from
somebody who was put out, until it is updated.

### Members pass it on

[CERTIFICATES.md](CERTIFICATES.md#members-pass-it-on) has the reasons and what it costs. The code is in `core/network/passing.blood`. A **member** is here whoever has a certificate in the config
in force of the one who gets the message. From anybody else NET_ASK, NET_NEWS and NET_FETCH do nothing, and the last is answered as before. The messages never go to the controller, but
for one case where members are [hidden](#hidden-members). There, what members give each other is less, too.

**NET_NEWS.** Its number of handovers is compared first. If that is higher than ours, we answer HANDOVER with our number and nothing in it, and get those that we miss. If it is lower, we send the
sender those that it misses. Only with the same number does the head count:

1. It is the one in force, byte by byte: the sender has it, and needs not be told.
2. Its revision is lower than that in force: we answer with ours.
3. The signature is checked, unless the sender rests or has offered these bytes already. A bad one changes nothing.
4. It has the same revision as the head in force, as the one that is being fetched or as another offer, and says something else: it is reported once (`Event.TwoHeads`).
5. It is newer than what is in force: it becomes the offer of this sender. The first offer of a revision also has us ask the controller at once.

**NET_ASK.** We remember who asked, the last 16. If it has fewer handovers, it gets those that it misses. If it has a lower revision, it gets NET_NEWS. If it has more of either, we answer with a
NET_ASK of our own. A member whose config in force is from an earlier controller has no news.

**Fetching.** An offer is taken when nothing is being fetched, its sender does not rest and has a session with us, and the controller has not answered for 3 s or the offer is 2 s old. 40 are taken at
once, then one every 5 s, which is counted apart from what comes from the controller. NET_FETCH and NET_PART are those of [Fetching](#fetching). NET_PART counts only from whom we fetch, and
its `size` is at most `6 + 65535 + 1026 * (members in force + members in the head)`. The sender remembers what changed since it put its first config in force, as a controller does, and up to 4 sets of
pieces. It builds only on revisions that it had itself, and sends everything otherwise. If `to` is not its revision, it answers with NET_NEWS.

A head of the controller with the same or a higher revision ends a fetch from a member, and starts one from the controller.

**The controller may ask too.** To a NET_ASK from the controller, a member with a higher revision answers NET_NEWS, and it gives it pieces. See [Two controllers with one key](#two-controllers-with-one-key).

**Out of reach.** The controller counts as silent when the oldest question without an answer is 3 s old. The key that heads are checked with is then the one of the last handover, or that which signed the
saved config.

### Hidden members

With field 0x800D in the charter, a member gets only its **part** of the list: its own certificate and those of the members that it **sees**. [CERTIFICATES.md](CERTIFICATES.md#networks-that-hide-their-members) has
the reasons. The code is in `core/network/`: `sight.blood` has who sees whom, `hidden.blood` the format, `hiding.blood` the controller and `news.blood` a member.

**Who sees whom** follows from the rules, and holds for both sides. Two members see each other if in one of the two directions the first rule that counts lets something pass, or if no rule counts:

- A rule counts if it accepts, whatever else it says. One that drops counts only if it names groups and nothing else, or nothing at all: all others stop something and not everything.
- It has to be about the two, one as the sender and the other as the receiver. A group is about whoever is in it. A range is about a member that has an address in it, that is the `via` of a route with a target
  that has an address in common with it, or that bridges. A range with an address that is nobody's own is about everybody: 0.0.0.0, 169.254.0.0/16, 224.0.0.0/4, 255.255.255.255, ::, fe80::/10 and ff00::/8.

**The head** has 0 as `member_count`, since how many there are is nobody's business either, and as `members_hash` the root of a tree of hashes:

    leaf = H(0x00 | kind u8 | addr[10] | salt[16] | own[32] | list[32])
    node = H(0x01 | left[32] | right[32])

- Each member has a leaf with its address. `own` is the hash of its certificate, and `list` the hash of the hashes of the certificates of all that it sees, in the order of the addresses. If it would see another one
  with the same rights, its own certificate is in `list` as well, and `kind` is 2. Otherwise `kind` is 3. So those that see the same have the same `list`.
- One more leaf, with `kind` 1 and zeros for `addr` and `own`, has the whole list.
- The salts are 16 bytes that nobody can guess, another one in each leaf and each revision. Without them a member could try out what is in the leaves of others.
- The leaves are sorted as bytes. Two neighbours make a node, from the first one on, and one without a neighbour goes up as it is. So it goes on, up to the root.

**The proof** stands behind the entries, and says whose list this is:

    proof = kind u8 (1 to 3) | addr[10] | salt[16] | depth u8 | sides u32be | hash[32] for each step, or
            0 u8 alone, with no entries: only the charter counts

It is what the leaf needs beside the certificates, and the hashes that lead from there to the root, at most 32. Bit k of `sides` is 1 if the hash of step k is the left one. Bits above that are 0. A reader takes the certificates only if all
of it leads to the root. So nobody can leave one out, add one, or pass off the part of somebody else.

**What the controller sends.** Like anybody else a member says in NET_FETCH which revision its part is of, and gets what is new in it since, with the proof for all of it: the charter if that has changed, each certificate that is new or has
changed and that it sees now, and an entry without a certificate for each member that it saw and sees no more. The controller knows for each change what the rules could be about for that member before. So nobody hears that somebody has gone whom they
never saw. All of the part comes, with 0 as the revision that it builds on, if the controller does not remember a revision that old, or if the member sees others since then for another reason than that those have changed: because of
other rules, routes or groups of its own. Of the last three revisions before the present one everybody can still get their part for 30 seconds, and whoever has begun can finish, though the network goes on changing.

The controller remembers for each member the last revision that changed its part, or the charter in anything but
the old numbers and the date. If NET_HELLO has that revision or a later one, the answer is NET_STATUS 0, and the member goes on with what it has. It gets the head all the same, and with that its part anew, if an old number
has come up since and somebody who sees it may not know a revision up to that of the number. This is due once an hour, for all numbers that the controller had before, by its steady clock: whenever that clock plus the first 8 bytes of the
member's address is a multiple of 3,600 s, in nanoseconds. What members may not know the controller looks up every 10 seconds at most.

**Numbers.** A certificate keeps its number for as long as it gives the same rights: keys, IPv4 address, bridge, end and groups. When its member is out or gets other rights, the number is an **old** one and goes into the
charter. It stays there until the member whose it was, and all others, have said that they have a later revision. A machine that the controller was told to forget says nothing any more, so its number leaves the charter as
soon as the members know. The controller keeps the last 4096 of those numbers for itself. If the machine is let in again, its number is back in the charter with the revision that lets it in, since its old part may name others who are out.
When there are more than 1024 in the charter the older half goes, and `oldest` becomes the last of the revisions that they stood for. `oldest` is set to the present revision as well when a network begins to hide its members, and when a controller goes on with its own settings beside
[another one](#two-controllers-with-one-key). Nobody can know then which certificates members have.

**What members give each other.** NET_ASK and NET_NEWS have the last revision that the sender has heard of. To NET_FETCH a member answers with the charter alone, whoever asks. Only the controller gets all that a member
has, and it has signed that itself. So no member learns from another one who else is there. A member that gets such a charter keeps it beside its part, saves both, and works with this:

- the settings and rules of the later charter;
- of its part the members whose number is no old one, and that it sees by those rules;
- nobody but itself if its part is of a revision before `oldest`, if its own number is an old one, or if another controller signed its part, before a [handover](#handovers). The controller has to say then what holds for it;
- the settings that came with its part if the later ones do not go with what is left, such as an IPv4 address of its own in the subnet from before.

It tells the controller the revision of its part, with PART if that is not the whole list and HEARD for the later charter, and gets a new part as soon as it reaches it. New members, and those with new rights, it meets only then. A member that has no part yet, since the network
began to hide its members while the controller was out of its reach, can do nothing with a charter alone, and goes on with the list that it has.

**Asking for more.** A member that is told by the controller that nothing is new for it does not know what is new for others. So when another member asks it (NET_ASK) and it has nothing later, it sends the controller
a NET_ASK of its own with the revision of its part, every 30 s at most, and again after each of its own NET_HELLO for ten minutes. To that the controller answers a member with the present head, if that one has an older one. The
member fetches its part under it, and tells those that have asked. It does the same for itself when the network has a [limit](#a-limit-for-silence) and its date is older than a tenth of that.

**How many.** A change goes to those who see the member that it is about, so what counts is how many others each member sees, added up over all of them. With more than 1024 members the controller refuses a change if that sum would be more than 1024
for each member after it, and also more than it was before. So whatever has members see fewer others goes through, and also what leaves the sum as it is. `Hosted.publish` works that out, and a member does not check it. Strangers whom an [open network](#strangers-in-an-open-network) would let in with that change keep nobody from it: without them it goes through, and they wait.
When a stranger was refused for this, no other one is let in before the next revision.

**Whoever has the whole list** (field 10) gets all certificates, and what has changed in them as on any other network. It works with those that it sees, like all others, and has nothing to do with the rest. Only such a member
can make a network out of what it has and [take it over](#handovers), and only it can tell the controller what another one with [the same key](#two-controllers-with-one-key) has signed. It counts as ready to
take over once it has sent a NET_HELLO without PART.

**An address from the network itself** that is on nobody that a member sees may be on somebody who is hidden. The [switch](#5-the-switch) refuses it.

### Handovers

A network can get another controller and keep its ID. [CERTIFICATES.md](CERTIFICATES.md#another-controller-for-a-network) has the reasons. The code is in
`core/network/handover.blood`.

    handover = version u8 (2) | netid[12] | number u32be | by[32] | to x[32] ed[32] lasting[32] | next[32]
             | signature[7984] by the [key](#1-identity) `by` with the context "vein handover v2" over all before it

A node keeps for each network who controls it, which key may sign the handover with which number (the **heir**), and the last 64 handovers that it
has followed. At first the controller is the one that the ID names, and the heir is that of the first charter in force that names one. A later charter with another heir,
or none, changes nothing but `problems`.

1. A handover for another network, with number 0 or 2^32 - 1, or with a bad X25519 key in `to`, is refused.
2. If its number is that of the heir, `by` has to be the heir's key, and the signature good. Then `to` is the controller, and `next` the heir with the number after it.
3. A higher number means that some are missing. The node answers HANDOVER with the number it is at and nothing else, and gets those that come after it.
4. A lower number changes nothing. If the node followed another one with this number and the same `by`, and the signature is good, it says so once (`Event.TwoHandovers`).
5. A node that has never had a head of the network and knows no heir takes handover 1, whoever signed it, from the controller that the ID names, over the session with that one.

A member that gets HANDOVER without any in it, from another member that knows of fewer, answers with those after that number.

Who sends one does not matter otherwise. A member drops what it was fetching and keeps the config in force. It compares no head with one from before, tells
the new controller that it has revision 1, and so fetches everything. Heads, pieces and NET_STATUS count only from the present controller.

The `number` in HANDOVER is how many handovers the sender knows of.

- The new controller calls every member that has not sent it a NET_HELLO or NET_FETCH since, and the controller before: three handshakes within seconds, and again
  every 60 s, or after half a second for each of them if that is longer. After an hour it is every 5 minutes. With a session, it sends the last five handovers.
- A member that follows tells others: see [Members pass it on](#members-pass-it-on).
- The controller before answers HANDOVER without any in it, and stops being the controller. From then on, it answers NET_HELLO and NET_FETCH for the network with its handovers.
- It has to be on the network, since members answer nobody else's handshake. It makes the network out of the config in force, with a first revision by its own clock. Where members are
  [hidden](#hidden-members) it needs the whole list. If it knows a later charter than the one of its list, it takes the settings from there. Whoever has an old number by that is on the list and not in: it was put out or has got other rights, and
  the new controller cannot tell which. All others but itself are not in either if its list is of a revision before `oldest`, or of another controller than that charter.
  End dates are in there. Whoever has gone past theirs is out in that revision, and keeps name and address.

Signatures of handovers cost the peer that sent them, out of the same allowance as those of vessels: 32 at once, then one a second. Without that a peer could use up
the allowance for heads of the network.

### A limit for silence

[CERTIFICATES.md](CERTIFICATES.md#should-a-member-stop-when-it-hears-from-nobody) has the reasons. The code is in `core/network/limit.blood`. It is off unless the charter has the field.

- **The controller** signs the head anew when its `issued_at` is a tenth of the limit old, or more than a minute ahead of its clock, with the date of now. Revision, count and hashes stay, and so do the pieces. It announces nothing: members get it as the answer to their next NET_HELLO.
  One that is [behind another controller](#two-controllers-with-one-key) does not.
- **A member** that gets a head like that in force, with a good signature and a later `issued_at`, puts it in the place of its own and saves it, whether it comes from the controller or in NET_NEWS. Then it sends it to whoever has asked it.
  An earlier date changes nothing, but for one case: see the next point.
- **A date that is ahead of the member's clock** counts as the moment when the member got it, until that date has come. The member saves the moment. A date that is not ahead takes the place of one that is, if it is
  later than that moment. One that is ahead only takes the place of an earlier one. So a controller whose clock was years ahead once switches the limit off for nobody, and a member that starts with an old clock is not cut off.
- NET_ASK with the revision that is in force gets NET_NEWS all the same, since the date may be later.
- When that date plus the limit is over by the clock of the machine, the network goes down (`OUT_OF_TOUCH` in the API). It keeps its config and goes on asking. No frame goes in or out.
- In the second half of its time, a member that does not reach the controller looks for others every 5 minutes, also when it talks to nobody.
- The controller itself, if it is a member, never stops.
- Beside an [end date](CERTIFICATES.md): when the end of another member comes while the network is off, it stays off. When the member's own end comes, that is what it says (`ENDED`).

### Two controllers with one key

[CERTIFICATES.md](CERTIFICATES.md#two-controllers-with-one-key) has the reasons. The code is in `core/network/spare.blood`. A controller that gets NET_HELLO with a revision above its own, or with one in HEARD, answers with
NET_ASK, five times in each session at most, and then as always. NET_NEWS with a head above its own revision, of the same number of handovers and with its own signature, makes that head the **rival** of the network. From
then on:

- `publish` fails, so nothing changes, and strangers are not let in.
- NET_HELLO and NET_FETCH for the network get no answer, but for a NET_ASK while the pieces of the rival are missing. Announcements that are under way end.
- It fetches everything under that head from the peer that showed it. If nothing comes for 4 seconds it gives up, and the next member that shows the head is asked. Where members are
  [hidden](#hidden-members) most of them have only a part, which says that there is a rival and no more. So it does not ask those again that send PART.
- The rival is saved, without its pieces.
- What it says is kept within what a controller can show: an end date is the end of the year 2200 at the latest. When its revision is the highest that there is, 2^64-1, nothing can be signed above it, and the network needs another controller.
- Nobody is put out when their end date comes. Whoever that is, is out in the next revision, whichever of the two goes on.

`Node.go_on` ends it: the next revision is above that of the rival, with the settings and members of the rival or with its own. Where members are hidden it is news for all of them, since nobody can know which of the two each has
its part from.

### What the pieces may say

IPv4 is IPv4-mapped in routes and DNS, with 96 added to the prefix. A route without `via` is on the network itself.

No two members may share a key, an address or a MAC. MACs are short enough to grind for a collision, so the
controller checks a config before it signs it, and a change that would break the config is refused and undone. It
keeps as many applicants as there can be members, and 1024 more. After that a newcomer replaces the one that has waited longest.

The operator can decide before an applicant asks. `expect` writes down an address with a name, an IPv4 address and rights.
Nothing is signed then, because a config lists keys, but the IPv4 address and the MAC are kept from everybody else. The first key
that hashes to that address is a member at once. People who are expected count toward the members that there can be. `set_ignored` is the
opposite: that applicant is told ACCESS_DENIED, also by an open network, and no newcomer pushes it out of the list. Letting
it in clears that. A route that leads away from an address of somebody who is expected is refused, IPv4 or IPv6, since the
config could not be signed when they come. Older versions took such routes. Then the controller reports `Event.Unwelcome`.

A member with a new key is a new member. `Hosted.replace` (`core/network/replace.blood`) gives it the name, IPv4 address, rights, groups, owner, end date and note of the old one, which is
put out and ignored, so that an open network does not let it back in. Rules, routes and name servers that name exactly the old IPv6 address name the new one
then. It is one revision. If the new machine has not asked yet, it is expected with all that. Nobody who is a member already can take the place, except one that
an open network let in by itself. The MAC is new as well, so a system that has the old one in its ARP table reaches the new machine once that entry is old,
within about a minute on Linux. A key whose end date has come has no place to give, or a new key would give more time.
**Whatever a member gets from the operator belongs into `Given` there,** or it is lost with the key.

A network can move to another IPv4 subnet (`core/network/subnet.blood`). `Hosted.plan_move` works out all of it before anything changes: members,
those who were put out and keep an address, those who are expected, `via` of routes, name servers and rules. An address that is good in the new
subnet stays, and otherwise its host part does. A range in a rule follows if it is the whole old subnet or the address of
somebody on the list. Whatever else would change its meaning is a reason to refuse: a part of the old subnet, a wider range that
has the old subnet in it and not the new one, or a range that the new subnet meets and the old one did not. The preview and the change run the same function, and the
change is refused unless its result is the one that was shown. It is one revision, so no member has half of it. IPv6
addresses come from keys and stay. A member whose LAN has the new range gets no IPv4 address, as always, and keeps its paths there.

When the operator deletes a network, `Node.unhost` sends NET_STATUS 3 to everybody it has a session with, and repeats it like an
announcement. They take the network down and stay joined. Whoever asks later gets the same answer. A controller without
networks that is no heart answers no strangers, so a member that was away then never hears it. The controller's own
membership goes down in the same step, and is not loaded again from its file.

A controller that joins its own network asks itself instead of sending anything. When it is not on the list any more, it asks
again like everybody else.

The controller notes when a member last sent NET_HELLO or NET_FETCH, and from which endpoint if that was not through a heart. This
stays in memory until the network is saved for another reason, or a day has passed, or the node stops. People decide by it who has been away for months.

**Who may not know yet that somebody was put out.** NET_HELLO says which revision a member has. The controller keeps that for each, and for the last 64 members that the operator has put out the first revision without them
(`core/network/put_out.blood`). Whoever has an earlier one may still talk to that machine, and so may a member that has not said which it has. It is no proof: one that cannot reach the controller may have heard of it from
another member, and a member can say that it has what it has not. Whoever says that it has none talks to nobody, until it gets a piece from the controller. A member that is out itself does not count, and does again when it
is let in with its old list. Nobody is written down who went at the [end date](#end-dates): the others go by the date in the list that they have. Nor is a [stranger](#strangers-in-an-open-network) that went because it was silent.

### What a machine says about itself

NAME, SYSTEM and VEIN in a NET_HELLO are a **claim**: whoever knows a network ID can send any. A field that is missing changes
nothing, an empty one takes back what was said, and one that is too long or not UTF-8 counts as empty. A machine whose administrator wants
nothing said sends all three empty.

- The claim is kept beside the name that the operator gave (`Applicant.claim` and `Applicant.name`), and never becomes that by itself.
  It is not in the signed config, so members do not see it.
- A claim that changes causes no write and no revision. It only raises `changes`, so that whoever looks at the list gets it anew. It
  goes to the disk with the next change that is worth a write, like the time when a member was last seen.
- It is kept only for who is on the list, which has an end, and it does not count as something the operator did: who only has a claim
  still makes room for a newcomer.
- `core` keeps the text as it came. Control characters and marks that reorder text are replaced where it leaves the node, in
  `claimed` of `node/text.blood`.

### Reports of members

A member tells the controller something about itself in NET_REPORT. The fields have numbers of their own, since no other message has them. A field that is missing says nothing, and
changes nothing that was said before.

| kind | name | value |
|---|---|---|
| 1 | FORWARDING | ipv4 u8, ipv6 u8: whether the system of the sender passes on packets that come for its address in this network. 1 yes, 2 no, all else not known |
| 2 | LINKS | total u16be, then 0 to 64 links. See [below](#how-members-reach-each-other) |

**Forwarding.** Whether a route works depends on the member at its `via`, and only that one knows whether its system forwards. So a member
says it if a route of the config leads through it, for IPv4 and IPv6 each. All others say nothing, and so does one that cannot read the
setting, or whose administrator set `"reports": false`. It is one bit about a job that the operator gave to that machine, so nobody is asked first.

- A report goes out when the answer changes, with each new config, at the start of each session with the controller, and every 60 s.
  Nothing confirms it: one that got lost is followed by the next.
- The controller keeps the last answer for each `via`, with the time, in memory only. There are at most 128, as many as routes. It takes
  one only from a member, for the address of that member, and only while a route leads through it. All else is dropped. A report has no
  answer, changes no revision, and nothing is saved for it.
- An answer counts for 180 s. It goes at once when no route leads through that address any more, when the member is put out, and when it
  gets another address. So a route that is new or that comes back starts with *not known*.
- Not known is also a machine behind a bridge, whose address no member has.

It is only for people. A member can lie about it, and then the operator reads something wrong, and nothing else follows from it.

### How members reach each other

A network may ask its members whom they talk to and how that works (`core/network/links.blood`). **It shows who talks to whom.** So it is off unless
the operator turns it on, the setting is in the charter where every member can see it, and each machine can refuse.

- **The setting** is field 11 of the charter, without the bit for what must be known: a node that skips it says nothing, and that is
  safe.
- **To refuse**, `vein.conf` has `"reportLinks": false`. `"reports": false` refuses this too, and FORWARDING with it. There are two settings, since
  whether a gateway forwards is one bit about a job, and this is about people. One who wants to keep the second back should not have to hide
  the first. The other way round, whoever wanted nothing reported before this existed has refused it already.

    link = addr[10] | how u8 | round_trip u16be | asked u8 | lost u8

`how` is 0 for a direct path. From 1 to 127 the way leads through a heart, and from 128 on there is no connection. The number says why, and
one that a reader does not know still says which of the three it is:

| how | why |
|---|---|
| 1 | not known |
| 2 | still looking for a direct path |
| 3 | one of the two is a heart |
| 4, 5 | UDP is blocked where the sender is, where the other one is |
| 6 | the other one has named no address |
| 7 | the sender may use none of those it named |
| 8 | packets come straight from the other one, and no answer to ours |
| 9 | it named only addresses of its own LAN |
| 10 | one has only IPv4 outside its LAN and the other only IPv6 |
| 11, 12, 13 | both routers change ports, that of the sender, that of the other one |
| 14 | neither does, and nothing came back all the same |
| 128, 129, 130 | the other one does not answer, no heart answers the sender, one Vein is too old for the other |

`round_trip` is in tenths of a millisecond, 0 if it is not known, and 65535 for that and more. `asked` is 64 at most, and `lost` no more than
`asked`: otherwise both count as 0, which is not known. `total` is how many the sender talks to. It is more than there are links when they
did not all fit. A value of another length counts as missing.

**Who is in it.** Those with whom frames of this very network went either way in the last minute. What two members do on another network of
theirs is not said here. When there are more than 64, those that need a heart are named first, then those with a direct path, then those without a
connection, and among each the ones with the most traffic. In the report they stand by address, or it would show whom a member sends the most.

**What it costs.** One report a minute from each member to the controller, also an empty one: that says "I talk to nobody", which is something else
than saying nothing. It has 80 bytes of UDP payload for one link, 208 for ten and 1024 for 64, so it always fits into one packet, also through a heart. It
opens no session. After the setting is turned on, each member waits for a turn of its own, by its address, within 60 ms for each member that it
knows. So a network of five has reported within a second, and in one of 1024 about 17 reports come each second, 17 KB at most. Where members are hidden from each other
nobody knows how many there are, and each waits by its own part. There the reports come as the controller hands out the config with the setting, one member after the other. Between two members
nothing is sent for this, whether they talk or not.

**Round trip and loss** come from what is on its way anyway:

- On a direct path a node sends a PROBE every 5 s while it talks. The answer gives the round trip. A question without an answer counts as lost.
  The last 64 count, which is a bit more than five minutes of talk, and they start again when the pair moves to another path.
- The quick PROBEs that follow a lost one do not count: they are only sent when something is wrong, so three bad seconds would look like
  a bad path.
- **How good is it?** It is rough. One lost question of 64 is 1.6%. A path that loses 1 in 100 shows none at all half of the time. One that
  loses 5 in 100 shows some 24 times out of 25, but anything from 1 to 6 of 64. It counts there and back together, so a path that loses 5% each way shows about 10%. The questions are small, so
  what only loses long packets, or only loses when the line is full, shows less than programs feel. `lost` says nothing about the time before those five minutes.
- Through a heart, the round trip is that of the last handshake, which goes there about every two minutes. Only the side that opened the session
  knows it. Loss is not known there: too few questions go that way.

**The controller** keeps the last report of each member in memory, with at most 64 links. That is 1 KB for each member at most. It takes one only from a
member, only while the network asks, and at most every 10 s. In it only other members count, each once. A report changes no revision, and nothing is saved or
answered. One counts for 180 s. It goes when the member is put out or the network does not ask any more.

A pair can be named by both ends, and they may disagree: each side decides for itself which path it uses, and they report at different times. So the API and the page show
what each of the two says. If only one has spoken, the other side is *not known*. That is so for a machine whose administrator
refuses, and for one that has left the other out.

It is for people, like FORWARDING. A member can lie about its own side, and nothing follows from it.

### Tickets

A **ticket** is what an invite has in it that lets a machine in by itself (`core/network/tickets.blood`): 16 random bytes from the controller, good for one machine or for all that
come, and for 1 to 2160 hours. The controller hands it out once and keeps only

    mark = BLAKE2s-256("vein ticket v1" || netid || ticket)

with its end, so nobody can use what is on its disk. The bits are random, so a hash without salt or cost is enough. In another network the same bits are no ticket.

**Who sees it.** The machine puts TICKET into each NET_HELLO until there is an answer. It does that only to the controller of the network: the peer whose own card, or a WHOIS for that
address, gives the address in the ID of the network, or after a handover the address of the new controller. That is inside a session, so a heart passes on what it cannot read. It keeps
the ticket on its disk until it is in or hears that this is no use. Then the ticket goes.

**What the controller does.** It looks at the ticket before anything else in the NET_HELLO:

1. More than five tries at once from one peer, or one every ten seconds after that: the answer is 4, and nothing is looked up. Nobody guesses 128 bits. This keeps such tries cheap,
   and there is no limit for all together, since a stranger could use that one up for everybody.
2. No ticket has this mark, or it is over: 1.
3. The machine is in, and the operator or a ticket let it in, or it is expected: 0, and the ticket stays as it is. So a lost answer costs none, and nor does a machine that asks twice.
4. The operator put it out or ignores it: 2. A ticket does not undo what somebody has decided.
5. The network has no place or address, or the member could not be signed: 3. The machine waits like any other, tries again, and the ticket stays.
6. The machine becomes a member with an address, and a revision with it is signed. A ticket for one machine is gone in the same step, and both are in one file, which is saved before
   anybody hears of it. So a ticket for one lets in one: whoever is second finds none, however close they come, and also after a crash.

Whoever comes this way is no [stranger](#strangers-in-an-open-network), also in an open network, and the shares of places do not hold for it. There it may be in before it has shown the ticket, if it asked before it had the card of
the controller. So a member shows one too, three times at most if it hears nothing.

### End dates

A member may have an end: a guest for a week. It is a time in Unix seconds in its certificate, so every member knows it (`core/network/ends.blood`).

**The controller puts it out.** It looks once a second whether the end of a member has come by its own clock. All whose end has come go in one revision, which says it to
everybody like any other that puts somebody out. One that came while the controller was off is seen to in the first second that it runs. Whoever is only expected is not
expected any more. Nobody comes back with a date that is over: approval is refused until there is a later date or none, a [ticket](#tickets) does not undo it, and nor does an open network. The
member keeps its name and address for that day.

**Members go by the date themselves** only when they cannot ask. A member that has heard nothing from the controller for 180 seconds, or not at all since it started, looks at its own clock. An hour
after the end of a member it stops with that one: no session, no frames, and nobody else gets its addresses. The one whose end it was takes its own network down and says `ENDED` in the API. Both keep the
signed config, and go on asking the controller. As soon as it answers, its word counts again and not the clock. After a [handover](#handovers) that is the new controller, and until it has
said something the clock counts.

- **Why an hour.** Clocks of machines are off by minutes, some by an hour. Without the hour two members would disagree about a third.
- **Why not while the controller answers.** It has put out everybody whose time was over. So a clock that is wrong by a year takes nobody off a network that works.
- **What a wrong clock can still do.** A machine whose clock is far ahead, and that cannot reach the controller, loses the members with an end too early, and with an end of its own the network. One whose clock is behind keeps them
  for longer. Members without an end are never touched.

### Strangers in an open network

A **stranger** is whom an open network let in by itself, until the operator allows it, names it, gives it a note, an address, groups or the right
to bridge, or puts it out. `core/network/joins.blood` has all that is special about them. In a private network nothing of this happens.

**Revisions.** The first stranger after three quiet seconds is signed for at once. Whoever comes in the three seconds after a revision
with strangers has a place and an address, but is not in a config yet: it hears NET_STATUS 1 and, with the next revision, the head. It is not saved
before that. Every other change signs a revision at once, and that has the ones who wait in it as well. What could keep a config
from being signed is checked for each stranger when it comes, so none can spoil it for the others.

**Places.** Strangers from one origin hold a part of the places, which are as many as there can be members, or as many as the subnet has addresses: a
quarter for an IPv4 address or an IPv6 /56, an eighth for a /64, and never fewer than 8. The next one hears NET_STATUS 1 and is
not written down. The origin is where the handshake of the session came from, not what a later packet says, and it is saved.

Through a heart the controller sees no address. It sends WHOIS for the stranger to that heart, once it asks for a place in an open network,
and answers it when the heart has. WHOIS_OK then has PLACE: the first 8 bytes each of `BLAKE2s-256("vein place v1" || Ed25519 seed
of the heart || address of who asks || ip[16])`, for the IPv4 address or /64 and for the IPv4 address or /56 (with 56 in the
last byte). Two clients at one place have the same numbers, and they mean nothing to anybody else, nor to another node that asks.
A heart adds PLACE only if the client's last relayed packet went to the one who asks. Without PLACE all
that come through that heart are one origin, which gets half of the places. Those who come another way are not touched by that.

**Turned away.** Whoever finds the share of its place full is not on the list, so the controller counts it: how many there were since it
started, and when the last one asked. A machine asks again every few seconds and counts once for each network, for as long as the controller
knows it as a peer. It remembers at most 8 networks for each peer, and does not count it in others. One that comes through a heart counts
when that heart has said where it is, so in a crowd that is faster than a heart answers, some are not counted yet. `Hosted.full_shares`
works out from the list how many places have their share full: a /56 that is full counts once, whatever its /64s hold. None of this is
saved, and none of it is a change of the network.

**A rush.** The shares stop one address, and not somebody who has five. Nothing on the wire tells those from honest newcomers, except that
they are many at once. So an open network can ask for approval by itself when it fills up quickly (`core/network/rush.blood`). The operator turns that on
for each network (`approval_in_rush`), and it is off otherwise, because honest newcomers have to wait then too. It belongs to the
controller. Members do not see it, and it is not in the config.

- **When.** Strangers who came within a day have as many places as are left, so they took half of what was free, and they are at least 8. The next one waits,
  and from then on everybody who is new. What was free is what the limit of members and the addresses of the subnet leave. A stranger whom the operator
  has allowed, named or put out does not count. The day is counted like the time for *Leaving* below, so not while the controller is off.
  Those who came before the setting was turned on count too, so it helps in the middle of a flood.
- **Why half.** An empty network with 1024 places holds after 512 strangers in one day, and a /24 after 127. No evening among friends does that. One
  address has at most a quarter, so it cannot do it alone while more than half of the places are free. When fewer are, one address could take
  half of those, and it is right to ask. In a network as small as a /28 the 8 places that one address always gets are enough. The other half is there for those whom the operator lets in.
- **Why a day.** Nobody else gets in after that, so the operator can take as long as they like to react. In a shorter time somebody could stay
  below the limit and be done in the same night. Whoever takes a little less than half of the rest each day is not stopped, and needs
  most of a week. The list of members shows that.
- **Why 8.** That is what one household can always have. So the last 8 free places can go before the network asks, and a /29 or /30
  never asks.
- **While it holds** the network lets in nobody by itself, as a private one. Newcomers are on the list and hear NET_STATUS 1. The list holds
  1024 more than there can be members, and then a new one replaces the one that has waited longest, which asks again within a minute. Members, strangers who are in, and
  whom the operator expects notice nothing. The time for silent strangers goes on.
- **The end** comes only when the operator says that it is over, makes the network private, or turns the setting off. To say again that the
  network is open ends nothing. Those who wait then go from the list, ask again within a minute, and get in like anyone new. In a private
  network they go on waiting. Those who came before do not count any more. So if the flood goes on, the network holds again
  after half of what is left by then: 512 of 1024, then 256, then 128.
- **A restart** changes nothing. The setting, since when the network holds, and when each stranger came are saved with it. That it holds is on the disk before
  the first one hears that it has to wait. Those who only wait cause no write of their own while it holds, since very many can come. After a crash
  some are missing on the list until they ask again.
- **On purpose.** Whoever has enough addresses can set it off, and then newcomers wait until the operator has looked. That is all it does: nobody
  loses a place, and without the setting the same flood would have kept the newcomers out altogether.

**Leaving.** `stranger_hours` belongs to the controller and is not in the config. A stranger that has not been heard of for longer goes
in the next revision, and gets a new place when it asks again. The time is a count of seconds in which the controller could hear
of anybody: a heart answers, if it has hearts, and some peer was heard in the last three minutes. So time that the
controller was off, asleep or without internet does not count against anybody, nor does a clock that is set. The count and when
each stranger was heard on it are saved with every change, once an hour, and on a clean stop. After a crash both are as old as
each other. A stranger whose address is a gateway, a name server or the one machine in a rule stays too, since the next one
would get that address.

A member put out with `deauthorize` keeps its address and stays out, even of an open network. `remove_applicant`
forgets it: the address is free again, and in an open network it can come straight back. An address that a route or DNS
counts on is never given out by itself, or the next stranger would become the router. The search for a free one walks the
sorted list of what is taken, not the subnet, which can have 16 million addresses.

A new revision is one more than the last, or the controller's clock in Unix milliseconds if that is higher. So
revisions keep rising even when a controller loses its saved state or gets an old copy of it back. The controller
saves a change to the disk before it tells anyone.

Limits: 1024 members, or 16,384 if the network [hides them](#hidden-members), 256 rules, 128 routes, 4 name servers, names of at most 63 bytes of UTF-8. Decoding is strict:
unknown flags, duplicate members, IPs or route targets, trailing bytes and out-of-range values are refused. For routes and
DNS that also means:

- No bit of a target is set after its prefix.
- `via` has the IP version of the target, and is a host address of the IPv4 subnet or in the network's IPv6 /48. That
  covers every member, and machines behind a bridge. It does not depend on who is a member, so a gateway can always be
  put out.
- A target inside the network's own subnet or /48 holds no member's address, except that of the member that is its `via`.
  A wider target may, because the subnet is narrower and wins. The controller refuses a target that is the subnet or the /48
  itself: it is always there, and with it in the config nobody could have an address.
- The domain has labels of 1 to 63 letters, digits, `-` and `_`, none of which starts or ends with `-`, and at most 253
  bytes. The servers are addresses one machine can have.

### What a controller can do to a member's routing

A controller can send new routes at any moment, so a member judges every revision again, and takes nothing the user has
not allowed. The system always uses the narrowest route that fits, so a small route does more harm than a big one.
What a hostile controller would try, and what stops it (`core/network/routes.blood`):

| attack | answer |
|---|---|
| Take all traffic with 0.0.0.0/0 or ::/0 | needs `default` |
| The same in pieces: /1 halves, 2000::/3, or many wide ranges | the halves and 2000::/3 need `default`. Other public routes wider than /8 (IPv4) or /20 (IPv6) need `global` and `default` |
| Take one public address, such as a bank or a public name server | needs `global` |
| Hide IPv4 in IPv6: NAT64, IPv4-translated, IPv4-compatible, 6to4, Teredo | refused. IPv4-mapped is how we write IPv4, and is judged as IPv4 |
| Take loopback, link-local (with a cloud's metadata server), multicast, reserved ranges, or a range with one inside | refused |
| Take the LAN's router, which is often the name server, or a machine on the LAN, with a narrow private route | refused by `safe_routes`, which knows the machine's gateways, name servers and subnets |
| Take a name server of the machine that is not on the LAN | refused by `safe_routes`, unless the network has `dns` |
| Cut the machine off by routing a heart into the tunnel | refused by `safe_routes` |
| Change the network without end, so that a member does nothing else but set up its interface | the member puts changes off, see section 3 |
| Take traffic of another network | refused by `safe_routes`, if the caller lists the subnets and routes of the networks before it |
| Use the subnet as a route: 8.8.8.0/24, or a piece of the LAN | the subnet is judged like a route, and never as a default route. If it is refused there is no IPv4 address, and no IPv4 route |
| Send a member's traffic to another member | such a config is refused |
| Put commands into the domain name | such a config is refused |

The daemon (`node/net/lan.blood`) reads the machine's own network from the system's tables every 30 seconds, for IPv4 and
IPv6, and leaves its own interfaces out:

- Subnets: each range the system reaches without a gateway and in which the machine has an address. If the system tells
  of none for an IPv4 address, the /24 around it.
- Gateways: of every route.
- Name servers: from `/etc/resolv.conf` and systemd-resolved on Linux, from `/etc/resolv.conf` on macOS, and those that
  Windows lists (IPv4 only). If the machine's own name server is inside a network, that network needs `allowDNS`.

A refused route is left out and the others stay. What is left, and what the user should know:

- The default settings let a network take any private range that is not on one of the machine's own links, such as another
  office behind the LAN's router. Turn `managed` off for a network that should not.
- With `global`, 128 routes of a /8 still cover half of the public IPv4 addresses. Give it only to a controller you
  would trust with most of your traffic.
- With `default`, the exit sees where all traffic goes, and link-local addresses without a route of their own go there too.
  On a cloud machine that is the metadata server at 169.254.169.254, unless it has a host route.
- With `dns`, the controller picks the domain. `com` is a valid one, and its servers would answer for all of it.
- Whoever is the `via` of a route sees and can change the packets that go through it. Encryption ends there.
- The IPv6 /48 has 40 bits of hash. With 2^40 tries a controller can find an id that hits a chosen /48. A LAN's /64 is
  narrower and wins.

## 5. The switch

- A member's MAC is derived, so the address table for ordinary members is complete from the config. Only MACs behind
  **bridge** members are learned, and they age out after 300 s.
- A frame from the wire is dropped unless its source MAC is the sender's own, or the sender is a bridge. A bridge may
  not use an ordinary member's MAC.
- A member that is not a bridge speaks only for its own IP addresses and for ones nobody owns, so it can route for a
  subnet. A frame from the wire is dropped if an address the config gives to **another** member is the sender of an
  ARP packet, the source of an IPv4 or IPv6 packet, or the target of a neighbour advertisement, also behind
  extension headers.
- Where members are [hidden](#hidden-members), an address of the network's own ranges, the IPv4 subnet and its /48, that is on nobody in the config is refused in the same places. Two may use one: a member that bridges, and
  the `via` of a route that leads to the address.
- Linux ignores tags for VLAN 0, however many. Rules and the address guard look behind up to two tags (0x8100 or
  0x88a8), and a frame with more is dropped.
- The daemon turns `accept_ra` off on its interface. Otherwise one router advertisement from any member would take
  over the IPv6 traffic of all the others.
- Frames from the wire go only to the local TAP, never back to the wire. That is why the mesh cannot loop.
- Unknown unicast goes to bridges only, broadcast to every member, and multicast to those who listen. See [Multicast](#multicast).
- Out of the TAP go at most 1000 broadcast and multicast frames a second, in bursts of up to 2000, and 10,000 copies, in bursts of up to
  20,000. Each packet of a frame that goes to several members is a copy, also of unknown unicast. In a network with more than ten others
  the second limit comes first: with 1000 it leaves 10 broadcasts a second. A frame goes to all it is for or to nobody. Of what one
  member sends, a receiver takes 1000 broadcast and multicast frames a second.
- A network can turn broadcast off. Then frames to ff:ff:ff:ff:ff:ff are dropped by the sender and by every receiver,
  except ARP. Multicast still passes, because IPv6 needs it.
- ARP requests and IPv6 neighbour solicitations for member addresses are answered locally.
- Rules run on both ends: before sending and before delivering. First match wins, and the default is accept. If the rules end with a bare
  `drop`, more than the rules counts: see [A network that closes](#a-network-that-closes).

### Multicast

A frame for a multicast group goes to the members that listen to it, to every bridge, and to members that never said (`core/switch/groups.blood`).

**What a machine listens to** is not guessed from IGMP and MLD. Each system keeps the list for its interface, also of groups that are not
IP, and the daemon reads it once a second (`node/net/listening.blood`):

| system | from | wants everything when |
|---|---|---|
| Linux | `/proc/net/dev_mcast` | the interface has PROMISC or ALLMULTI, as with tcpdump or in a bridge |
| macOS | the sysctl NET_RT_IFLIST2, which is what `getifmaddrs` reads | the same |
| Windows | the adapter's OID_802_3_MULTICAST_LIST, through IOCTL_NDIS_QUERY_GLOBAL_STATS | its packet filter has ALL_MULTICAST, PROMISCUOUS or ALL_LOCAL |

If the system does not say, the machine wants everything as well.

It also reads the list as soon as an IGMP or MLD report of its own system passes, which is the moment a program joins a group. What the
report says is not used. That word still takes a moment, and an answer can be faster. So a member that sends to a group gets what others send
there for 5 seconds, whatever it has said, for the last four groups that it has sent to: whoever asks in a group is answered.

A group that is not IP has no such report, and whoever joins one hears it up to a second late, unless it sends there itself.

**GROUPS** tells it to the other members, and never to a heart, which cannot read it when it passes it on:

- It names at most 64 groups by MAC address. A machine with more says that it wants everything. A group stays on the list for a minute after
  the system left it, so a program that joins and leaves all the time causes no messages.
- It goes to each member with GROUPS in its HELLO, over a session that is there: at the start of each session, and at once when something
  changes. The other side answers with kind 2 and the same `boot` and `number`. Until then it is told again after 1, 2, 4 and then 8
  seconds, six times in all, and after that in the next session.
- `boot` is the number of this start of the node, as in HELLO, and `number` rises with each change. Of one start, an older number changes
  nothing.
- What a member said counts while there is a session with it, since it could not tell of a change without one. After that the next frame
  goes to it, which opens a session, and it says it anew. So with a stream that never ends, a member that does not listen gets one frame
  every three minutes.

A switch has to send 224.0.0.0/24 to everybody (RFC 4541), because not every machine reports those groups. Here the list comes from the system
and has them, so mDNS goes to listeners only as well. Behind a bridge nobody has a list, so a bridge gets everything.

A stream of one frame a second for five minutes to five listeners, in the simulator (`core/switch/groups_tests.blood`):

| members | | copies of frames | all packets of the sender | frames for who does not listen |
|---|---|---|---|---|
| 100 | to everybody | 29,700 | 52,740 | 28,200 |
| | to those who listen | 1,688 | 10,376 | 188 |
| 1000 | to everybody | 299,700 | 527,347 | 298,200 |
| | to those who listen | 3,880 | 77,629 | 2,380 |

About a fifth of all packets here are the [second key exchange](#the-second-key-exchange) and the handshakes that follow it: a sender that talks to everybody all the time makes a
new key with each of them every two minutes.

### The interface

The node sets the interface up: the derived MAC, the MTU (at least 1500 on a member that bridges), the two addresses, and `accept_ra` off. With `accept_ra`
on, as Linux has it by default, a router advertisement from any member would give every other member an address and
a default route through it. If the setting cannot be turned off, the interface stays down.

A program that sends to 255.255.255.255 or to a multicast group and names no interface reaches one network only. The system picks it: on
Windows the one with the lowest metric, on Linux the one that a route leads to. That is the LAN, on purpose. With `preferForGames`, which
the user of the machine sets for one network, it is ours: on Windows the metric is 1 and not 100, and on Linux there are routes for
255.255.255.255/32 and 224.0.0.0/4. The switch copies nothing, so nothing can loop or come twice. A program that is bound to an address
of a network card goes on using that one, as the node itself does when it looks for the router by SSDP.

### Waking a machine that sleeps

A network card wakes its machine when it sees a magic packet: six bytes of 0xff and then its MAC sixteen times, in any frame. Only
somebody who is awake on that LAN can put it there (`core/switch/wake.blood`). There are two ways:

- **Through a member on that LAN.** The node that wants it sends WAKE, once a second until there is an answer and for 12 s at most.
  The one that is asked does it if somebody there has allowed it for that network
  (`allowWake`, off by default), if the sender is a member of it by the signed list, and within the limits of section 3. A member hears
  why not. Anybody else hears nothing. It sends the packet by UDP to port 9 of the broadcast address of each LAN on which the machine
  has an IPv4 address, without those of Vein and those on interfaces to leave alone. If both are on several networks, each is tried until
  one allows it.
- **Through a member who bridges.** The packet goes to that member alone, as a broadcast frame of type 0x0842, and its bridge passes it
  on. This is a frame like any other: it takes no leave, a rule can stop it, and it does not pass where the network has no broadcasts.
  Nobody answers, so all that is known is that the member who bridges was there.

### Names without a name server

The name server of a network can be the address `fdXX:XXXX:XXXX::53` in its own /48, where a member has its node address: no key that
anybody can find hashes to it. Then the node of each member answers its own machine, inside the interface, and nothing goes on the wire
(`core/switch/names.blood`). It is a `Dns` like any other in the config: the controller puts the address in when the operator names a domain and no
server, and a new network gets the domain `NAME.internal`.

- A neighbour solicitation for the address is answered with the MAC that `NetId.mac` gives for it. Every other packet to it is a question
  over UDP to port 53, from this machine's own address, or it is dropped. None is sent on, not even to a bridge.
- A frame from the wire whose IPv6 source is that address is dropped, also one from a bridge.
- A member has two names under the domain: its node address, and what `dns_label` makes of its name. That is small letters `a` to `z`
  without accents (U+00C0 to U+017F and marks that follow a letter), digits, and one `-` for each run of everything else, but not at the
  start or the end, and nothing for an apostrophe. At most 63 bytes. A name with nothing left has none.
- If two members have the same label, it finds neither. If a member is called like the node address of another one, that one is found.
- A gives the IPv4 address, and only while this machine has one in the network: otherwise the same address could be somebody on its LAN.
  AAAA gives the IPv6 address. Any other type, and the domain itself, has an empty answer. Unknown names are NXDOMAIN, and names outside
  the domain REFUSED. Answers may be kept for 10 seconds.
- While nodes answer for names, the controller refuses to let in, expect or rename a member so that two have the same label.

Rule text, one rule per line, `#` starts a comment:

    accept|drop [arp|ipv4|ipv6|ethertype 0xNNNN] [tcp|udp|icmp|icmp6|proto N] [syn]
                [from @GROUP] [from CIDR] [to @GROUP] [to CIDR] [sport A[-B]] [dport A[-B]]

`syn` matches TCP with SYN set and ACK clear, which gives one-way connection rules. All terms must match. `sport`
and `dport` need `tcp` or `udp`. A fragment other than the first never matches a rule that names ports or `syn`.

    rule = action u8 (0 drop, 1 accept) | fields

| kind | name | value |
|---|---|---|
| 1 | syn | empty |
| 2 | ethertype | u16be |
| 3 | proto | u8 |
| 4 | from | ip[16], prefix u8 |
| 5 | to | ip[16], prefix u8 |
| 6 | sport | lo u16be, hi u16be. Never 0 to 65535, which is no condition |
| 7 | dport | the same |
| 8 | from group | u16be, the number of the group. 0: members in no group |
| 9 | to group | the same |

IPv4 CIDRs are IPv4-mapped, with 96 added to the prefix. **All kinds and actions must be known,** without any bit: a rule with a condition left
out would match more than it says. See section 4.

### Groups

An operator puts members into groups and names those in rules: `accept tcp from @laptops to @servers dport 443` (`core/network/member_groups.blood`).
The charter has a number and a name for each group, a certificate the numbers of the groups that the member is in, and a rule a number. So:

- One more machine in a group is one new certificate. No rule changes.
- A group gets another name without a change to rules or members. The names are only for people, so an older reader may skip them.
- **`from @laptops` is about the member who sent the frame, and `to @servers` about the one who gets it, whatever addresses are in it.** Each end
  knows the other from the session, so no address gives anybody the rights of a group. `from` and `to` with a range look at the address, and a rule
  may have both.
- `@none` stands for the members in no group, number 0. A new machine is one of them, until somebody puts it into a group. A rule for `@laptops` says nothing
  about it, so a list that should hold for new machines too names `@none`, or ends with a bare `drop`.
- **Behind a bridge or a router** there are machines that are no members. All they send comes from the member who bridges or routes, and all for them goes to
  that member. So they have the groups of that member, all of them and nothing else. To tell them apart, a rule names the group and a range:
  `accept from @office from 192.168.5.0/24`. The address is only as good as that member and its LAN.
- A frame for everybody, for a multicast group, or for a machine that some bridge may have, goes to several members. The sender looks at the rules for each of them, and sends
  it only to those who may have it. Each of them checks it again.
- A member with groups cannot be read by a Vein that does not know them, and is out of its reach. A rule with a group turns the network off there. See
  [What a member knows](#what-a-member-knows).
- The controller refuses to take away a group that a rule names. The number of a group that is gone may be used again, since nobody is in it any more.

`Hosted`, the API, the page and `vein net test` can try out whether one member may open something to another (`try_out` in `core/switch/rules.blood`). It asks the same
function as the switch.

### A network that closes

A network **closes** when its rules end with a bare `drop`, without any condition. It fits everything, so rules after it never count. Then nothing passes that no rule allows. Rules look at one
packet at a time, so that alone would drop the answers, too. So a packet that gets as far as this last rule still passes in three cases
(`core/switch/answers.blood`):

1. **It finds a machine:** ARP, or a neighbour solicitation or advertisement with a hop limit of 255 and no header between. What a router
   says is not among them.
2. **It belongs to something that a rule let somebody open:** TCP, UDP, or a ping. Both ways: an answer has the addresses and ports the other way
   round. A TCP packet with SYN and without ACK is never an answer, and a question of a ping is not either.
3. **It is a later piece of a packet whose first piece passed.** Later pieces have no ports, so no rule with a port fits them. A piece that begins before the
   end of the first one does not pass: it could write over the ports that the rules have seen. A piece that comes before the first one does not either, which costs that packet.

**A rule that names something and drops it counts for answers, too.** `drop from A to B` before the end holds for all that A sends, whoever has
asked. So a list of rules that was written before this lets nothing more through, unless it ends with a bare `drop`.

- Each end remembers by itself, and by what it sees pass. Nothing of it is on the wire.
- For each member there are two places: for what that member opened to this machine, and for what this machine opened to it. Each has room for 1024 of
  these, and takes memory as it needs it, 64 KiB at most. When one is full, the one that would be forgotten first makes room. So **whoever fills the
  memory pushes out only their own.** Our answers, and their pieces, count for whoever asked. All machines behind one bridge or router are one member here.
- Addresses, ports, protocol and VLAN are kept whole and compared whole. With a hash, a member could look for two connections that have the
  same.
- An answer has to come from the member that the question went to. If the question went to all bridges, because nobody knew where the machine is, any
  bridge may answer.
- Silence ends it: after 3 minutes for UDP, 1 minute for pings and for pieces, and 4 minutes for TCP that nobody has answered or that one side has closed. Other TCP may be
  silent for 2 hours and 4 minutes, since systems ask after 2 hours.
- When the rules change, what they would not let anybody open now is forgotten, so a new rule also ends what is running. All else goes on. After a restart of Vein
  nothing is known. A connection is known again when the side that opened it says something.
- A question to a group or to everybody opens nothing, since the answer comes from another address. It takes a rule for each way, and so does every
  protocol that is not TCP, UDP or a ping, and an error message such as "port unreachable".

There is no timer. What is silent for too long does not count, and makes room when room is needed.

What it costs, in nanoseconds for one packet through the switches of both ends, is in [SPEED.md](SPEED.md).

## 6. Sizes

The TAP MTU defaults to 1320. The largest relayed frame then fits a 1500-byte IPv6 path without fragmentation:
40 + 8 (IPv6, UDP) + 32 (outer session) + 4 + 10 (RELAY) + 32 (inner session) + padded(4 + 4 + 18 + 1320).

### Long frames

A machine behind a bridge sends packets of up to 1500 bytes, as on any LAN. So every network carries those, whatever its MTU, and more if
its MTU is higher. A packet longer than the MTU goes in two pieces (`core/switch/parts.blood`), each in a FRAME_PART:

- Piece 0 has the first half of the frame, rounded up, and piece 1 the rest. With an Ethernet header and two VLAN tags a frame has at most
  1522 bytes, so a piece has at most 761 and is shorter than the longest frame that goes whole.
- `number` counts the long frames to one peer. Both pieces go through the same session and the same way, over one network card and through one
  heart if there is any, one right after the other. Each is encrypted
  and checked by itself, and nobody without the keys gets anything into the memory for pieces.
- The receiver has 16 places for each peer. A frame uses place `number` mod 16. A piece fits the one that waits there if session, tag,
  number and size are the same. If not, the later number stays. A piece waits for one second.
- At most 256 peers have places at once, which take 12 KiB each and so 3 MiB in all. One more gets those of the peer that has sent no
  piece for the longest time. After 10 seconds without a piece they are given back. Only pieces from members of the network count.
- A frame goes through the switch when it is whole, with every check of section 5.
- Without a session the pieces wait for one, as frames do.

The interface of a member that bridges has an MTU of at least 1500, or the system would not hand over such frames. All others keep the MTU of
the network, so frames between them stay whole. The sender counts what is longer than all of this, and `problems` names it for ten minutes.

If one of two pieces is lost, so is the frame: with 1% loss almost 2% of them. The other way is to have the bridge lower the segment size
that TCP announces, so that one packet is enough, and to answer other long packets with "too big". `lab/speed/speed.sh` compares the two, here in
a virtual machine with four processors, as medians of four runs of 3 seconds:

| TCP between machines with an MTU of 1500 | in two pieces | shorter segments |
|---|---|---|
| no loss, one connection | 845 Mbit/s | 1071 Mbit/s |
| 1% loss and 20 ms each way, ten connections | 22 Mbit/s | 28 Mbit/s |

So shorter segments are a quarter faster, but help only TCP, and "too big" only IP. Pieces carry everything, so that is what Vein does. A
LAN whose machines have an MTU of 1320 needs neither.

A config can say up to 9000, but no packet here is longer than 2048 bytes (`UDP_PACKET_MAX`), so the API takes 1280 to 1900.

The largest charter with the fields of today is 31,854 bytes: 22 + 67 (name) + 4356 (routes) + 322 (DNS) + 4484 (groups) + 40 (handover key) + 4 (ask links) + 6 (MTU) +
9 (subnet) + 4 (no broadcast) + 4 + 256 * 88 (rules) + 8 (limit). The largest certificate is 267: 32 + 67 (name) + 108 (keys) + 8 (IPv4 address) + 4 (bridge) + 36 (groups) + 12 (end). So the largest
signed config is 324,630 bytes: 162 (head) + 17,152 (lasting signature) + 4 + 31,854 + 2 + 1024 * (2 + 267). When one member changes, each member that has
the revision before fetches the head and at most 17,427 bytes of pieces, for as long as the controller remembers what changed.

## 7. Module contract

Every signature here is public and must keep its name, order and types. Add private helpers freely. One file per
module, with tests beside it in `*_tests.blood`.

What the engine knows of a peer is not public, and is in parts. Only the name space of a part can write its fields, and everybody in the package can read them.
[ADR 6](adr/0006-parts-that-the-compiler-keeps-apart.md) says why.

| Name space | In `Peer` | File | What it is |
|---|---|---|---|
| `vein.session` | `line` | `core/session/line.blood` | the sessions, the handshakes that open them, signs of life, and what waits for a session |
| | `exchange` | `core/session/seal_keys.blood` | how far the second key exchange is, and every secret of it |
| `vein.paths` | `path` | `core/paths/path.blood` | the direct path, the second one, the heart to go through, and where the peer may be |
| | `trace` | `core/paths/trace.blood` | what we remember of trying, for whoever asks why there is no direct path |
| `vein.hearts` | `post` | `core/hearts/post.blood` | what the peer is to us as a heart or as the seed of an artery |
| | `dues` | `core/hearts/dues.blood` | how much we still send, check or pass on because of it |
| `vein.network` | `net` | `core/network/dealings.blood`, `core/network/twice.blood` | what it is to us because of networks |

### core/session/drbg.blood, `namespace vein`

    pub struct Drbg                                     // ChaCha20 keystream generator that rekeys itself
    pub fn Drbg.new(mut seed: [u8; 32]) -> Drbg         // wipes seed
    pub fn Drbg.fill(mut d: Drbg, mut out: [u8])
    pub fn Drbg.u32(mut d: Drbg) -> u32
    pub fn Drbg.u64(mut d: Drbg) -> u64

### core/session/noise.blood, `namespace vein.noise`

    pub const INITIATION_LEN: u64 = 148; RESPONSE_LEN = 92; COOKIE_LEN = 64
    @derive(Copy, Eq, Show) pub enum Error { Length, Type, Mac, Decrypt, LowOrder }
    pub struct Keypair { priv secret, pub public: [u8; 32] }   // not Copy
    pub fn Keypair.from_secret(mut secret: [u8; 32]) -> Keypair   // wipes the argument
    pub fn Keypair.wipe(mut k: Keypair)
    pub struct Handshake                                // not Copy; holds the chaining key, hash and ephemeral
    pub fn Handshake.wipe(mut h: Handshake)
    pub fn Handshake.local_index(h: Handshake) -> u32
    // Writes a complete type 1 message with mac1 set and mac2 zero. out.len == INITIATION_LEN.
    pub fn initiate(local: Keypair, peer: [u8; 32], move ephemeral: Keypair, index: u32,
                    tai64n: [u8; 12], mut out: [u8]) -> Handshake fails { Error }
    pub struct Initiation { pub peer: [u8; 32], pub tai64n: [u8; 12], pub handshake: Handshake }
    // Checks mac1 first, then decrypts. Does not check the timestamp or who the peer is.
    pub fn read_initiation(local: Keypair, message: [u8]) -> Initiation fails { Error }
    // Responder. Writes a complete type 2 message. out.len == RESPONSE_LEN.
    pub fn respond(mut h: Handshake, psk: [u8; 32], move ephemeral: Keypair, index: u32,
                   mut out: [u8]) -> vein.TransportKeys fails { Error }
    // Initiator. On failure `h` stays usable, so a forged response cannot kill a handshake.
    pub fn read_response(h: Handshake, local: Keypair, psk: [u8; 32], message: [u8])
        -> vein.TransportKeys fails { Error }
    pub struct Response { pub keys: vein.TransportKeys, pub which: u64 }
    // The same with several preshared keys to try. X25519 is computed once.
    pub fn read_response_with(h: Handshake, local: Keypair, psks: [[u8; 32]], message: [u8]) -> Response fails { Error }
    pub fn tai64n(wall_ns: u64) -> [u8; 12]
    // Cookies (WireGuard section 5.4.7). `CookieGate` is the loaded responder, `CookieJar` the sender's side.
    pub struct CookieGate; pub fn CookieGate.new(local_public: [u8; 32], mut d: vein.Drbg, now: u64) -> CookieGate
    pub fn CookieGate.mac1_ok(g: CookieGate, message: [u8]) -> bool
    pub fn CookieGate.mac2_ok(mut g: CookieGate, message: [u8], from: vein.Endpoint, now: u64, mut d: vein.Drbg) -> bool
    pub fn CookieGate.reply(mut g: CookieGate, message: [u8], from: vein.Endpoint, now: u64,
                            mut d: vein.Drbg, mut out: [u8]) fails { Error }     // out.len == COOKIE_LEN
    pub struct CookieJar;  pub fn CookieJar.new(peer: [u8; 32]) -> CookieJar
    // Sets mac2 on an outgoing handshake message when a cookie younger than 120 s is held; remembers its mac1.
    pub fn CookieJar.stamp(mut j: CookieJar, mut message: [u8], now: u64)
    pub fn CookieJar.accept(mut j: CookieJar, reply: [u8], now: u64) fails { Error }

### core/session/mlkem.blood, `namespace vein.mlkem`

ML-KEM-768 of FIPS 203, with the names that Blood's own is going to have. It is ours, and nobody outside has reviewed it.

    pub const MLKEM768_SEED_LEN: u64 = 64; MLKEM768_EK_LEN = 1184; MLKEM768_DK_LEN = 2400; MLKEM768_CT_LEN = 1088; MLKEM768_SHARED_LEN = 32
    pub struct Mlkem768EncapsKey                        // public. from_bytes checks it (section 7.2 there), to_bytes
    pub struct Mlkem768DecapsKey                        // secret, not Copy. from_seed, from_bytes, to_bytes, encaps_key, wipe, is_wiped
    pub fn mlkem768_encaps_deterministic_into(ek: Mlkem768EncapsKey, m: [u8; 32], mut ct_out: [u8], mut ss_out: [u8])
    // Never says that a ciphertext was not made for this key. The secret is then one that nobody else has.
    pub fn mlkem768_decaps_into(dk: Mlkem768DecapsKey, ct: [u8], mut ss_out: [u8]) fails { Mlkem768Error }

No branch, no address and no division depends on a secret. `lab/cases/mlkem.sh` checks that on the compiled program: valgrind takes the secrets for
memory that was never written, and reports each branch and each address that depends on one. Reading the machine code finds no division. This
holds for the processor and the compiler it ran with, so the lab runs again with each change, on x86-64 in CI and on arm64 on a Mac. It says
nothing about what a processor gives away in other ways, such as its power use.

On an Apple M1 Max a key pair takes 18 microseconds, and so does opening a ciphertext. Checking a public key and making a secret for it takes 21.
An X25519 takes 9 there, and a handshake has five of them on each side (`blood bench core/session/mlkem_bench.blood`).

### core/session/session.blood, `namespace vein.session`

    pub const OVERHEAD: u64 = 32                        // 16-byte header, 16-byte tag
    @derive(Copy, Eq, Show) pub enum Error { Length, Type, Decrypt, Replay, Expired }
    pub struct ReplayWindow                             // 2048 bits, RFC 6479
    pub fn ReplayWindow.new() -> ReplayWindow
    pub fn ReplayWindow.fresh(w: ReplayWindow, counter: u64) -> bool        // would it be accepted?
    pub fn ReplayWindow.accept(mut w: ReplayWindow, counter: u64) -> bool   // marks it seen
    pub struct Session { pub keys: vein.TransportKeys, pub initiator: bool, pub born: u64,
                         pub sent: u64, pub window: ReplayWindow, pub confirmed: bool }
    pub fn Session.new(move keys: vein.TransportKeys, initiator: bool, now: u64) -> Session
    // Appends a type 4 packet. `plain` is already padded. Fails Expired past 180 s or 2^64 - 2^13 packets.
    pub fn Session.seal(mut s: Session, plain: [u8], now: u64, mut out: std.bytes.Bytes) fails { Error }
    // Appends the plaintext. Marks the counter only after the tag checks out.
    pub fn Session.open(mut s: Session, packet: [u8], now: u64, mut out: std.bytes.Bytes) fails { Error }
    pub fn Session.wants_rekey(s: Session, now: u64) -> bool    // initiator past 120 s, or 2^60 packets
    pub fn Session.expired(s: Session, now: u64) -> bool
    pub fn Session.wipe(mut s: Session)
    pub fn receiver_index(packet: [u8]) -> Option<u32>          // of a type 2, 3 or 4 message

### core/session/identity.blood and core/wire.blood, `namespace vein`

    pub struct Identity { pub noise: vein.noise.Keypair, pub keys: LastingKeys, pub public: Public, .. }  // not Copy
    pub fn Identity.from_secret(mut secret: [u8; 96]) -> Identity    // wipes the argument
    pub fn Identity.card(i: Identity) -> [u8; 192]
    pub fn Identity.sign(i: Identity, context: [u8], message: [u8]) -> [u8; 64]   // signs context || message
    pub fn Identity.sign_lasting(i: Identity, context: [u8], message: [u8]) -> Vec<u8>    // LASTING_LEN bytes
    pub fn Public.verify_lasting(p: Public, context: [u8], message: [u8], signature: [u8]) -> bool
    pub fn Public.addr(p: Public) -> Addr
    pub fn Public.verify(p: Public, context: [u8], message: [u8], signature: [u8]) -> bool
    pub fn read_card(card: [u8]) -> Public fails { BadInput }        // checks length and signature
    pub fn Public.text(p: Public) -> str; pub fn Public.parse(text: str) -> Public fails { BadInput }  // 154 digits
    pub fn NetId.mac(n: NetId, a: Addr) -> Mac; NetId.v6(n: NetId, a: Addr) -> [u8; 16]; NetId.tag(n: NetId) -> u32

    // A decoded inner message. Slices borrow the input.
    pub enum Message {
        Hello { version: u8, heart: bool, card: [u8] }, Probe { txid: u64 }, ProbeAck { txid: u64, seen: Endpoint },
        Whois { addr: Addr }, WhoisOk { card: [u8] }, Relay { dst: Addr, packet: [u8] },
        Relayed { src: Addr, packet: [u8] }, Endpoints { raw: [u8] }, Unreachable { addr: Addr },
        Vessels { raw: [u8] }, Vessel { signed: [u8] },
        Offer { algorithm: u8, number: u64, key: [u8] }, Answer { algorithm: u8, number: u64, ciphertext: [u8] },
        NetHello { net: NetId, have: u64, fields: [u8] },
        NetStatus { net: NetId, status: NetState }, NetHead { signed: [u8] },
        NetFetch { net: NetId, from: u64, to: u64, chunk: u16 },
        NetPart { net: NetId, from: u64, to: u64, size: u32, chunk: u16, bytes: [u8] },
        Handover { net: NetId, number: u32, raw: [u8] }, NetReport { net: NetId, fields: [u8] },
        Frame { tag: u32, frame: [u8] }, FramePart { tag: u32, number: u32, second: bool, size: u16, bytes: [u8] },
        Groups { tag: u32, boot: u64, number: u32, kind: GroupsKind, raw: [u8] },
    }
    @derive(Copy, Eq, Show) pub enum NetState { Ok, Pending, Denied, Unknown, Outdated }
    pub fn read_message(plain: [u8]) -> Option<Message>              // strict; .None on anything malformed
    pub fn endpoint_at(raw: [u8], i: u64) -> Option<Endpoint>
    @derive(Copy, Eq) pub struct VesselRef { pub kind: VesselType, pub id: Addr, pub timestamp: u64 }
    pub fn vessel_ref_at(raw: [u8], i: u64) -> Option<VesselRef>
    // Writers append one complete, padded inner message to `out`.
    pub fn put_hello(mut out: Bytes, heart: bool, card: [u8]); put_probe(mut out, txid); put_probe_ack(mut out, txid, seen)
    put_whois(mut out, addr); put_whois_ok(mut out, card, place); put_relay(mut out, dst, packet); put_relayed(mut out, src, packet)
    put_endpoints(mut out, list: [Endpoint]); put_unreachable(mut out, addr); put_net_hello(mut out, net, have, claim: Claim, more)
    put_net_status(mut out, net, status); put_net_head(mut out, signed); put_net_fetch(mut out, net, from, to, chunk)
    put_net_part(mut out, net, from, to, size, chunk, bytes); put_frame(mut out, tag, frame)
    put_handover(mut out, net, number, signed)
    put_net_report(mut out, net, is: Forwarding)
    pub fn forwarding_in(fields: [u8]) -> Option<Forwarding>         // of a NetReport
    put_frame_part(mut out, tag, number, second, frame)              // one of its two pieces
    put_groups(mut out, tag, boot, number, kind, groups: Vec<u64>)
    put_vessels(mut out, list: [VesselRef]); put_vessel(mut out, signed)
    put_key(mut out, key); put_offer(mut out, number, value); put_answer(mut out, number, value)     // of the second key exchange

### core/session/signing.blood, `namespace vein`

    pub fn hand_public(secret: [u8; 32]) -> [u8; 32]
    pub fn hand_sign(secret: [u8; 32], context: [u8], message: [u8]) -> Vec<u8>           // HAND_SIGNATURE_LEN bytes, a tenth of a second
    pub fn hand_verify(public: [u8; 32], context: [u8], message: [u8], signature: [u8]) -> bool

### core/session/slhdsa.blood, `namespace vein.slhdsa`

SLH-DSA with SHA-256 of FIPS 205, in the sets 128s and 128f. It is ours, and nobody outside has reviewed it. It has no arithmetic that a secret goes into, only SHA-256.
On an Apple M1 Max a signature takes 80 ms with 128s and 4 ms with 128f, and checking one 0.09 and 0.27 ms.

    pub const SLH_128S: SlhSet; SLH_128F: SlhSet; pub fn SlhSet.signature_len(s: SlhSet) -> u64                 // 7856 and 17,088
    pub struct SlhKey                                   // secret, not Copy. from_seed(set, seed: [u8; 48]), public_key, wipe
    pub fn SlhKey.sign_into(k: SlhKey, context: [u8], message: [u8], fresh: [u8; 16], mut out: [u8])
    pub fn slh_verify(set: SlhSet, public: [u8; 32], context: [u8], message: [u8], signature: [u8]) -> bool

### core/network/netconf.blood, `namespace vein`

    @derive(Copy, Eq) pub struct Cidr { pub ip: [u8; 16], pub prefix: u8 }     // IPv4-mapped, prefix 0..=128
    @derive(Copy, Eq) pub struct Rule { pub accept: bool, pub syn: bool, pub ethertype: Option<u16>,
        pub proto: Option<u8>, pub from: Option<Cidr>, pub to: Option<Cidr>,
        pub sport_lo: u16, pub sport_hi: u16, pub dport_lo: u16, pub dport_hi: u16,
        pub from_group: Option<u16>, pub to_group: Option<u16> }
    pub struct Member { pub key: Public, pub v4: u32, pub bridge: bool, pub name: str, pub groups: Vec<u16> }
    pub struct NetConfig { pub id: NetId, pub revision: u64, pub issued_at: u64, pub mtu: u16, pub v4_net: u32,
        pub v4_prefix: u8, pub name: str, pub rules: Vec<Rule>, pub members: Vec<Member>,
        pub routes: Vec<IpRoute>, pub dns: Option<Dns>, pub broadcast: bool, pub ask_links: bool, pub barred: Vec<Barred>,
        pub groups: Vec<NamedGroup> }
    @derive(Copy, Eq) pub struct Barred { pub addr: Addr, pub v4: u32 }        // a member whose certificate we cannot read
    @derive(Copy, Eq) pub struct Head { pub id: NetId, pub revision: u64, pub issued_at: u64, pub members: u32,
        pub charter: [u8; 32], pub list: [u8; 32] }
    @derive(Copy, Eq) pub struct IpRoute { pub target: Cidr, pub via: Option<[u8; 16]> }
    @derive(Eq) pub struct Dns { pub domain: str, pub servers: Vec<[u8; 16]> }
    pub fn Cidr.contains(c: Cidr, ip: [u8; 16]) -> bool; Cidr.covers(c: Cidr, inner: Cidr) -> bool; Cidr.canonical(c: Cidr) -> bool
    // A signed config is `head || pieces`.
    pub fn NetConfig.sign(c: NetConfig, by: Identity) -> Vec<u8>
    pub fn NetConfig.sign_after(c: NetConfig, before: [u8], by: Identity) -> Vec<u8>     // keeps the pieces that say the same
    pub fn open_config(signed: [u8], controller: Public) -> NetConfig fails { BadInput }
        // checks the head's signature, that controller.addr() == id.controller, the hashes, and every limit
        // .Unknown: all of that is so, but the charter has something that a newer Vein put there and that must be known
    pub fn open_head(signed: [u8], controller: Public) -> Option<Head>
    pub fn patch_config(base: [u8], head: [u8], news: [u8]) -> Option<Vec<u8>>           // checks the layout and nothing else
    // For a network whose controller is known not to be the one that the ID names. `.None` asks for that one.
    pub fn open_config_of(signed: [u8], id: Option<NetId>, controller: Public) -> NetConfig fails { BadInput }
    pub fn open_head_of(signed: [u8], id: Option<NetId>, controller: Public) -> Option<Head>

### core/network/member_groups.blood, `namespace vein`

    @derive(Eq, Ord) pub struct NamedGroup { pub number: u16, pub name: str }
    pub fn is_group_name(name: str) -> bool; pub fn Member.is_in(m: Member, g: u16) -> bool       // 0: in no group
    pub fn group_name(list, number: u16) -> str; pub fn group_number(list, name: str) -> Option<u16>
    pub fn Hosted.set_groups(mut h, names: Vec<str>, by, wall) fails { HostError }           // the ones that stay keep number and members
    Hosted.rename_group(mut h, old: str, new: str, by, wall); Hosted.set_groups_of(mut h, who: Addr, names: Vec<str>, by, wall)

### core/network/known.blood, `namespace vein`

    pub enum Part { Charter, Certificate, Rule, Action }
    @derive(Copy, Eq) pub struct Kind { pub part: Part, pub number: u16 }
    pub fn own_known() -> Vec<u8>                                           // the value of KNOWS
    pub fn read_known(value: [u8]) -> Vec<u8>                               // what to keep of one, or nothing
    pub fn knows(known: [u8], k: Kind) -> bool
    @derive(Eq) pub struct Lacks { pub who: Addr, pub network: Vec<Kind>, pub members: Vec<Kind> }
    pub fn Hosted.too_old(h: Hosted) -> Vec<Lacks>                          // everybody on the list, for the network as it is
    pub fn Hosted.left_behind(h: Hosted, before: [u8]) -> Vec<Lacks>        // members, and only what is new since `before`

### core/hearts/versions.blood, `namespace vein`

    pub const MAX_OLDER: u64 = 16
    pub fn Node.vessel_older(n: Node, kind: VesselType, id: Addr) -> Vec<Vec<u8>>        // to save
    pub fn Node.add_older(mut n: Node, kind: VesselType, id: Addr, move list: Vec<Vec<u8>>)   // after a restart, once the vessel is there

### core/network/handover.blood, `namespace vein`

    @derive(Copy, Eq) pub struct Heir { pub number: u32, pub key: [u8; 32] }
    @derive(Copy, Eq) pub struct Handover { pub id: NetId, pub number: u32, pub by: [u8; 32], pub to: Public, pub next: [u8; 32] }
    pub fn Handover.sign(h, seed: [u8; 32]) -> Vec<u8>; read_handover(signed) -> Option<Handover>; handover_holds(signed) -> bool
    pub struct Reign { pub controller: Option<Public>, pub heir: Option<Heir>, pub steps: Vec<Vec<u8>>, pub split: bool, pub odd: bool }
    pub fn Reign.number(r) -> u32; Reign.is_sound(r, id: NetId) -> bool                  // of one that was saved
    pub fn Node.reign(n, id: NetId) -> Option<Reign>; Node.resume(mut n, id: NetId, move r: Reign)     // to save, and after a restart or for an invite
    pub fn Node.signer(n, id: NetId) -> Option<Public>                                   // in engine.blood: who signed the config in force
    pub fn Hosted.set_heir(mut h, key: [u8; 32], by: Identity, wall: u64) fails { HostError }          // in controller.blood. Once
    pub fn Node.take_over(n, signed: [u8], now: Now) -> Hosted fails { HandoverError }   // save it, and then:
    pub fn Node.begin(mut n, move h: Hosted, now: Now, mut out: Outbox)
    pub fn Hosted.behind(h) -> u64                                                       // members that have not followed

### core/network/passing.blood and core/network/ledger.blood, `namespace vein`

`passing` is what members say to each other about the config of their network, and has no function for others. `ledger` remembers what changed from one revision to the next, and cuts the pieces that lead
from one to another: a controller has one for each network, and so has a member.

### core/network/spare.blood, `namespace vein`

    pub struct Rival { pub head: Head, pub signed_head: Vec<u8>, pub config: Vec<NetConfig> }   // `config` is empty until a member has given it
    pub fn Rival.read(signed_head: [u8], id: NetId, me: Public) -> Option<Rival>                 // from a file
    pub fn Hosted.has_rival(h: Hosted) -> bool
    pub fn Hosted.with_theirs(h: Hosted) -> Hosted                                              // to show what would be different
    pub fn Node.go_on(mut n, h: u64, theirs: bool, now) fails { HostError }                      // save it, and then call Node.announce

### core/network/limit.blood, `namespace vein`

    pub const MAX_LIMIT: u32                                                                    // hours
    pub fn Hosted.set_limit(mut h, hours: u32, by, wall) fails { HostError }                    // 0 for never
    pub fn Node.last_config(n, net: u32) -> Option<NetConfig>                                   // also when the network is off for this

### core/network/routes.blood, `namespace vein`

    @derive(Copy, Eq) pub struct Allow { pub managed: bool = true, pub global: bool = false, pub default: bool = false,
        pub dns: bool = false }
    pub fn allowed_routes(c: NetConfig, a: Allow) -> Vec<IpRoute>           // by the settings alone
    // hosts: hearts, gateways, name servers. links: subnets of other interfaces, and what earlier networks were given.
    pub struct Underlay { pub hosts: Vec<[u8; 16]>, pub links: Vec<Cidr>, pub names: Vec<[u8; 16]> = [] }
    pub fn Underlay.spares(u: Underlay, t: Cidr) -> bool
    pub fn safe_subnet(c: NetConfig, a: Allow, u: Underlay) -> bool         // may the IPv4 address go on the interface?
    pub fn safe_routes(c: NetConfig, a: Allow, me: Addr, u: Underlay) -> Vec<IpRoute>   // what goes into the system

### core/network/twice.blood, `namespace vein` and `vein.network`

    @derive(Copy) pub struct Twice { pub who: Addr, pub places: [Option<Endpoint>; 2] }     // `.None`: through a heart
    pub fn Node.used_twice(n: Node, now: Now) -> Vec<Twice>; Node.twice_of(n: Node, who: Addr, now: Now) -> Option<Twice>

### core/paths/outside.blood, `namespace vein`

    pub enum Outside { Unknown, Steady, Changing, NoUdp }        // how others see a node
    pub enum Obstacle { Nothing, ... }                           // why there is no direct path
    pub fn Node.path_facts(n: Node, who: Addr, now: Now) -> Option<PathFacts>   // node/path.blood has the words

### core/network/reports.blood, `namespace vein`

    @derive(Copy, Eq) pub struct Forwarding { pub v4: Option<bool> = .None, pub v6: Option<bool> = .None }
    pub fn routes_through(c: NetConfig, me: Public, v6: bool) -> Option<([u8; 16], Vec<Cidr>)>   // our address, and the targets
    pub fn Node.set_forwarding(mut n: Node, id: NetId, is: Forwarding)      // what the system of this machine does
    pub fn Hosted.forwards(h: Hosted, via: [u8; 16], now: u64) -> Option<bool>   // what the member there said lately

### core/network/put_out.blood, `namespace vein`

    pub struct PutOut { pub addr: Addr, pub name: str, pub revision: u64, pub at: u64, pub seers: Option<Vec<Addr>> = .None }     // `.None`: everybody worked with it
    pub const MAX_PUT_OUT: u64 = 64
    pub fn Hosted.unaware(h: Hosted, o: PutOut) -> Vec<Addr>                // who has not said that it knows
    pub fn Hosted.may_miss(h: Hosted, a: Applicant) -> u64                  // the first revision that it may not know, or 0

### core/network/sight.blood, hidden.blood, hiding.blood and news.blood, `namespace vein`

    @derive(Copy, Eq, Ord) pub struct Sight; @derive(Copy) pub struct Sieve               // what rules can be about for one member, and what they do
    pub fn NetConfig.sight_of(c, m: Member) -> Sight; NetConfig.sieve(c) -> Sieve; Sieve.sees(s, a: Sight, b: Sight) -> bool
    @derive(Copy, Eq) pub struct Reason { pub first: bool, pub rule: Option<u64> }       // by the rule at that place, about what the first one sends
    pub fn NetConfig.why_seen(c, a: Member, b: Member) -> Option<Reason>
    pub const MAX_HIDDEN: u64 = 16_384                                      // members, where they are hidden from each other
    pub const MAX_VOID: u64 = 1024; MAX_GONE: u64 = 4096                    // old numbers in the charter, and those of forgotten machines
    pub fn NetConfig.is_void(c, x: [u8; 16]) -> bool; news_of(signed: [u8]) -> Option<Vec<u8>>       // the pieces that anybody may have
    pub fn Hosted.set_hides(mut h, on: bool, by, wall) fails { HostError }; Hosted.set_whole(mut h, who: Addr, on: bool, by, wall)
    pub fn Hosted.newest_for(h, a: Applicant) -> u64                        // the last revision with something for it
    pub fn Hosted.could_follow(h, a: Applicant) -> bool                     // it says that it has the whole list, so it could take over
    pub fn Hosted.seen_by(h, who: Addr) -> Vec<Seen>; Hosted.seen_counts(h) -> Map<Addr, u64>
    pub fn Hosted.recall_numbers(mut h, c: NetConfig)                       // after a restart, with what was signed
    pub fn Node.part_blob(n, id: NetId) -> Option<(Vec<u8>, Public)>        // to save beside `config_blob`. `restore` gets it first

### core/network/links.blood, `namespace vein`

    pub const MAX_LINKS: u64 = 64
    @derive(Copy, Eq) pub struct Link { pub peer: Addr, pub why: Obstacle, pub tenths: u16, pub asked: u8, pub lost: u8 }
    pub fn Link.is_up(l: Link) -> bool
    @derive(Copy) pub struct Pair { pub a: Addr, pub b: Addr, pub from_a: Option<Link>, pub from_b: Option<Link> }
    pub struct Links { pub pairs: Vec<Pair>, pub telling: Vec<Addr>, pub unnamed: u64 }
    pub fn Node.set_tells_links(mut n: Node, tells: bool)                   // off until somebody says so
    pub fn Node.is_telling_links(n: Node) -> bool
    pub fn Hosted.set_ask_links(mut h, on: bool, by: Identity, wall: u64) fails { HostError }   // signs a new revision
    pub fn Hosted.links(h: Hosted, now: u64) -> Links                       // what members said lately, by pairs
    pub fn put_links_report(mut out, net: NetId, total: u64, links: [Link])
    pub fn links_in(fields: [u8]) -> Option<(u64, Vec<Link>)>               // of a NetReport

### core/paths/paths.blood and core/paths/lanes.blood, `namespace vein`

    // In types.blood: Endpoint has `pub lane: u8 = 0` beside `ip` and `port`. It is never on the wire.
    @derive(Copy, Eq) pub struct Lane { pub number: u8, pub card: u32, pub reserve: bool = false }
    pub fn Node.set_lanes(mut n: Node, main: Lane, move list: Vec<Lane>, now: Now, mut out: Outbox)   // the caller's sockets beside the main one
    // A datagram in the [[Outbox]] leaves from the socket that `to.lane` names, and `from.lane` says where one came in.

### core/switch/groups.blood, `namespace vein`

    // In engine.blood. What the system listens to on the interface, about once a second. `.None` is everything.
    pub fn Node.set_groups(mut n: Node, net: u32, list: Option<Vec<Mac>>, now: Now, mut out: Outbox)

### core/paths/streams.blood, `namespace vein`

    pub fn Endpoint.is_stream(e: Endpoint) -> bool                          // in types.blood: made up, for a connection
    pub fn stream_endpoint(at: Endpoint, number: u16) -> Endpoint           // for connection `number` with the machine at `at`
    pub struct StreamWant { pub heart: [u8; 32], pub homes: Vec<Endpoint> }
    pub fn Node.streams_wanted(n: Node, now: Now) -> Vec<StreamWant>        // connect to these
    pub fn Node.stream_opened(mut n: Node, heart: [u8; 32], e: Endpoint, now: Now) -> bool   // false: close it
    pub fn Node.stream_closed(mut n: Node, e: Endpoint)                     // whoever opened it
    pub fn Node.stream_needed(n: Node, e: Endpoint, now: Now) -> bool       // one we opened. False: close it
    pub fn Node.streams_in_use(n: Node) -> Vec<Endpoint>                    // for a heart: those with a client behind them
    pub fn Node.on_stream(mut n: Node, from: Endpoint, packet: [u8], now: Now, mut out: Outbox)   // as on_datagram
    pub fn Node.on_tcp(n: Node) -> bool
    pub fn Node.set_ignored(mut n: Node, move list: Vec<Cidr>)              // in engine.blood

A datagram in the [[Outbox]] whose `to` is a stream goes into that connection.

### core/session/exchange.blood, `namespace vein`

    pub const ML_KEM_768: u8 = 1
    pub enum Sealing { Nothing, Sealed, Waiting }                           // of a peer: PeerInfo.sealing
    pub fn name_key(mut tai: [u8; 12], id: u16)                             // puts the id of a key into the timestamp of an initiation

### core/due.blood, `namespace vein`

    pub fn Node.next_due(n: Node, now: Now) -> u64                          // when tick has to run next

A tick that comes before that does nothing, so a caller may leave it out. It should tick once a second all the same, and within 100 ms
of any packet, frame or change. Whoever adds a timer to a tick adds it here too: the tests run every tick, and stop when one that was
not due does something.

### core/paths/alone.blood, `namespace vein`

    @derive(Copy, Eq) pub struct Remembered { pub who: Addr, pub at: Endpoint, pub reached: u64 }   // Unix seconds
    pub fn Node.remembered(n: Node) -> Vec<Remembered>                      // to save
    pub fn Node.remember(mut n: Node, list: [Remembered])                   // after a restart, once the networks are there

### core/hearts/blocked.blood, `namespace vein`

    pub fn Node.set_blocked(mut n: Node, list: [Cidr], mut out: Outbox)     // takes nothing from there, and forgets the strangers that are there
    pub fn Node.turns_away(n: Node, e: Endpoint) -> bool                    // the caller asks this for a TCP connection
    pub fn Node.set_room(mut n: Node, clients: u64)                         // in engine.blood. Before the node talks to anybody

### core/network/tickets.blood, `namespace vein`

    pub enum TicketSays { Taken, Gone, NotYou, Full, Later }
    pub struct Ticket { pub mark: [u8; 32], pub once: bool, pub until: u64, pub made: u64, pub by: str, pub name: str, pub used: u64 }   // Unix seconds
    pub fn ticket_mark(net: NetId, secret: [u8]) -> [u8; 32]; ticket_text(secret: [u8]) -> str; read_ticket(text: str) -> [u8; 16] fails { BadInput }
    pub fn Node.make_ticket(mut n, h: u64, once: bool, hours: u64, by: str, name: str, now: Now) -> [u8; 16] fails { HostError }
    pub fn Node.present(mut n, id: NetId, secret: [u8])                     // show it to the controller of this network
    pub fn Node.ticket_of(n, id: NetId) -> str                              // to save, or nothing
    pub fn Node.pass_says(n, id: NetId) -> Option<TicketSays>

### core/switch/names.blood, `namespace vein`

    pub fn NetId.name_server(id: NetId) -> [u8; 16]                 // where nodes answer for names themselves
    pub fn NetId.answers(id: NetId, d: Option<Dns>) -> bool         // whether they do
    pub fn dns_label(name: str) -> str                              // what a name is in DNS, or nothing
    pub fn Node.use_v4(mut n: Node, net: u32, on: bool)             // in engine.blood: whether names lead to IPv4 addresses

### core/network/controller.blood, `namespace vein`

    // Each signs a new revision, or fails and changes nothing.
    pub fn Hosted.set_routes(mut h, move routes: Vec<IpRoute>, by: Identity, wall: u64) fails { HostError }
    Hosted.set_dns(mut h, move dns: Option<Dns>, by, wall); Hosted.set_broadcast(mut h, on: bool, by, wall)
    Hosted.set_name(mut h, name: str, by, wall); Hosted.set_mtu(mut h, mtu: u16, by, wall)
    Hosted.remove_applicant(mut h, who: Addr, by, wall)                     // no new revision for one who was not a member
    Hosted.set_ignored(mut h, who: Addr, on: bool, by, wall)                // no new revision unless it was a member
    pub fn Hosted.set_open(mut h, open: bool)                               // members do not see it: no new revision
    pub fn Hosted.expect(mut h, move e: Expected) fails { HostError }       // nor this. Adds one or changes it
    pub fn Hosted.unexpect(mut h, who: Addr) -> bool
    pub fn Hosted.replace(mut h, old: Addr, new: Addr, by, wall) fails { HostError }     // in replace.blood
    pub fn Hosted.shared_labels(h: Hosted) -> Vec<str>                      // names in DNS that more than one member has
    pub fn Hosted.standing(h, who: Public) -> NetState                      // what to tell it about itself
    pub fn Hosted.note_seen(mut h, who: Public, at: Option<Endpoint>, wall: u64)
    pub fn Hosted.is_counting(h: Hosted) -> bool                           // save it before you stop: joins.blood
    pub fn Hosted.touch(mut h, wall: u64)                                   // counts a change. Call it before you save one
    // In engine.blood:
    pub fn Node.announce(mut n, h: u64, now: Now, mut out: Outbox)          // tell everyone about a new revision
    pub fn Node.unhost(mut n, h: u64, now: Now, mut out: Outbox)            // stop hosting a network, and tell everyone
    pub fn Node.ask_again(mut n, id: NetId)                                 // this node was taken off the list of its own network

### core/network/rush.blood, `namespace vein`

    pub fn Hosted.set_approval_in_rush(mut h, on: bool)                     // members do not see it: no new revision
    pub fn Hosted.is_holding(h: Hosted) -> bool                             // open, and asks for approval by itself now
    pub fn Hosted.end_hold(mut h)                                           // the operator has looked

### core/switch/rules.blood and core/switch/l2.blood, `namespace vein.l2`

    pub struct RuleError { pub line: u64, pub message: str }
    pub fn parse_rules(text: str, groups: Vec<vein.NamedGroup> = []) -> Vec<vein.Rule> fails { RuleError }
    pub fn rule_text(r: vein.Rule, groups: Vec<vein.NamedGroup> = []) -> str   // parses back to the same rule
    pub fn allowed(rules: Vec<vein.Rule>, frame: [u8]) -> bool     // the rules alone, without what is remembered
    pub fn try_out(rules, id: vein.NetId, a: vein.Member, b: vein.Member, v6: bool, proto: u8, port: u16) -> Option<Tried>   // may a open that to b?
    pub fn closes(rules: Vec<vein.Rule>) -> bool                   // whether one is a bare drop
    pub fn carried(mtu: u16) -> u16; pub fn is_long(frame: [u8], mtu: u16) -> bool   // the longest packet of a network, and what is over its MTU
    @derive(Copy, Eq, Show) pub enum DropReason { Runt, Oversize, SpoofedSource, SpoofedAddress, Rule, Storm, Loop, NoRoute, NotMember,
        Broadcast }
    @derive(Copy, Eq, Show) pub enum Plan { Drop(DropReason), Answer, Unicast(u32), Bridges, Flood, Group(u64) }  // u32: member index, u64: MAC address
    pub struct Switch
    pub fn Switch.new(id: vein.NetId, me: vein.Addr) -> Switch
    pub fn Switch.configure(mut s: Switch, c: vein.NetConfig, now: u64)  // rebuilds tables, keeps valid learned MACs
    // A frame from the TAP. On `Answer`, `reply` holds the ARP or ND answer for the TAP.
    pub fn Switch.outbound(mut s: Switch, c: vein.NetConfig, frame: [u8], now: u64, mut reply: std.bytes.Bytes) -> Plan
    // A frame from member `from`. `.None` means deliver it to the TAP.
    pub fn Switch.inbound(mut s: Switch, c: vein.NetConfig, from: u32, frame: [u8], now: u64) -> Option<DropReason>
    pub fn Switch.may_copy(mut s: Switch, count: u64, now: u64) -> bool    // whether a frame for several members may go out in `count` packets
    // Takes out those who may not have a frame that goes to several. After `outbound`
    pub fn Switch.pick(mut s: Switch, c: vein.NetConfig, frame: [u8], now: u64, mut targets: Vec<u32>)
    pub fn Switch.learned(s: Switch) -> Vec<(vein.Mac, u32)>
    // Frames dropped, by reason. The node keeps one for each network.
    pub struct Drops; Drops.note(mut d, why: DropReason); Drops.of(d, why: DropReason) -> u64; Drops.total(d) -> u64

### node/system/tap.blood, node/net/udp.blood, `namespace veind`

    pub fn open_tap(name: str, mac: vein.Mac) -> TapEnds         // slow: { tap: Tap, setup: TapSetup }
    pub linear struct Tap;  Tap.read(t, mut buf: [u8]) -> Option<u64>      // .None: nothing ready. Nothing in Tap waits
    Tap.write(t, frame: [u8]) -> bool; Tap.watch(t, mut poll, token); Tap.moved(t) -> bool; Tap.groups(t) -> Option<Vec<vein.Mac>>; Tap.close(move t)
    pub linear struct TapSetup;  TapSetup.configure(s, c: LinkConfig); TapSetup.follow(s); TapSetup.close(move s)   // slow
    pub linear struct Udp;  Udp.open(port: u16) -> Udp          // dual-stack, non-blocking, large buffers
    // Up to 64 datagrams per call, in storage the Udp owns. Returns how many arrived.
    Udp.receive(mut u) -> u64; Udp.datagram(u, i: u64) -> [u8]; Udp.source(u, i: u64) -> vein.Endpoint
    Udp.queue(mut u, to: vein.Endpoint, packet: [u8]); Udp.flush(mut u)      // batches sends
    Udp.local_port(u) -> u16; Udp.fd(u) -> i32; Udp.close(move u)
    // macOS only: connected sockets for busy peers. The poller reports them with base + descriptor.
    Udp.tend(mut u, mut poll, base: u64); Udp.receive_link(mut u, raw: i32) -> u64; Udp.renew_links(mut u)

### The rest of node/, `namespace veind`

- `main.blood` reads the command line. The exit status is 0 for done, 1 for failed and 2 for wrong usage.
- `command.blood` checks and runs the commands, and writes tables for people. `client.blood` asks the running node. It
  sends the token only while a node holds the lock on `DIR/port`, so that a program which takes the port of a dead
  node learns nothing. A user who cannot see that lock has the node prove itself instead.
- `app_users.blood` gives single users a token of their own, for joining and leaving networks, and says why it is not for everybody.
  `invite.blood` writes and reads the line that gets a new machine to a network, through an artery or the aorta. `asked.blood` uses those in `VEIN_JOIN`, each once, and
  has `vein health`. `watch.blood` says how the machine is in words
  for people, as JSON. The apps in `app/` draw that, run `vein` for everything they do, and never see a token.
- `http.blood` reads one HTTP/1.1 request and writes one answer, on bytes. It is strict and closes after each answer.
  `api.blood` runs a request on the node. `views.blood` has the shapes of the JSON. A change to a hosted network is
  saved before members hear of it, and taken back if it cannot be saved. There are three tokens. `api.blood` lists what those for
  the controller and for users open, and everything else is closed to them.
- `gate.blood` is the second listener of the local API, for `apiListen` in `vein.conf`. It checks the address of the other side
  before it reads anything, and tries again every 5 seconds while it cannot listen.
- `proof.blood` is how a node shows that it knows a token without a word about it: `GET /proof`. `console_link.blood` is the
  console's side: it finds the node, by name if it has to, and believes a proof for one second. The token goes out in a
  second connection after that. The file says what the proof cannot stop.
- `page.blood` has the page of the console. It is an app with TanStack Start in `web/console/`, which runs in the browser alone: there is no
  Node.js where the console runs, and the page has no server of its own. `tools/page.sh` builds it and puts its files into `page_files.blood`.
  `tools/test.sh` checks that this was made from what is there now, and CI builds it again and compares. Each view has an address, such as
  `/console/peers`, and all of them get the same document. The page asks the console, at `/api/`, and a cookie says who
  asks. Its policy lets it load and ask nothing but the console. Names from the network become text nodes and nothing else.
  `web/console/test/page_test.mjs` clicks through it with a real console and two real nodes, and then in all its corners with
  `web/console/test/mock_console.mjs` behind it. `console.blood` and the files beside it are the console, which runs in a container.
- `copies.blood` makes copies of a controller and puts them back, and says what another controller with the same key has signed. `age.blood` reads and writes files in the format of age.
- `handover.blood` makes and signs handover keys, reads the lines that people copy for it, and keeps in `handed/` which networks this node
  controlled once.
- `vessels.blood` keeps the aorta, arteries and grafts on disk. `artery_file.blood` makes and signs an artery or an aorta. `settings.blood`
  keeps what each network may do to this machine, and decides from that what its interface gets. `lan.blood`
  finds the machine's own subnets, gateways and name servers, which no network gets.
- `guard.blood` and `guard_windows.blood` tell who else could change a file or a directory.
- `daemon.blood` is the event loop: one thread, and nothing in it waits for a client, a DNS server or a program it
  started. (It does wait for the disk when a network changes.) The local API is in API.md. It
  has room for 32 clients. A client has 5 s to send its request, however fast it sends, and 30 s to read the answer.
- `places.blood` decides who gets those places. When all are taken, the client that has kept the node waiting longest without
  showing a token makes room. Clients with the token of the controller or of users, and all that come through the gate, get 24 places while
  they read an answer, and one more pushes out the one that has been reading longest. So an administrator of the
  machine gets in, however many of them do not read. A program on the same machine that asks for long lists without a
  pause can still keep the node busy.
- `fitter.blood` is the second thread. It makes, sets up and removes interfaces, one job after the other, because that
  runs programs and can take seconds. The daemon sends it a job and gets an answer through the poller. It remembers for
  each network whether its interface is `Working`, `Ready`, `Failed` or `Leaving`, and never has two jobs for one
  network under way, except a `.Lower` behind a `.Raise`. While the interface is made, `GET /network` says
  `PORT_STARTING`. A command that changes a network returns when the change is done.
- `fair_queue.blood` holds the frames that came from the Windows driver: FQ-CoDel, RFC 8290, 1024 frames, a target of
  5 ms. The driver has a line of 4 MB of its own that never drops. Left in there, an upload delays the
  acknowledgements of a download by 30 to 60 ms, which cuts the download to a tenth.
- `cards.blood` finds the network cards that lead out, and has a bound socket for each but the one that the system uses (section 3).
  `exits.blood` asks the system where it would send things, over netlink on Linux and with a connected UDP socket elsewhere, so that no such socket goes around
  a VPN.
- `udp_links.blood` gives up to 8 busy peers a socket of their own on macOS, bound to our port and connected to the peer,
  since a `sendto` there costs several times the encryption. A link ends on an error, when the machine's network
  changes, after 10 idle seconds, and after a minute in any case.
- `wake.blood` sends the magic packet on the machine's LANs, remembers the names that people give to MAC addresses in `machines.json`, and
  has `vein wake`.
- `remembered.blood` keeps where members were last reached, in `places.json`.
- `blocked.blood` keeps the ranges that an administrator has blocked in `blocked.json`, and has `vein block`, `vein unblock` and `vein blocked`.
- `console_rights.blood` says what an admin of single networks may ask of the node, and cuts out of the answers what is about others. What it does not name is refused, so a new
  path of the API is closed to them until somebody opens it there.
- `tickets.blood` makes invites with a ticket, lists them, and says what came of one.
- `changes.blood` keeps the log of changes in `changes.json`, and the numbers of deleted networks, which are not given out again: what is different in a network after a request, and who asked, which the header `X-Vein-By`
  says. The console keeps one about its users in the same form.
- `newer.blood` remembers the signed list of the newest release, and has `vein newer` and `vein check`. The node loads nothing: the command does, with the `curl` of the system
  and without rights. [RELEASING.md](RELEASING.md#how-a-node-hears-of-it) says why, and has the list. `release_keys.blood` has the public keys, as `tools/release_keys.sh` put them there.
- `behind.blood` says which members of a hosted network have an older version than the others, from what they claim.
- `log.blood` adds the time to each line on macOS and Windows, and starts a new `vein.log` at 4 MB.
- `hearts.blood` looks up hearts, and seeds of arteries, by name, in a second copy of the program because the system resolver blocks. A name
  that does not resolve, or a heart that does not answer, is looked up again every 10 seconds.
- `tcp.blood` has the TCP connections of hearts and of nodes without UDP, and `sockname.blood` the names of a socket's
  ends. A heart listens on every address at once, on the port where the local API already has 127.0.0.1. Linux and macOS give a
  connection to the narrower listener. Windows does not allow this, so there each address gets a listener of its own.
- `mapper.blood` has the router map our port, one small step on each tick. `pcp.blood` and `upnp.blood` read and write the
  messages, `gateway.blood` finds the router, and `openings.blood` remembers what a router keeps forever.
- `conf.blood` reads `vein.conf`, and `interfaces.blood` knows which address is on which interface, and
  which IPv6 addresses last (section 3).
- `state.blood` keeps the state directory: mode 0700, locked by the running node, each file flushed and renamed
  into place. A damaged hosted network stops the start, because nobody else has a copy. A damaged joined one is
  skipped.
- `links.blood` gives each joined network an interface name, which it keeps until it is left.
- Windows: `tap_windows.blood` reads and writes the driver, `adapter_windows.blood` makes and removes adapters,
  `system_windows.blood` sets addresses, routes, names and the firewall, and `service_windows.blood` is the service. Each
  adapter is a device `ROOT\VEIN\NAME` with a GUID that starts with `5645494E`, "VEIN" in ASCII. Name server rules have such a
  GUID too, firewall rules are called `Vein ...`, and host routes around a tunnel have a metric that starts with 0x56. So
  uninstalling finds everything that is ours, also after a crash.

### Who else could change what the node runs and believes

The node runs as root or as the system. So before it uses its state directory, it checks who could have prepared it
(`node/system/guard.blood`), and refuses with a message that says what to do:

- one that belongs to another user, who could open it again at any time. On Windows the owner has to be the system or
  the administrators. C:\ProgramData lets every user make directories, so this is where somebody would try.
- one that others could write in and that is not empty, since the identity in it may be theirs. An empty one is made
  private. On Windows a new one is private from its first moment, and a link is refused.

`vein service install` also refuses a program or a state directory that somebody without full rights could replace, now
or by renaming a directory above it. On Windows nobody else may add files beside the program either, because Windows loads
libraries from there. The packages use `/usr/bin`, `/usr/local/bin` and `C:\Program Files\Vein`. On macOS it
is `/Library/Vein` with links in `/usr/local/bin`, since Homebrew for Intel gives that directory to a user.

Tools of the system are run from the system's directories only, whatever the `PATH` says.

## 8. House rules

- Read `share/skill/SKILL.md` in the directory of Blood's toolchain and its references before writing Blood.
- No trap may be reachable from untrusted bytes. Check lengths before indexing. Use wrapping or checked arithmetic on
  values an attacker controls.
- Hot paths (seal, open, frame parse, switch lookup, rule match) allocate nothing once warm. Prove it with a test.
- Compare secrets and tags in constant time, and wipe secrets when they retire.
- Comments are short, plain and about why. Every public item has a one-line `///` doc.
- Tests check behavior with exact expected values from a source outside the code (an RFC, a reference program, a naive model).
