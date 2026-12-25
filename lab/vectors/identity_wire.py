#!/usr/bin/env python3
"""Fixed vectors for core/identity, core/wire and core/netconf, written from docs/SPEC.md alone.

Hashes come from hashlib and curve operations from OpenSSL 3, so none of this shares code with
Blood. Prints core/vectors_tests.blood:

    docker exec -i vein-lab python3 - < lab/vectors/identity_wire.py > core/vectors_tests.blood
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


def endpoint(ip, port):
    return ip + struct.pack(">H", port)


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

    vectors = [
        ("X", heart.x), ("ED", heart.ed), ("ADDR", heart.addr), ("CARD", heart.card),
        ("PEER_KEYS", peer.keys), ("PEER_ADDR", peer.addr), ("PEER_CARD", peer.card),
        ("SIGNATURE", ed_sign(heart.seed, b"contextmessage")),
        ("MAC", mac(net, heart.addr)), ("PEER_MAC", mac(net, peer.addr)),
        ("V6", b"\xfd" + blake(b"vein v6 v1", net)[:5] + heart.addr),
        ("TAG", blake(b"vein tag v1", net)[:4]),
        ("HELLO", message(0x01, b"\x02\x02\x01", field(1, heart.card), field(2, txid), field(3, b""), field(9, b""), field(10, b""), field(11, b""), field(12, b""))),
        ("PROBE", message(0x02, txid)),
        ("PROBE_ACK", message(0x03, txid, v4)),
        ("WHOIS", message(0x04, peer.addr)),
        ("WHOIS_OK", message(0x05, field(1, peer.card))),
        ("RELAY", message(0x06, peer.addr, b"packet")),
        ("RELAYED", message(0x07, heart.addr, b"packet")),
        ("ENDPOINTS", message(0x08, b"\x02", v4, v6)),
        ("UNREACHABLE", message(0x09, peer.addr)),
        ("NET_HELLO", message(0x10, net, rev)),
        ("NET_HELLO_WITH", message(0x10, net, rev, field(4, b"anna-laptop"), field(5, b"macOS"), field(6, b"0.1.0"))),
        ("NET_STATUS", message(0x11, net, b"\x01", rev, struct.pack(">I", len(signed)), blake(signed))),
        ("NET_GET", message(0x12, net, rev, b"\x00\x02")),
        ("NET_CHUNK", message(0x13, net, rev, b"\x00\x02", b"chunk")),
        ("NET_REPORT", message(0x18, net, field(1, b"\x01\x02"))),
        ("FRAME", message(0x20, blake(b"vein tag v1", net)[:4], bytes(range(60)))),
        ("WAKE", message(0x23, net, txid, bytes.fromhex("021122334455"))),
        ("WAKE_OK", message(0x24, txid, b"\x00\x02")),
        ("FRAME_PART", message(0x21, blake(b"vein tag v1", net)[:4], struct.pack(">IBH", 7, 0, 61), bytes(range(31)))),
        ("FRAME_PART_2", message(0x21, blake(b"vein tag v1", net)[:4], struct.pack(">IBH", 7, 1, 61), bytes(range(31, 61)))),
        ("GROUPS", message(0x22, blake(b"vein tag v1", net)[:4], txid, struct.pack(">IB", 7, 0), bytes.fromhex("01005e0000fb3333000000fb"))),
        ("GROUPS_ALL", message(0x22, blake(b"vein tag v1", net)[:4], txid, struct.pack(">IB", 8, 1))),
        ("GROUPS_HEARD", message(0x22, blake(b"vein tag v1", net)[:4], txid, struct.pack(">IB", 7, 2))),
        ("CONFIG", signed), ("CONFIG_HASH", blake(signed)),
    ]
    print("/// Generated by lab/vectors/identity_wire.py with hashlib and OpenSSL. Do not edit.")
    print("namespace vein\n")
    print(f'priv const VEC_ADDR_TEXT: str = "{base32(heart.addr)}"')
    print(f'priv const VEC_NET_TEXT: str = "{base32(net)}"')
    print(f'priv const VEC_KEYS_TEXT: str = "{base32(heart.keys)}"')
    for key, value in vectors:
        print(f'priv const VEC_{key}: str = "{value.hex()}"')


main()
