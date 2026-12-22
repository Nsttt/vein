"""Checks wg_model.py against the Linux kernel's WireGuard, in both roles.

The Blood tests pin the model's bytes, so this ties them to the kernel. Run as root on Linux
in a throwaway network namespace:

    unshare -n python3 lab/vectors/kernel_check.py
"""

import base64
import os
import socket
import subprocess
import tempfile
import time

from cryptography.hazmat.primitives.ciphers.aead import ChaCha20Poly1305

import wg_model as wg

KERNEL, OURS = ("127.0.0.1", 51820), ("127.0.0.1", 40000)


def run(*args):
    subprocess.run(args, check=True)


def b64(b):
    return base64.b64encode(b).decode()


def keyfile(b):
    f = tempfile.NamedTemporaryFile("w", delete=False)
    f.write(b64(b))
    f.close()
    return f.name


def tai64n():
    now = time.time_ns()
    return (0x400000000000000A + now // 10**9).to_bytes(8, "big") + (now % 10**9).to_bytes(4, "big")


def transport(key, m):
    assert m[:4] == b"\x04\0\0\0"
    return ChaCha20Poly1305(key).decrypt(bytes(4) + m[8:16], m[16:], b"")


def main():
    kernel_secret, our_secret, psk = os.urandom(32), os.urandom(32), os.urandom(32)
    run("ip", "link", "set", "lo", "up")
    run("ip", "link", "add", "wgcheck", "type", "wireguard")
    run("wg", "set", "wgcheck", "listen-port", str(KERNEL[1]), "private-key", keyfile(kernel_secret),
        "peer", b64(wg.public(our_secret)), "preshared-key", keyfile(psk), "allowed-ips", "10.9.0.2/32")
    run("ip", "addr", "add", "10.9.0.1/24", "dev", "wgcheck")
    run("ip", "link", "set", "wgcheck", "up")
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    s.bind(OURS)
    s.settimeout(8)

    # We initiate, the kernel responds.
    e = os.urandom(32)
    m, ck, h = wg.initiation(our_secret, e, wg.public(kernel_secret), 7, tai64n())
    s.sendto(m, KERNEL)
    r = s.recv(2048)
    send, _ = wg.read_response(ck, h, our_secret, e, r, psk)
    keepalive = b"\x04\0\0\0" + r[4:8] + bytes(8) + ChaCha20Poly1305(send).encrypt(bytes(12), b"", b"")
    s.sendto(keepalive, KERNEL)
    time.sleep(0.2)
    stamp = subprocess.check_output(["wg", "show", "wgcheck", "latest-handshakes"]).split()[-1]
    assert int(stamp) > 0, "the kernel did not confirm the session"
    print("kernel as responder: ok")

    # The kernel initiates, we respond. Setting the key again drops the old session.
    run("wg", "set", "wgcheck", "peer", b64(wg.public(our_secret)), "remove")
    run("wg", "set", "wgcheck", "peer", b64(wg.public(our_secret)), "preshared-key", keyfile(psk),
        "allowed-ips", "10.9.0.2/32", "endpoint", "%s:%d" % OURS, "persistent-keepalive", "1")
    while True:
        m = s.recv(2048)
        if m[0] == 1:
            break
    pub, eph, index, _, ck, h = wg.read_initiation(our_secret, m)
    assert pub == wg.public(kernel_secret)

    # Ask for a cookie first. The kernel retries after 5 s with a valid mac2.
    cookie = os.urandom(16)
    s.sendto(wg.cookie_reply(m, wg.public(our_secret), cookie, os.urandom(24)), KERNEL)
    m = s.recv(2048)
    assert m[132:] == wg.mac(cookie, m[:132]), "the kernel did not use our cookie"
    print("kernel takes our cookie: ok")

    pub, eph, index, _, ck, h = wg.read_initiation(our_secret, m)
    r, _, recv = wg.response(ck, h, pub, eph, index, os.urandom(32), 9, psk)
    s.sendto(r, KERNEL)
    m = s.recv(2048)
    assert m[4:8] == (9).to_bytes(4, "little") and transport(recv, m) == b""
    print("kernel as initiator: ok")


main()
