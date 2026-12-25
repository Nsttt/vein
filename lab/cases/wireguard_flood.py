"""Keeps a kernel WireGuard interface under load, so that it answers handshakes with cookies.

Sends initiations with a valid mac1 and junk inside, in bursts of 64 per system call (UDP_SEGMENT).
The kernel calls itself loaded while 512 handshakes wait, and for one second after that.

    python3 wireguard_flood.py PUBLIC_KEY ADDRESS PORT SECONDS
"""

import base64
import hashlib
import os
import socket
import sys
import time

key, address, port, seconds = base64.b64decode(sys.argv[1]), sys.argv[2], int(sys.argv[3]), float(sys.argv[4])
UDP_SEGMENT = 103

mac1_key = hashlib.blake2s(b"mac1----" + key).digest()
body = b"\x01\0\0\0" + os.urandom(112)
message = body + hashlib.blake2s(body, key=mac1_key, digest_size=16).digest() + bytes(16)
assert len(message) == 148

s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
s.setsockopt(socket.IPPROTO_UDP, UDP_SEGMENT, 148)
s.connect((address, port))
sent = cookies = 0
end = time.time() + seconds
while time.time() < end:
    for _ in range(100):
        sent += s.send(message * 64) // 148
    pause = time.time() + 0.2
    s.settimeout(0.05)
    while time.time() < pause:
        try:
            cookies += s.recv(256)[0] == 3
        except TimeoutError:
            pass
    if cookies:
        print(f"{sent} junk initiations sent, {cookies} cookie replies read", flush=True)
