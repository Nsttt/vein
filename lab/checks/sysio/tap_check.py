"""Judge for tap_echo: sends random frames from the kernel's side and checks every byte that returns."""
import os, random, socket, sys, time

name = sys.argv[1]
s = socket.socket(socket.AF_PACKET, socket.SOCK_RAW, socket.htons(3))
s.bind((name, 0))
s.settimeout(1)
random.seed(1)
KIND = b"\x88\xb5"  # an EtherType reserved for local experiments
lengths = [14, 15, 60, 1334, 1338] + [random.randint(14, 1334) for _ in range(2000)]
for n in lengths:
    dst, src = os.urandom(6), os.urandom(6)
    # The kernel allows 4 bytes over the MTU for a VLAN tag, and strips the tag on the way back.
    tag = b"\x81\x00\x00\x07" if n == 1338 else b""
    rest = KIND + os.urandom(n - 14 - len(tag))
    s.send(dst + src + tag + rest)
    end = time.time() + 1
    while True:
        got, meta = s.recvfrom(4096)
        if meta[2] != socket.PACKET_OUTGOING and got[12:14] == KIND:
            break
        assert time.time() < end, "no frame came back"
    assert got == src + dst + rest, f"length {n} differs"
print(f"{len(lengths)} frames came back with exact bytes")
