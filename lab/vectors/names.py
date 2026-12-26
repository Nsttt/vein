#!/usr/bin/env python3
"""Questions to a node about names, and its answers, for core/switch/names_tests.blood.

Written from docs/SPEC.md, RFC 1035, RFC 6891 and RFC 4861, with nothing but hashlib. Member n is as in core/switch/l2_tests.blood: X25519 key
[n; 32], Ed25519 key [128 + n; 32], zeros for the lasting keys, IPv4 address 10.0.0.n, on network 1 of controller [7; 10], and it is called "m<n>".

    python3 lab/vectors/names.py
"""

import hashlib
import ipaddress
import struct

NET = bytes([7] * 10) + b"\0\1"
SERVER = bytes(9) + b"\x53"
A, AAAA, MX, ANY = 1, 28, 15, 255


def blake(*parts):
    return hashlib.blake2s(b"".join(parts)).digest()


def addr(n):
    return blake(b"vein addr v2", bytes([n] * 32), bytes([128 + n] * 32), bytes(32))[:10]


def mac(a):
    m = bytearray(blake(b"vein mac v1", NET, a)[:6])
    m[0] = m[0] & 0xFE | 2
    return bytes(m)


def v6(a):
    return b"\xfd" + blake(b"vein v6 v1", NET)[:5] + a


def checksum(proto, src, dst, body):
    data = src + dst + struct.pack(">II", len(body), proto) + body + b"\0" * (len(body) % 2)
    s = sum(struct.unpack(f">{len(data) // 2}H", data))
    while s >> 16:
        s = (s & 0xFFFF) + (s >> 16)
    return ~s & 0xFFFF


def packet(to, frm, src, dst, proto, hops, body, at):
    body = body[:at] + struct.pack(">H", checksum(proto, src, dst, body) or 0xFFFF) + body[at + 2:]
    return to + frm + b"\x86\xdd" + struct.pack(">IHBB", 6 << 28, len(body), proto, hops) + src + dst + body


def udp(sport, dport, data):
    return struct.pack(">HHHH", sport, dport, 8 + len(data), 0) + data


def name(text):
    return b"".join(bytes([len(x)]) + x.encode() for x in text.split(".")) + b"\0"


EDNS = b"\0" + struct.pack(">HHIH", 41, 1232, 0, 0)


def ask(text, kind, extra=b""):
    return struct.pack(">HHHHHH", 0xBEEF, 0x0100, 1, 0, 0, 1 if extra else 0) + name(text) + struct.pack(">HH", kind, 1) + extra


def answer(text, kind, code, records, extra=b""):
    head = struct.pack(">HHHHHH", 0xBEEF, 0x8580 | code, 1, len(records), 0, 1 if extra else 0)
    body = b"".join(struct.pack(">HHHIH", 0xC00C, k, 1, 10, len(d)) + d for k, d in records)
    return head + name(text) + struct.pack(">HH", kind, 1) + body + extra


def pair(label, text, kind, code, records, extra=b""):
    me, there = addr(1), v6(SERVER)
    q = packet(mac(SERVER), mac(me), v6(me), there, 17, 64, udp(40000, 53, ask(text, kind, extra)), 6)
    r = packet(mac(me), mac(SERVER), there, v6(me), 17, 64, udp(53, 40000, answer(text, kind, code, records, extra)), 6)
    print(f'priv const {label}_ASK: str = "{q.hex()}"\npriv const {label}_ANSWER: str = "{r.hex()}"')


v4 = lambda n: bytes([10, 0, 0, n])
pair("A", "m2.home.internal", A, 0, [(A, v4(2))])
pair("AAAA", "M2.Home.INTERNAL", AAAA, 0, [(AAAA, v6(addr(2)))], EDNS)
pair("ANY", "m3.home.internal", ANY, 0, [(A, v4(3)), (AAAA, v6(addr(3)))])
pair("MX", "m2.home.internal", MX, 0, [])
pair("APEX", "home.internal", A, 0, [])
pair("NOBODY", "m9.home.internal", A, 3, [], EDNS)
pair("DEEPER", "x.m2.home.internal", A, 3, [])
pair("ELSEWHERE", "m2.home.example", A, 5, [])

me, there = addr(1), v6(SERVER)
group = b"\xff\x02" + bytes(9) + b"\1\xff" + there[13:]
ns = b"\x87\0\0\0" + bytes(4) + there + b"\1\1" + mac(me)
na = b"\x88\0\0\0" + b"\x60\0\0\0" + there + b"\2\1" + mac(SERVER)
print(f'priv const SERVER_NS: str = "{packet(bytes([0x33, 0x33]) + group[12:], mac(me), v6(me), group, 58, 255, ns, 2).hex()}"')
print(f'priv const SERVER_NA: str = "{packet(mac(me), mac(SERVER), there, v6(me), 58, 255, na, 2).hex()}"')
print(f"// The name server is at {ipaddress.ip_address(there)}.")
