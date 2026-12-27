"""Looks for secrets in captures and in process memory, and plays a stranger who pesters nodes.

  wire.py find FILE.pcap|PID SECRET...   prints "COUNT SECRET" for each. A secret is text:..., mac:..., ip:SOURCE,DESTINATION or ip6:...
  wire.py pester FILE.pcap HOST:PORT...  sends garbage, then replays every datagram in the capture, to each target
"""
import os
import random
import re
import socket
import struct
import sys
import time


def secret_bytes(secret):
    kind, value = secret.split(":", 1)
    if kind == "mac":
        return bytes.fromhex(value.replace(":", ""))
    if kind == "ip":
        # Four bytes turn up by accident once in 4 GB. Two addresses in a row, as in any IP header, do not.
        return b"".join(socket.inet_aton(a) for a in value.split(","))
    if kind == "ip6":
        return socket.inet_pton(socket.AF_INET6, value)
    return value.encode()


def memory_of(pid):
    """Everything the process can write to: its heap, stacks and buffers."""
    with open(f"/proc/{pid}/maps") as maps, open(f"/proc/{pid}/mem", "rb", 0) as mem:
        for line in maps:
            low, high, access = re.match(r"(\w+)-(\w+) (\S+)", line).groups()
            if not access.startswith("rw"):
                continue
            try:
                mem.seek(int(low, 16))
                yield mem.read(int(high, 16) - int(low, 16))
            except OSError:
                pass


def find(where, secrets):
    if where.isdigit():
        blocks = list(memory_of(where))
    else:
        with open(where, "rb") as f:
            blocks = [f.read()]
    for s in secrets:
        needle = secret_bytes(s)
        print(sum(b.count(needle) for b in blocks), s)
        # What stands around it says where it comes from.
        for b in blocks if where.isdigit() else []:
            at = b.find(needle)
            if at >= 0:
                print(f"{s} at {at} of {len(b)}: {bytes(b[max(0, at - 48):at + 80])!r}", file=sys.stderr)


def datagrams(path):
    """The UDP payloads in a capture of Ethernet frames."""
    for _, _, payload in addressed(path):
        yield payload


def addressed(path):
    """The same, each with the IPv4 addresses that it goes from and to."""
    with open(path, "rb") as f:
        data = f.read()
    order = "<" if data[:4] in (b"\xd4\xc3\xb2\xa1", b"\x4d\x3c\xb2\xa1") else ">"
    at = 24
    while at + 16 <= len(data):
        size = struct.unpack(order + "I", data[at + 8:at + 12])[0]
        frame = data[at + 16:at + 16 + size]
        at += 16 + size
        if frame[12:14] == b"\x08\x00" and frame[23] == 17:
            yield socket.inet_ntoa(frame[26:30]), socket.inet_ntoa(frame[30:34]), frame[14 + (frame[14] & 15) * 4 + 8:]


def pester(path, targets):
    targets = [(h, int(p)) for h, p in (t.rsplit(":", 1) for t in targets)]
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    # The port every node uses, so a reply sent to the port and not the sender would show as well.
    s.bind(("0.0.0.0", 9797))
    count = {"garbage": 0, "replayed": 0, "handshakes": 0}

    def send(kind, packet):
        for t in targets:
            s.sendto(packet, t)
            count[kind] += 1
        time.sleep(0.001)

    for size in [0, 1, 3, 4, 31, 32, 64, 92, 148, 1400] + [random.randrange(1400) for _ in range(200)]:
        send("garbage", os.urandom(size))
        # And garbage that looks like each kind of packet, at that packet's size.
        for kind, whole in ((1, 148), (2, 92), (3, 64), (4, max(32, size))):
            send("garbage", bytes([kind, 0, 0, 0]) + os.urandom(whole - 4))
    for packet in datagrams(path):
        send("replayed", packet)
        if packet[:1] == b"\x01":
            count["handshakes"] += 1
            time.sleep(0.02)
    print(f"{count['garbage']} garbage, {count['replayed']} replayed, {count['handshakes']} captured handshake openings among them")


if __name__ == "__main__":
    {"find": find, "pester": pester}[sys.argv[1]](sys.argv[2], sys.argv[3:])
