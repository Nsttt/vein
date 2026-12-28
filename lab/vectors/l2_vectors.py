#!/usr/bin/env python3
"""Fixed frames for core/switch/l2_tests.blood, written from docs/SPEC.md section 1, RFC 826 and RFC 4861.

Shares no code with Blood: hashes come from hashlib, checksums from RFC 1071 below. Prints the
constants at the top of core/switch/l2_tests.blood, which core/switch/l2_guard_tests.blood uses too:

    python3 lab/vectors/l2_vectors.py
"""

import hashlib
import struct


def blake(*parts):
    return hashlib.blake2s(b"".join(parts)).digest()


NET = bytes([7] * 10) + struct.pack(">H", 1)
PREFIX = b"\xfd" + blake(b"vein v6 v1", NET)[:5]
BROADCAST = b"\xff" * 6
ALL_NODES = bytes.fromhex("ff020000000000000000000000000001")


def mac(addr):
    """The MAC address that the member with this address has on NET."""
    m = bytearray(blake(b"vein mac v1", NET, addr)[:6])
    m[0] = m[0] & 0xFE | 0x02
    return bytes(m)


class Member:
    """Member n: X25519 key [n; 32], Ed25519 key [128 + n; 32], zeros for the lasting keys, IPv4 address 10.0.0.n."""

    def __init__(self, n):
        addr = blake(b"vein addr v2", bytes([n] * 32), bytes([128 + n] * 32), bytes(32))[:10]
        self.mac = mac(addr)
        self.v4 = bytes([10, 0, 0, n])
        self.v6 = PREFIX + addr


def arp(to, sender, op, sender_ip, target_mac, target_ip):
    return (to + sender + struct.pack(">HHHBBH", 0x0806, 1, 0x0800, 6, 4, op)
            + sender + sender_ip + target_mac + target_ip)


def checksum(data):
    data += bytes(len(data) % 2)
    total = sum(struct.unpack(f">{len(data) // 2}H", data))
    while total >> 16:
        total = (total & 0xFFFF) + (total >> 16)
    return ~total & 0xFFFF


def icmp6(to, sender, src, dst, kind, flags, target, option=b""):
    body = struct.pack(">BBHI", kind, 0, 0, flags) + target + option
    pseudo = src + dst + struct.pack(">II", len(body), 58)
    body = body[:2] + struct.pack(">H", checksum(pseudo + body)) + body[4:]
    return to + sender + struct.pack(">HIHBB", 0x86DD, 0x60000000, len(body), 58, 255) + src + dst + body


def solicit(sender, src, target, option=b""):
    """A neighbour solicitation, to the solicited-node group of `target`."""
    group = bytes.fromhex("ff0200000000000000000001ff") + target[13:]
    return icmp6(b"\x33\x33" + group[12:], sender, src, group, 135, 0, target, option)


def main():
    one, two = Member(1), Member(2)
    none4, none6 = bytes(4), bytes(16)
    source = b"\x01\x01" + one.mac
    target = b"\x02\x01" + two.mac
    solicited, override = 1 << 30, 1 << 29

    frames = [
        ("ARP_ASK", arp(BROADCAST, one.mac, 1, one.v4, bytes(6), two.v4)),
        ("ARP_ANSWER", arp(one.mac, two.mac, 2, two.v4, one.mac, one.v4)),
        ("ARP_PROBE", arp(BROADCAST, one.mac, 1, none4, bytes(6), two.v4)),
        ("ARP_PROBE_ANSWER", arp(one.mac, two.mac, 2, two.v4, one.mac, none4)),
        ("ARP_CLAIM", arp(BROADCAST, one.mac, 1, two.v4, bytes(6), two.v4)),
        ("ARP_CLAIM_ANSWER", arp(one.mac, two.mac, 2, two.v4, one.mac, two.v4)),
        ("ARP_OWN_PROBE", arp(BROADCAST, one.mac, 1, none4, bytes(6), one.v4)),
        ("ARP_OWN_CLAIM", arp(BROADCAST, one.mac, 1, one.v4, bytes(6), one.v4)),
        ("NS_ASK", solicit(one.mac, one.v6, two.v6, source)),
        ("NA_ANSWER", icmp6(one.mac, two.mac, two.v6, one.v6, 136, solicited | override, two.v6, target)),
        ("NS_PROBE", solicit(one.mac, none6, two.v6)),
        ("NA_PROBE_ANSWER", icmp6(b"\x33\x33" + ALL_NODES[12:], two.mac, two.v6, ALL_NODES, 136, override, two.v6, target)),
        ("NS_PROBE_WITH_MAC", solicit(one.mac, none6, two.v6, source)),
        ("NS_EMPTY_OPTION", solicit(one.mac, one.v6, two.v6, b"\x01\x00" + one.mac)),
        ("NS_OWN_PROBE", solicit(one.mac, none6, one.v6)),
    ]
    for name, frame in frames:
        print(f'priv const {name}: str = "{frame.hex()}"')
    macs = ", ".join(f'"{Member(n).mac.hex()}"' for n in range(1, 5))
    print(f'\npriv const MACS: [str; 5] = ["", {macs}]')


if __name__ == "__main__":
    main()
