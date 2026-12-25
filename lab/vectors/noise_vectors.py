"""Prints core/session/noise_vectors_tests.blood: expected bytes for the drbg and noise tests.

    python3 -m venv v && v/bin/pip install cryptography pynacl
    v/bin/python lab/vectors/noise_vectors.py > core/session/noise_vectors_tests.blood
"""

import hashlib

from cryptography.hazmat.primitives.ciphers import Cipher, algorithms

import wg_model as wg

consts = []


def put(name, value):
    consts.append(f'priv const V_{name}: str = "{value.hex()}"')


def chacha20(key, n):
    return Cipher(algorithms.ChaCha20(key, bytes(16)), None).encryptor().update(bytes(n))


def drbg(seed, n):
    """512 bytes of keystream per step: 32 for the next key, 480 out."""
    out = b""
    while len(out) < n:
        block = chacha20(seed, 512)
        seed, out = block[:32], out + block[32:]
    return out[:n]


# Drbg: enough output to cross two rekeys.
put("DRBG_HASH", hashlib.sha256(drbg(bytes(range(32)), 1500)).digest())
put("DRBG_HEAD", drbg(bytes(range(32)), 32))
put("DRBG_ACROSS", drbg(bytes(range(32)), 496)[464:])

# HMAC-BLAKE2s and the KDF.
key = bytes(range(32))
put("HMAC_EMPTY", wg.hmac2s(key, b""))
put("HMAC_SHORT", wg.hmac2s(key, b"abc"))
put("HMAC_LONG", wg.hmac2s(key, bytes(range(200))))
for i, k in enumerate(wg.kdf(3, key, b"vein"), 1):
    put(f"KDF_{i}", k)

# A whole handshake with fixed keys, with a preshared key and without one.
s_i, s_r = bytes(range(1, 33)), bytes(range(65, 97))
e_i, e_r = bytes(range(129, 161)), bytes(range(193, 225))
stamp = (0x400000000000000A + 1700000000).to_bytes(8, "big") + (123456789).to_bytes(4, "big")
index_i, index_r = 0x11223344, 0xA1B2C3D4
put("PUB_I", wg.public(s_i))
put("PUB_R", wg.public(s_r))
put("STAMP", stamp)
init, ck, h = wg.initiation(s_i, e_i, wg.public(s_r), index_i, stamp)
put("INIT", init)
pub_i, eph, idx, _, ck_r, h_r = wg.read_initiation(s_r, init)
assert (ck_r, h_r, pub_i) == (ck, h, wg.public(s_i))
for name, psk in (("ZERO", bytes(32)), ("PSK", bytes(range(224, 256)))):
    resp, send, recv = wg.response(ck_r, h_r, pub_i, eph, idx, e_r, index_r, psk)
    assert wg.read_response(ck, h, s_i, e_i, resp, psk) == (recv, send)
    put(f"RESP_{name}", resp)
    put(f"I_TO_R_{name}", recv)
    put(f"R_TO_I_{name}", send)

# Cookies. The gate draws its secret, then the nonce, from Drbg(seed = 0..31).
stream = drbg(bytes(range(32)), 56)
secret, nonce = stream[:32], stream[32:]
source = bytes(10) + b"\xff\xff" + bytes([192, 0, 2, 7]) + (51820).to_bytes(2, "big")
cookie = wg.mac(secret, source)
put("COOKIE_REPLY", wg.cookie_reply(init, wg.public(s_r), cookie, nonce))
put("INIT_MAC2", wg.mac(cookie, init[:132]))

print("// Written by lab/vectors/noise_vectors.py. Do not edit.")
print("namespace vein\n")
print("\n".join(c for c in consts if "V_DRBG" in c))
print("\nnamespace vein.noise\n")
print("\n".join(c for c in consts if "V_DRBG" not in c))
