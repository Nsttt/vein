#!/usr/bin/env python3
"""A file in the format of age, written from https://age-encryption.org/v1 alone, for node/networks/age.blood.

HMAC and SHA-256 come from hashlib. X25519, ChaCha20 and Poly1305 are written here from RFC 7748 and RFC 8439, slowly and simply, so none of
this shares code with Blood. With a file as argument it decrypts that instead, with the secret key in the second one. Prints
node/networks/age_vectors_tests.blood:

    python3 lab/vectors/age.py > node/networks/age_vectors_tests.blood
    python3 lab/vectors/age.py FILE.age backup.key > FILE.tar
"""

import base64
import hashlib
import hmac
import struct
import sys

P = 2**255 - 19
CHARS = "qpzry9x8gf2tvdw0s3jn54khce6mua7l"


def x25519(k, u):
    k = int.from_bytes(k, "little") & ~7 & ~(128 << 248) | 64 << 248
    x1 = int.from_bytes(u, "little") & (1 << 255) - 1
    x2, z2, x3, z3, swap = 1, 0, x1, 1, 0
    for t in reversed(range(255)):
        bit = k >> t & 1
        if swap ^ bit:
            x2, x3, z2, z3 = x3, x2, z3, z2
        swap = bit
        a, b, c, d = x2 + z2, x2 - z2, x3 + z3, x3 - z3
        aa, bb, da, cb = a * a % P, b * b % P, d * a % P, c * b % P
        e = aa - bb
        x3, z3 = (da + cb) ** 2 % P, x1 * (da - cb) ** 2 % P
        x2, z2 = aa * bb % P, e * (aa + 121665 * e) % P
    if swap:
        x2, z2 = x3, z3
    return (x2 * pow(z2, P - 2, P) % P).to_bytes(32, "little")


def chacha_block(key, counter, nonce):
    s = list(struct.unpack("<16I", b"expand 32-byte k" + key + struct.pack("<I", counter) + nonce))
    w = s[:]

    def quarter(a, b, c, d):
        for x, y, z, n in ((a, b, d, 16), (c, d, b, 12), (a, b, d, 8), (c, d, b, 7)):
            w[x] = w[x] + w[y] & 0xFFFFFFFF
            v = w[z] ^ w[x]
            w[z] = (v << n | v >> 32 - n) & 0xFFFFFFFF

    for _ in range(10):
        for q in ((0, 4, 8, 12), (1, 5, 9, 13), (2, 6, 10, 14), (3, 7, 11, 15), (0, 5, 10, 15), (1, 6, 11, 12), (2, 7, 8, 13), (3, 4, 9, 14)):
            quarter(*q)
    return struct.pack("<16I", *(a + b & 0xFFFFFFFF for a, b in zip(s, w)))


def crypt(key, nonce, data):
    return b"".join(bytes(a ^ b for a, b in zip(data[i:i + 64], chacha_block(key, 1 + i // 64, nonce))) for i in range(0, len(data), 64))


def tag(key, nonce, sealed):
    one = chacha_block(key, 0, nonce)
    r, s = int.from_bytes(one[:16], "little") & 0x0FFFFFFC0FFFFFFC0FFFFFFC0FFFFFFF, int.from_bytes(one[16:32], "little")
    text = sealed + bytes(-len(sealed) % 16) + struct.pack("<QQ", 0, len(sealed))
    a = 0
    for i in range(0, len(text), 16):
        a = (a + int.from_bytes(text[i:i + 16] + b"\x01", "little")) * r % (2**130 - 5)
    return (a + s & 2**128 - 1).to_bytes(16, "little")


def seal(key, nonce, plain):
    c = crypt(key, nonce, plain)
    return c + tag(key, nonce, c)


def unseal(key, nonce, sealed):
    if not hmac.compare_digest(tag(key, nonce, sealed[:-16]), sealed[-16:]):
        raise SystemExit("a tag is wrong")
    return crypt(key, nonce, sealed[:-16])


def hkdf(salt, secret, info):
    prk = hmac.digest(salt or bytes(32), secret, "sha256")
    return hmac.digest(prk, info + b"\x01", "sha256")


def polymod(values):
    c = 1
    for v in values:
        top = c >> 25
        c = (c & 0x1FFFFFF) << 5 ^ v
        for i, g in enumerate((0x3B6A57B2, 0x26508E6D, 0x1EA119FA, 0x3D4233DD, 0x2A1462B3)):
            c ^= g if top >> i & 1 else 0
    return c


def bech32(name, data):
    n = int.from_bytes(data, "big") << -len(data) * 8 % 5
    digits = [n >> 5 * i & 31 for i in reversed(range((len(data) * 8 + 4) // 5))]
    start = [ord(c) >> 5 for c in name] + [0] + [ord(c) & 31 for c in name]
    end = polymod(start + digits + [0] * 6) ^ 1
    return name + "1" + "".join(CHARS[d] for d in digits + [end >> 5 * (5 - i) & 31 for i in range(6)])


def unbech32(text):
    digits = [CHARS.index(c) for c in text.lower().rsplit("1", 1)[1]][:-6]
    n = 0
    for d in digits:
        n = n << 5 | d
    return (n >> len(digits) * 5 % 8).to_bytes(len(digits) * 5 // 8, "big")


def b64(data):
    return base64.b64encode(data).rstrip(b"=")


def unb64(text):
    return base64.b64decode(text + b"=" * (-len(text) % 4))


BASE = (9).to_bytes(32, "little")


def nonce_of(i, last):
    return i.to_bytes(11, "big") + bytes([last])


def write(reader, mine, file_key, nonce, plain, before=b""):
    share = x25519(mine, BASE)
    wrapped = seal(hkdf(share + reader, x25519(mine, reader), b"age-encryption.org/v1/X25519"), bytes(12), file_key)
    head = b"age-encryption.org/v1\n" + before + b"-> X25519 " + b64(share) + b"\n" + b64(wrapped) + b"\n---"
    out = head + b" " + b64(hmac.digest(hkdf(b"", file_key, b"header"), head, "sha256")) + b"\n" + nonce
    key = hkdf(nonce, file_key, b"payload")
    parts = [plain[i:i + 65536] for i in range(0, len(plain), 65536)] or [b""]
    return out + b"".join(seal(key, nonce_of(i, i == len(parts) - 1), p) for i, p in enumerate(parts))


def read(secret, data):
    head, rest = data.split(b"\n--- ", 1)
    mac, rest = rest.split(b"\n", 1)
    lines = head.split(b"\n")
    for i, line in enumerate(lines):
        if not line.startswith(b"-> X25519 "):
            continue
        share = unb64(line.split(b" ")[2])
        file_key = unseal(hkdf(share + x25519(secret, BASE), x25519(secret, share), b"age-encryption.org/v1/X25519"), bytes(12), unb64(lines[i + 1]))
        if hmac.digest(hkdf(b"", file_key, b"header"), head + b"\n---", "sha256") != unb64(mac):
            raise SystemExit("the header is damaged")
        key, body = hkdf(rest[:16], file_key, b"payload"), rest[16:]
        parts = [body[i:i + 65552] for i in range(0, len(body), 65552)]
        return b"".join(unseal(key, nonce_of(i, i == len(parts) - 1), p) for i, p in enumerate(parts))
    raise SystemExit("not for this key")


def main():
    if len(sys.argv) == 3:
        with open(sys.argv[1], "rb") as f, open(sys.argv[2]) as k:
            line = next(x for x in k.read().split("\n") if x and not x.startswith("#"))
            sys.stdout.buffer.write(read(unbech32(line), f.read()))
        return
    # RFC 7748, 5.2, after one round. OpenSSL says the same as this program for other keys.
    assert x25519(BASE, BASE).hex() == "422c8e7a6227d7bca1350b3e2bb7279f7897b87bb6854b783c60e80311ae3079"
    secret, mine, file_key, nonce = bytes(range(32)), bytes(range(100, 132)), bytes(range(200, 216)), bytes(range(50, 66))
    reader = x25519(secret, BASE)
    long = hashlib.sha256(b"long").digest() * 2049
    # Somebody else may read it too, with a kind of key that we do not know, and a body of two lines.
    other = b"-> other 1 2\n" + b64(bytes(range(48))) + b"\n" + b64(bytes(5)) + b"\n"
    print("/// Generated by lab/vectors/age.py. Do not edit.")
    print("namespace veind\n")
    for name, value in (("PUBLIC", bech32("age", reader)), ("SECRET", bech32("age-secret-key-", secret).upper())):
        print(f'priv const VEC_AGE_{name}: str = "{value}"')
    for name, value in (("SHORT", write(reader, mine, file_key, nonce, b"hello, copy")), ("EMPTY", write(reader, mine, file_key, nonce, b"")),
                        ("OTHERS", write(reader, mine, file_key, nonce, b"hello, copy", other))):
        print(f'priv const VEC_AGE_{name}: str = "{value.hex()}"')
    print(f'/// The SHA-256 of a file with {len(long)} bytes in it, which take two chunks: 2049 times SHA-256("long").')
    print(f'priv const VEC_AGE_LONG: str = "{hashlib.sha256(write(reader, mine, file_key, nonce, long)).hexdigest()}"')


main()
