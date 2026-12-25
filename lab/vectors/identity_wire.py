#!/usr/bin/env python3
"""Fixed vectors for core/identity, core/wire and core/netconf, written from docs/SPEC.md alone.

Hashes come from hashlib and curve operations from OpenSSL 3, so none of this shares code with
Blood. Prints core/sim/vectors_tests.blood:

    docker exec -i vein-lab python3 - < lab/vectors/identity_wire.py > core/sim/vectors_tests.blood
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


class Node:
    def __init__(self, secret):
        self.seed = secret[32:]
        self.x = public(X25519, secret[:32])
        self.ed = public(ED25519, self.seed)
        self.keys = self.x + self.ed
        self.addr = blake(b"vein addr v1", self.keys)[:10]
        self.card = self.keys + ed_sign(self.seed, b"vein card v1" + self.keys)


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
    """Config version 3: docs/SPEC.md, section 4."""

    def __init__(self, by, net):
        self.by = by
        self.start = b"\x03\x01" + net

    def charter(self, date, *fields):
        body = self.start + struct.pack(">Q", date) + b"".join(fields)
        return body + ed_sign(self.by.seed, b"vein charter v3" + body)

    def certificate(self, date, addr, *fields):
        body = self.start + addr + struct.pack(">Q", date) + b"".join(fields)
        return body + ed_sign(self.by.seed, b"vein member v3" + body)

    def head(self, revision, date, charter, certificates):
        certificates = sorted(certificates, key=lambda c: c[14:24])
        body = (self.start + struct.pack(">QQI", revision, date, len(certificates)) + blake(charter)
                + blake(*[blake(c) for c in certificates]))
        return body + ed_sign(self.by.seed, b"vein head v3" + body)

    def config(self, revision, date, charter, certificates):
        return self.head(revision, date, charter, certificates) + pieces(charter, certificates)


def pieces(charter, certificates, gone=()):
    entries = [(c[14:24], struct.pack(">H", len(c)) + c) for c in certificates] + [(a, bytes(2) + a) for a in gone]
    return (struct.pack(">I", len(charter)) + charter + struct.pack(">H", len(entries))
            + b"".join(e for _, e in sorted(entries)))


def rule(action, flags, ethertype=0, proto=0, src=bytes(17), dst=bytes(17), ports=(0, 65535, 0, 65535)):
    return struct.pack(">BBHB", action, flags, ethertype, proto) + src + dst + struct.pack(">4H", *ports)


def name(text):
    raw = text.encode()
    return bytes([len(raw)]) + raw


def main():
    heart = Node(bytes(range(64)))
    peer = Node(bytes(255 - i for i in range(64)))
    net = heart.addr + struct.pack(">H", 0x1234)
    mapped = bytes(10) + b"\xff\xff"
    v4 = endpoint(mapped + bytes([203, 0, 113, 7]), 51820)
    v6 = endpoint(bytes.fromhex("20010db8000000000000000000000001"), 443)
    txid = struct.pack(">Q", 0x0102030405060708)
    rev = struct.pack(">Q", 9)

    rules = [
        rule(1, 4 | 16, proto=6, dst=mapped + bytes([10, 7, 0, 0, 96 + 24]), ports=(0, 65535, 22, 80)),
        rule(0, 1 | 4 | 8, proto=6, src=bytes.fromhex("fd000000000000000000000000000000") + bytes([8])),
        rule(0, 2, ethertype=0x88CC),
        rule(1, 0),
    ]
    members = [
        heart.keys + struct.pack(">IB", 0x0A070001, 0) + name("controller"),
        peer.keys + struct.pack(">IB", 0x0A0700FE, 1) + name("caf\u00e9"),
    ]
    routes = [
        mapped + bytes([192, 168, 40, 0, 96 + 24, 1]) + mapped + bytes([10, 7, 0, 0xFE]),
        bytes.fromhex("fd42") + bytes(14) + bytes([32]) + bytes(17),
    ]
    dns = name("lab.example") + b"\x02" + mapped + bytes([10, 7, 0, 1]) + bytes.fromhex("fd42") + bytes(13) + b"\x35"
    body = (b"\x02" + net + rev + struct.pack(">QHIB", 1_700_000_000, 1320, 0x0A070000, 24) + name("lab net")
            + struct.pack(">H", len(rules)) + b"".join(rules) + struct.pack(">H", len(members)) + b"".join(members)
            + struct.pack(">H", len(routes)) + b"".join(routes) + dns + b"\x01")
    signed = body + ed_sign(heart.seed, b"vein net v1" + body)

    # The same network in version 3.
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
                field(0x8005, b"") if bridge else b"", more]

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
                         [boss, three.certificate(date + 60, peer.addr, *member(peer, "caf\u00e9", 0x0A0700FE, True), field(0x8007, struct.pack(">Q", date + 86_400)))])
    # What a later version could write. 0x7fff is a field that may be skipped, and 0xffff one that may not.
    skip, must = field(0x7FFF, b"later"), field(0xFFFF, b"")
    plain = settings[:3] + [skip] + settings[3:]
    named = member(peer, "caf\u00e9", 0x0A0700FE, True)
    skippable = three.config(9, date, three.charter(date, *plain),
                             [boss, three.certificate(date, peer.addr, named[0], skip, *named[1:])])
    new_charter = three.config(9, date, three.charter(date, *settings, must), [boss, cafe])
    sealed = three.config(9, date, three.charter(date, *settings, field(0x8008, b"")), [boss, cafe])
    new_member = three.config(9, date, charter, [boss, three.certificate(date, peer.addr, *named, must)])
    # Its keys are of a kind that nobody knows, so only the address says who it is.
    other_keys = three.config(9, date, charter, [boss, three.certificate(date, peer.addr, field(0x8004, struct.pack(">I", 0x0A0700FE)), must)])
    new_rule = three.config(9, date, three.charter(date, *settings[:-1], field(0x8007, rule3(0, field(99, b"\x00\x01")) + rules3)), [boss, cafe])
    new_action = three.config(9, date, three.charter(date, *settings[:-1], field(0x8007, rule3(2, tcp) + rules3)), [boss, cafe])
    # One seed names the handover key, and another one that of the handover after it.
    owner, later = bytes([7] * 32), bytes([8] * 32)
    keyed = three.config(9, date, three.charter(date, *settings[:3], field(10, struct.pack(">I", 1) + public(ED25519, owner)), *settings[3:]), [boss, cafe])
    said = b"\x01" + net + struct.pack(">I", 3) + public(ED25519, owner) + heart.keys + public(ED25519, later)
    handover = said + ed_sign(owner, b"vein handover v1" + said)

    asking = three.config(9, date, three.charter(date, *settings[:3], field(11, b""), *settings[3:]), [boss, cafe])
    limited = three.config(9, date, three.charter(date, *settings, field(0x800C, struct.pack(">I", 48))), [boss, cafe])
    # Three members: directly in 23.4 ms, with 2 of 64 lost, through a heart because both routers change ports, and not at all.
    links = (b"\x00\x05" + peer.addr + b"\x00" + struct.pack(">HBB", 234, 64, 2) + heart.addr + b"\x0b" + struct.pack(">HBB", 871, 0, 0)
             + bytes(range(10)) + b"\x80" + bytes(4))
    # Two groups, the peer in both, and a rule from one of them to members in none.
    groups = field(9, struct.pack(">HB", 1, 7) + b"laptops" + struct.pack(">HB", 300, 3) + b"nas")
    grouped = three.config(9, date, three.charter(date, *settings[:3], groups, *settings[3:-1], field(0x8007, rule3(1, tcp, field(8, b"\x01\x2c"), field(9, b"\x00\x00")))),
                           [boss, three.certificate(date, peer.addr, *member(peer, "caf\u00e9", 0x0A0700FE, True, field(0x8006, struct.pack(">HH", 1, 300))))])

    knows = known([0x8004, 0x8005, 0x8006, 0x8007, 0x8008, 0x800C], [0x8002, 0x8003, 0x8004, 0x8005, 0x8006, 0x8007], range(1, 10), [0, 1])
    # The second key exchange, with bytes in place of a real public key and ciphertext: here only what is done with them counts.
    ek, ct = bytes(i % 251 for i in range(1184)), bytes(i % 241 for i in range(1088))
    seal = blake(b"vein exchange v1", b"\x01", txid, bytes(range(32)), heart.x, peer.x, blake(ek, ct))
    vectors = [
        ("X", heart.x), ("ED", heart.ed), ("ADDR", heart.addr), ("CARD", heart.card),
        ("PEER_KEYS", peer.keys), ("PEER_ADDR", peer.addr), ("PEER_CARD", peer.card),
        ("SIGNATURE", ed_sign(heart.seed, b"contextmessage")),
        ("MAC", mac(net, heart.addr)), ("PEER_MAC", mac(net, peer.addr)),
        ("V6", b"\xfd" + blake(b"vein v6 v1", net)[:5] + heart.addr),
        ("TAG", blake(b"vein tag v1", net)[:4]),
        ("HELLO", message(0x01, b"\x02\x02\x01", field(1, heart.card), field(2, txid), field(3, b""), field(9, b""), field(10, b""), field(11, b""), field(12, b""),
                          field(14, b"\x01"), field(15, b""), field(17, b""))),
        ("PROBE", message(0x02, txid)),
        ("PROBE_ACK", message(0x03, txid, v4)),
        ("WHOIS", message(0x04, peer.addr)),
        ("WHOIS_OK", message(0x05, field(1, peer.card))),
        ("RELAY", message(0x06, peer.addr, b"packet")),
        ("RELAYED", message(0x07, heart.addr, b"packet")),
        ("ENDPOINTS", message(0x08, b"\x02", v4, v6)),
        ("UNREACHABLE", message(0x09, peer.addr)),
        ("OFFER", message(0x0D, b"\x01", txid, ek)),
        ("ANSWER", message(0x0E, b"\x01", txid, ct)),
        ("SEAL_KEY", seal), ("SEAL_ID", struct.pack(">H", 1 + struct.unpack(">H", blake(b"vein exchange id v1", seal)[:2])[0] % 1023)),
        ("NET_HELLO", message(0x10, net, rev)),
        ("NET_HELLO_WITH", message(0x10, net, rev, field(4, b"anna-laptop"), field(5, b"macOS"), field(6, b"0.1.0"),
                                   field(13, knows))),
        ("NET_STATUS", message(0x11, net, b"\x01", bytes(44))),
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
        ("OLD_CONFIG", signed), ("CONFIG", config),
        ("RENAMED", renamed), ("RENAMED_NEWS", pieces(b"", [nas])), ("WITHOUT", without), ("WITHOUT_NEWS", pieces(b"", [], [peer.addr])),
        ("SKIPPABLE", skippable), ("NEW_CHARTER", new_charter), ("NEW_MEMBER", new_member), ("OTHER_KEYS", other_keys), ("ASKING", asking), ("SEALED", sealed), ("LIMITED", limited),
        ("NEW_RULE", new_rule), ("NEW_ACTION", new_action), ("GROUPED", grouped),
        ("KEYED", keyed), ("HANDOVER", handover), ("UNTIL", until),
    ]
    print("/// Generated by lab/vectors/identity_wire.py with hashlib and OpenSSL. Do not edit.")
    print("namespace vein\n")
    print(f'priv const VEC_ADDR_TEXT: str = "{base32(heart.addr)}"')
    print(f'priv const VEC_NET_TEXT: str = "{base32(net)}"')
    print(f'priv const VEC_KEYS_TEXT: str = "{base32(heart.keys)}"')
    for key, value in vectors:
        print(f'priv const VEC_{key}: str = "{value.hex()}"')


main()
