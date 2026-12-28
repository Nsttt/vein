#!/usr/bin/env python3
"""Questions to a node about names, and its answers, for core/switch/names_tests.blood.

Written from docs/SPEC.md, RFC 1035 and RFC 6891, and shares no code with Blood. Member n and the messages between neighbours are those of
l2_vectors.py, on network 1 of controller [7; 10], and it is called "m<n>".

    python3 lab/vectors/names.py
"""

import ipaddress
import struct

from l2_vectors import PREFIX, Member, checksum, icmp6, mac, solicit

SERVER = bytes(9) + b"\x53"
SERVER_MAC, SERVER_V6 = mac(SERVER), PREFIX + SERVER
ME = Member(1)
A, AAAA, MX, ANY = 1, 28, 15, 255


def packet(to, sender, src, dst, sport, dport, data):
    """A UDP packet over IPv6. A checksum of zero is sent as 0xFFFF."""
    head = struct.pack(">HHH", sport, dport, 8 + len(data))
    pseudo = src + dst + struct.pack(">II", 8 + len(data), 17)
    body = head + struct.pack(">H", checksum(pseudo + head + b"\0\0" + data) or 0xFFFF) + data
    return to + sender + struct.pack(">HIHBB", 0x86DD, 0x60000000, len(body), 17, 64) + src + dst + body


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
    q = packet(SERVER_MAC, ME.mac, ME.v6, SERVER_V6, 40000, 53, ask(text, kind, extra))
    r = packet(ME.mac, SERVER_MAC, SERVER_V6, ME.v6, 53, 40000, answer(text, kind, code, records, extra))
    print(f'priv const {label}_ASK: str = "{q.hex()}"\npriv const {label}_ANSWER: str = "{r.hex()}"')


pair("A", "m2.home.internal", A, 0, [(A, Member(2).v4)])
pair("AAAA", "M2.Home.INTERNAL", AAAA, 0, [(AAAA, Member(2).v6)], EDNS)
pair("ANY", "m3.home.internal", ANY, 0, [(A, Member(3).v4), (AAAA, Member(3).v6)])
pair("MX", "m2.home.internal", MX, 0, [])
pair("APEX", "home.internal", A, 0, [])
pair("NOBODY", "m9.home.internal", A, 3, [], EDNS)
pair("DEEPER", "x.m2.home.internal", A, 3, [])
pair("ELSEWHERE", "m2.home.example", A, 5, [])

ns = solicit(ME.mac, ME.v6, SERVER_V6, b"\1\1" + ME.mac)
na = icmp6(ME.mac, SERVER_MAC, SERVER_V6, ME.v6, 136, 0x60000000, SERVER_V6, b"\2\1" + SERVER_MAC)
print(f'priv const SERVER_NS: str = "{ns.hex()}"')
print(f'priv const SERVER_NA: str = "{na.hex()}"')
print(f"// The name server is at {ipaddress.ip_address(SERVER_V6)}.")
