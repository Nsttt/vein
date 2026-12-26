#!/usr/bin/env python3
"""Finds two members whose derived MACs collide in the network of identity_wire.py.

A member MAC keeps 46 bits of its hash, so about 2^23 tries find a pair. Key number i is i as 32
little-endian bytes, used for both x and ed, with zeros for the lasting keys. core/network/netconf_tests.blood pins the two numbers.
"""

import array
import hashlib

NET = bytes.fromhex("a48213b0ad13f2f2309b1234")
SLOTS = 1 << 25


def mac(i):
    key = i.to_bytes(32, "little")
    addr = hashlib.blake2s(b"vein addr v2" + key + key + bytes(32)).digest()[:10]
    h = hashlib.blake2s(b"vein mac v1" + NET + addr).digest()
    return (h[0] & 0xFC) << 40 | int.from_bytes(h[1:6], "big")


def main():
    seen = array.array("I", bytes(4 * SLOTS))
    i = 1
    while True:
        m = mac(i)
        slot = m % SLOTS
        if seen[slot] and mac(seen[slot]) == m:
            print(seen[slot], i)
            return
        seen[slot] = i
        i += 1


main()
