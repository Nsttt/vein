#!/usr/bin/env python3
"""Fixed vectors for core/identity, core/wire and core/netconf, written from docs/SPEC.md alone.

Hashes come from hashlib, and curve operations, ML-KEM and SLH-DSA from OpenSSL 3.5 or later, so none of this shares code with
Blood. Prints core/sim/vectors_tests.blood:

    python3 lab/vectors/identity_wire.py > core/sim/vectors_tests.blood

The lasting signature of a config has 17,152 bytes, so configs are written down without it, and the SHA-256 of one of them beside it.
"""

import hashlib
import os
import struct
import subprocess
import tempfile

ED25519 = bytes.fromhex("302e020100300506032b657004220420")
X25519 = bytes.fromhex("302e020100300506032b656e04220420")


def openssl(*args, files):
    with tempfile.TemporaryDirectory() as d:
        for name, data in files.items():
            with open(os.path.join(d, name), "wb") as f:
                f.write(data)
        return subprocess.run(["openssl", *args], cwd=d, check=True, capture_output=True).stdout


def public(prefix, secret):
    der = openssl("pkey", "-inform", "DER", "-in", "k", "-pubout", "-outform", "DER", files={"k": prefix + secret})
    return der[-32:]


def ed_sign(seed, message):
    return openssl("pkeyutl", "-sign", "-inkey", "k", "-keyform", "DER", "-rawin", "-in", "m",
                   files={"k": ED25519 + seed, "m": message})


def blake(*parts):
    return hashlib.blake2s(b"".join(parts)).digest()


def base32(data):
    bits = "".join(f"{b:08b}" for b in data)
    bits += "0" * (-len(bits) % 5)
    return "".join("0123456789abcdefghjkmnpqrstvwxyz"[int(bits[i:i + 5], 2)] for i in range(0, len(bits), 5))


def derived(what, secret):
    return blake(b"vein derive v1", what, secret)


def generated(algorithm, seed, size):
    # The private key in DER, and the public one, which is the end of its DER.
    key = openssl("genpkey", "-algorithm", algorithm, "-pkeyopt", f"hexseed:{seed.hex()}", "-outform", "DER", files={})
    return key, openssl("pkey", "-inform", "DER", "-in", "k", "-pubout", "-outform", "DER", files={"k": key})[-size:]


def slh_sign(key, context, message):
    # The random bytes are zeros.
    return openssl("pkeyutl", "-sign", "-inkey", "k", "-keyform", "DER", "-in", "m", "-pkeyopt", f"hextest-entropy:{bytes(16).hex()}",
                   "-pkeyopt", f"hexcontext-string:{context.hex()}", files={"k": key, "m": message})


class Node:
    def __init__(self, secret):
        self.seed, lasting = secret[32:64], secret[64:]
        self.x = public(X25519, secret[:32])
        self.ed = public(ED25519, self.seed)
        self.slh_key, self.slh = generated("SLH-DSA-SHA2-128f", (derived(b"node slh-dsa 1", lasting) + derived(b"node slh-dsa 2", lasting))[:48], 32)
        kem = generated("ML-KEM-768", derived(b"node ml-kem 1", lasting) + derived(b"node ml-kem 2", lasting), 1184)[1]
        self.kem = blake(b"vein kem v1", kem)
        self.keys = self.x + self.ed + blake(b"vein lasting v1", self.slh, self.kem)
        self.addr = blake(b"vein addr v2", self.keys)[:10]
        shown = self.x + self.ed + self.slh + self.kem
        self.card = shown + ed_sign(self.seed, b"vein card v2" + shown)

    def lasting(self, context, message):
        return self.slh + self.kem + slh_sign(self.slh_key, context, message)


class HandKey:
    # A key in a file, such as handover.json.
    def __init__(self, secret):
        self.seed = derived(b"hand ed25519", secret)
        self.ed = public(ED25519, self.seed)
        self.slh_key, self.slh = generated("SLH-DSA-SHA2-128s", (derived(b"hand slh-dsa 1", secret) + derived(b"hand slh-dsa 2", secret))[:48], 32)
        self.public = blake(b"vein signer v1", self.ed, self.slh)

    def sign(self, context, message):
        return self.ed + self.slh + ed_sign(self.seed, context + message) + slh_sign(self.slh_key, context, message)


def mac(net, addr):
    h = bytearray(blake(b"vein mac v1", net, addr)[:6])
    h[0] = h[0] & ~1 | 2
    return bytes(h)


def message(kind, *parts):
    body = b"".join(parts)
    m = struct.pack(">BBH", kind, 0, len(body)) + body
    return m + bytes(-len(m) % 16)


def field(kind, value):
    return struct.pack(">HH", kind, len(value)) + value


def known(*lists):
    return b"".join(bytes([len(kinds)]) + b"".join(struct.pack(">H", k) for k in kinds) for kinds in lists)


def endpoint(ip, port):
    return ip + struct.pack(">H", port)


def rule3(action, *fields):
    body = bytes([action]) + b"".join(fields)
    return struct.pack(">H", len(body)) + body


class Network:
    """Config version 5: docs/SPEC.md, section 4."""

    def __init__(self, by, net):
        self.by = by
        self.start = b"\x05\x01" + net

    def charter(self, date, *fields):
        return self.start + struct.pack(">Q", date) + b"".join(fields)

    def certificate(self, date, addr, *fields):
        return self.start + addr + struct.pack(">Q", date) + b"".join(fields)

    def head(self, revision, date, charter, certificates):
        certificates = sorted(certificates, key=lambda c: c[14:24])
        body = (self.start + struct.pack(">QQI", revision, date, len(certificates)) + blake(charter)
                + blake(*[blake(c) for c in certificates]))
        return body + ed_sign(self.by.seed, b"vein head v5" + body)

    def config(self, revision, date, charter, certificates):
        return self.head(revision, date, charter, certificates) + pieces(charter, certificates)

    def hidden(self, revision, date, charter, certificates, sees):
        """The whole list, the part of each member by address, and what everybody may have, for a network that hides its members.
        `sees` has the addresses that each one sees, with its own if it sees others like itself."""
        certificates = {c[14:24]: c for c in certificates}
        salts = {a: hashlib.sha256(b"salt" + a).digest()[:16] for a in [bytes(10), *certificates]}

        def listed(addresses):
            return blake(*[blake(certificates[a]) for a in sorted(addresses)])

        def leaf(kind, addr, own, addresses):
            return blake(b"\0", bytes([kind]), addr, salts[addr], own, listed(addresses))

        kinds = {a: 2 if a in sees[a] else 3 for a in certificates}
        leaves = {a: leaf(kinds[a], a, blake(certificates[a]), sees[a]) for a in certificates}
        leaves[bytes(10)] = leaf(1, bytes(10), bytes(32), certificates)
        level, levels = sorted(leaves.values()), []
        while len(level) > 1:
            levels.append(level)
            level = [blake(b"\1", *level[i:i + 2]) if i + 1 < len(level) else level[i] for i in range(0, len(level), 2)]
        body = self.start + struct.pack(">QQI", revision, date, 0) + blake(charter) + level[0]
        head = body + ed_sign(self.by.seed, b"vein head v5" + body)

        def proof(kind, addr):
            at, steps, sides = levels[0].index(leaves[addr]), [], 0
            for row in levels:
                if at ^ 1 < len(row):
                    sides |= (at & 1) << len(steps)
                    steps.append(row[at ^ 1])
                at //= 2
            return bytes([kind]) + addr + salts[addr] + struct.pack(">BI", len(steps), sides) + b"".join(steps)

        parts = {a: head + pieces(charter, [certificates[b] for b in {a, *sees[a]}]) + proof(kinds[a], a) for a in certificates}
        return head + pieces(charter, certificates.values()) + proof(1, bytes(10)), parts, head + pieces(charter, []) + b"\0"


def pieces(charter, certificates, gone=()):
    entries = [(c[14:24], struct.pack(">H", len(c)) + c) for c in certificates] + [(a, bytes(2) + a) for a in gone]
    return (struct.pack(">I", len(charter)) + charter + struct.pack(">H", len(entries))
            + b"".join(e for _, e in sorted(entries)))


def vessel_of(by, after):
    # An artery with two hearts, the first at two places.
    places = [endpoint(bytes(10) + b"\xff\xff" + bytes([198, 51, 100, 1]), 9797), endpoint(bytes.fromhex("20010db8000000000000000000000007"), 443)]
    hearts = [(b"\x11" * 32 + b"\x12" * 32 + b"\x13" * 32, places), (b"\x21" * 32 + b"\x22" * 32 + b"\x23" * 32, [endpoint(bytes(10) + b"\xff\xff\x7f\0\0\1", 1)])]
    body = (b"\x02\x7f" + bytes(range(1, 11)) + struct.pack(">Q", 1_797_897_600_000) + by.public + after.public + bytes([len(hearts)])
            + b"".join(key + bytes([len(at)]) + b"".join(at) for key, at in hearts))
    return body + by.sign(b"vein vessel v2", body)


def name(text):
    raw = text.encode()
    return bytes([len(raw)]) + raw


def main():
    heart = Node(bytes(range(96)))
    peer = Node(bytes(254 - i for i in range(96)))
    net = heart.addr + struct.pack(">H", 0x1234)
    mapped = bytes(10) + b"\xff\xff"
    v4 = endpoint(mapped + bytes([203, 0, 113, 7]), 51820)
    v6 = endpoint(bytes.fromhex("20010db8000000000000000000000001"), 443)
    txid = struct.pack(">Q", 0x0102030405060708)
    rev = struct.pack(">Q", 9)

    routes = [
        mapped + bytes([192, 168, 40, 0, 96 + 24, 1]) + mapped + bytes([10, 7, 0, 0xFE]),
        bytes.fromhex("fd42") + bytes(14) + bytes([32]) + bytes(17),
    ]
    dns = name("lab.example") + b"\x02" + mapped + bytes([10, 7, 0, 1]) + bytes.fromhex("fd42") + bytes(13) + b"\x35"
    date = 1_700_000_000
    tcp = field(3, b"\x06")
    rules3 = (rule3(1, tcp, field(5, mapped + bytes([10, 7, 0, 0, 96 + 24])), field(7, struct.pack(">HH", 22, 80)))
              + rule3(0, field(1, b""), tcp, field(4, b"\xfd" + bytes(15) + b"\x08"))
              + rule3(0, field(2, b"\x88\xcc"))
              + rule3(1))
    settings = [field(1, b"lab net"), field(2, b"".join(routes)), field(3, dns[:12] + dns[13:]), field(0x8004, struct.pack(">H", 1320)),
                field(0x8005, struct.pack(">IB", 0x0A070000, 24)), field(0x8006, b""), field(0x8007, rules3)]

    def member(who, called, v4, bridge=False, more=b""):
        return [field(1, called.encode()), field(0x8002, who.x), field(0x8003, who.ed), field(0x8004, struct.pack(">I", v4)),
                field(0x8005, b"") if bridge else b"", more, field(0x8008, who.keys[64:])]

    three = Network(heart, net)
    charter = three.charter(date, *settings)
    boss = three.certificate(date, heart.addr, *member(heart, "controller", 0x0A070001))
    cafe = three.certificate(date, peer.addr, *member(peer, "caf\u00e9", 0x0A0700FE, True))
    config = three.config(9, date, charter, [cafe, boss])
    # A minute later the peer has another name, and then it is gone.
    nas = three.certificate(date + 60, peer.addr, *member(peer, "nas", 0x0A0700FE, True))
    renamed = three.config(10, date + 60, charter, [boss, nas])
    without = three.config(11, date + 120, charter, [boss])
    # The peer is a member for a day more, and somebody wrote that down after its bridge.
    until = three.config(10, date + 60, charter,
                         [boss, three.certificate(date + 60, peer.addr, *member(peer, "caf\u00e9", 0x0A0700FE, True, field(0x8007, struct.pack(">Q", date + 86_400))))])
    # What a later version could write. 0x7fff is a field that may be skipped, and 0xffff one that may not.
    skip, must = field(0x7FFF, b"later"), field(0xFFFF, b"")
    plain = settings[:3] + [skip] + settings[3:]
    named = member(peer, "caf\u00e9", 0x0A0700FE, True)
    skippable = three.config(9, date, three.charter(date, *plain),
                             [boss, three.certificate(date, peer.addr, named[0], skip, *named[1:])])
    new_charter = three.config(9, date, three.charter(date, *settings, must), [boss, cafe])
    new_member = three.config(9, date, charter, [boss, three.certificate(date, peer.addr, *named, must)])
    # Its keys are of a kind that nobody knows, so only the address says who it is.
    other_keys = three.config(9, date, charter, [boss, three.certificate(date, peer.addr, field(0x8004, struct.pack(">I", 0x0A0700FE)), must)])
    new_rule = three.config(9, date, three.charter(date, *settings[:-1], field(0x8007, rule3(0, field(99, b"\x00\x01")) + rules3)), [boss, cafe])
    new_action = three.config(9, date, three.charter(date, *settings[:-1], field(0x8007, rule3(2, tcp) + rules3)), [boss, cafe])
    # One seed names the handover key, and another one that of the handover after it.
    owner, later = HandKey(bytes([7] * 32)), HandKey(bytes([8] * 32))
    keyed = three.config(9, date, three.charter(date, *settings[:3], field(10, struct.pack(">I", 1) + owner.public), *settings[3:]), [boss, cafe])
    said = b"\x02" + net + struct.pack(">I", 3) + owner.public + heart.keys + later.public
    handover = said + owner.sign(b"vein handover v2", said)
    vessel = vessel_of(HandKey(bytes([3] * 32)), HandKey(bytes([4] * 32)))
    whole = message(0x17, net, struct.pack(">I", 3), handover)[:4 + 16 + len(handover)]

    asking = three.config(9, date, three.charter(date, *settings[:3], field(11, b""), *settings[3:]), [boss, cafe])
    limited = three.config(9, date, three.charter(date, *settings, field(0x800C, struct.pack(">I", 48))), [boss, cafe])
    # Three members: directly in 23.4 ms, with 2 of 64 lost, through a heart because both routers change ports, and not at all.
    links = (b"\x00\x05" + peer.addr + b"\x00" + struct.pack(">HBB", 234, 64, 2) + heart.addr + b"\x0b" + struct.pack(">HBB", 871, 0, 0)
             + bytes(range(10)) + b"\x80" + bytes(4))
    # Two groups, the peer in both, and a rule from one of them to members in none.
    groups = field(9, struct.pack(">HB", 1, 7) + b"laptops" + struct.pack(">HB", 300, 3) + b"nas")
    grouped = three.config(9, date, three.charter(date, *settings[:3], groups, *settings[3:-1], field(0x8007, rule3(1, tcp, field(8, b"\x01\x2c"), field(9, b"\x00\x00")))),
                           [boss, three.certificate(date, peer.addr, *member(peer, "caf\u00e9", 0x0A0700FE, True, field(0x8006, struct.pack(">HH", 1, 300))))])

    # The same network, hiding its members, with a third one. The controller sees both others and may take over from itself, and those two see only the controller.
    third = Node(bytes(3 * i & 255 for i in range(96)))
    secret = three.charter(date, *settings, field(0x800D, b""), field(0x800E, bytes([1] * 16) + bytes([2] * 16)), field(0x800F, struct.pack(">Q", 8)))
    boss_too = three.certificate(date, heart.addr, *member(heart, "controller", 0x0A070001), field(0x8009, bytes([3] * 16)))
    boss_too = boss_too.replace(field(1, b"controller"), field(1, b"controller") + field(10, b""))
    hidden = [boss_too] + [three.certificate(date, who.addr, *member(who, called, v4), field(0x8009, bytes([number] * 16)))
                           for who, called, v4, number in [(peer, "caf\u00e9", 0x0A0700FE, 4), (third, "phone", 0x0A070003, 5)]]
    hidden_all, hidden_parts, hidden_news = three.hidden(9, date, secret, hidden, {heart.addr: [peer.addr, third.addr], peer.addr: [heart.addr], third.addr: [heart.addr]})

    knows = known([0x8004, 0x8005, 0x8006, 0x8007, 0x800C, 0x800D, 0x800E, 0x800F], [0x8002, 0x8003, 0x8004, 0x8005, 0x8006, 0x8007, 0x8008, 0x8009], range(1, 10),
                  [0, 1])
    # The second key exchange, with bytes in place of real public keys and ciphertexts: here only what is done with them counts.
    offer, answer = bytes(i % 251 for i in range(1184 + 1088)), bytes(i % 241 for i in range(2 * 1088))
    seal = blake(b"vein exchange v2", b"\x01", txid, bytes(range(96)), heart.keys, peer.keys, blake(offer, answer))
    vectors = [
        ("X", heart.x), ("ED", heart.ed), ("ADDR", heart.addr), ("CARD", heart.card),
        ("PEER_KEYS", peer.keys), ("PEER_ADDR", peer.addr), ("PEER_CARD", peer.card),
        ("SIGNATURE", ed_sign(heart.seed, b"contextmessage")),
        ("MAC", mac(net, heart.addr)), ("PEER_MAC", mac(net, peer.addr)),
        ("V6", b"\xfd" + blake(b"vein v6 v1", net)[:5] + heart.addr),
        ("TAG", blake(b"vein tag v1", net)[:4]),
        ("HELLO", message(0x01, b"\x05\x05\x01", field(1, heart.card), field(2, txid), field(14, b"\x01"))),
        ("PROBE", message(0x02, txid)),
        ("PROBE_ACK", message(0x03, txid, v4)),
        ("WHOIS", message(0x04, peer.addr)),
        ("WHOIS_OK", message(0x05, field(1, peer.card))),
        ("RELAY", message(0x06, peer.addr, b"packet")),
        ("RELAYED", message(0x07, heart.addr, b"packet")),
        ("ENDPOINTS", message(0x08, b"\x02", v4, v6)),
        ("UNREACHABLE", message(0x09, peer.addr)),
        ("OFFER", message(0x0D, b"\x01", txid, offer)),
        ("ANSWER", message(0x0E, b"\x01", txid, answer)),
        ("KEY", message(0x0F, offer[:1184])), ("KEY_ASK", message(0x0F)),
        ("LONG", message(0x12, blake(whole)[:4], struct.pack(">HB", len(whole), 7), whole[7 * 1144:])),
        ("SEAL_KEY", seal), ("SEAL_ID", struct.pack(">H", 1 + struct.unpack(">H", blake(b"vein exchange id v1", seal)[:2])[0] % 1023)),
        ("NET_HELLO", message(0x10, net, rev, field(4, b"anna-laptop"), field(5, b"macOS"), field(6, b"0.1.0"), field(13, knows))),
        ("NET_STATUS", message(0x11, net, b"\x01")),
        ("NET_HEAD", message(0x14, config[:162])),
        ("NET_FETCH", message(0x15, net, rev, txid, b"\x00\x02")),
        ("NET_PART", message(0x16, net, rev, txid, struct.pack(">I", 2053), b"\x00\x02", b"chunk")),
        ("MSG_HANDOVER", message(0x17, net, struct.pack(">I", 3), handover)),
        ("NET_REPORT", message(0x18, net, field(1, b"\x01\x02"))),
        ("NET_ASK", message(0x1A, net, struct.pack(">I", 3), rev)),
        ("NET_NEWS", message(0x1B, struct.pack(">I", 3), config[:162])),
        ("LINKS_REPORT", message(0x18, net, field(2, links))),
        ("NET_HELLO_TICKET", message(0x10, net, rev, field(4, b"anna-laptop"), field(5, b"macOS"), field(6, b"0.1.0"), field(13, knows),
                                     field(16, bytes(range(16))))),
        ("NET_TICKET", message(0x19, net, blake(b"vein ticket v1", net, bytes(range(16))), b"\x01")),
        ("FRAME", message(0x20, blake(b"vein tag v1", net)[:4], bytes(range(60)))),
        ("WAKE", message(0x23, net, txid, bytes.fromhex("021122334455"))),
        ("WAKE_OK", message(0x24, txid, b"\x00\x02")),
        ("FRAME_PART", message(0x21, blake(b"vein tag v1", net)[:4], struct.pack(">IBH", 7, 0, 61), bytes(range(31)))),
        ("FRAME_PART_2", message(0x21, blake(b"vein tag v1", net)[:4], struct.pack(">IBH", 7, 1, 61), bytes(range(31, 61)))),
        ("GROUPS", message(0x22, blake(b"vein tag v1", net)[:4], txid, struct.pack(">IB", 7, 0), bytes.fromhex("01005e0000fb3333000000fb"))),
        ("GROUPS_ALL", message(0x22, blake(b"vein tag v1", net)[:4], txid, struct.pack(">IB", 8, 1))),
        ("GROUPS_HEARD", message(0x22, blake(b"vein tag v1", net)[:4], txid, struct.pack(">IB", 7, 2))),
        ("CONFIG", config), ("CONFIG_LASTING", hashlib.sha256(heart.lasting(b"vein head v5", config[:162])).digest()),
        ("RENAMED", renamed), ("RENAMED_NEWS", pieces(b"", [nas])), ("WITHOUT", without), ("WITHOUT_NEWS", pieces(b"", [], [peer.addr])),
        ("SKIPPABLE", skippable), ("NEW_CHARTER", new_charter), ("NEW_MEMBER", new_member), ("OTHER_KEYS", other_keys), ("ASKING", asking), ("LIMITED", limited),
        ("NEW_RULE", new_rule), ("NEW_ACTION", new_action), ("GROUPED", grouped),
        ("KEYED", keyed), ("HANDOVER", handover), ("VESSEL", vessel), ("UNTIL", until),
        ("THIRD_ADDR", third.addr), ("HIDDEN_ALL", hidden_all), ("HIDDEN_PART", hidden_parts[peer.addr]), ("HIDDEN_CONTROLLER", hidden_parts[heart.addr]),
        ("HIDDEN_NEWS", hidden_news),
    ]
    print("/// Generated by lab/vectors/identity_wire.py with hashlib and OpenSSL. Do not edit.")
    print("namespace vein\n")
    print(f'priv const VEC_ADDR_TEXT: str = "{base32(heart.addr)}"')
    print(f'priv const VEC_NET_TEXT: str = "{base32(net)}"')
    print(f'priv const VEC_KEYS_TEXT: str = "{base32(heart.keys)}"')
    for key, value in vectors:
        print(f'priv const VEC_{key}: str = "{value.hex()}"')


main()
