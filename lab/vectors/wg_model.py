"""A small WireGuard handshake written from the paper, independent of the Blood code.

Needs `cryptography` (X25519, ChaCha20-Poly1305) and `pynacl` (XChaCha20-Poly1305).
HMAC and BLAKE2s come from the standard library.
"""

import hashlib
import hmac

import nacl.bindings as sodium
from cryptography.hazmat.primitives.asymmetric.x25519 import X25519PrivateKey, X25519PublicKey
from cryptography.hazmat.primitives.ciphers.aead import ChaCha20Poly1305

CONSTRUCTION = b"Noise_IKpsk2_25519_ChaChaPoly_BLAKE2s"
IDENTIFIER = b"WireGuard v1 zx2c4 Jason@zx2c4.com"


def hash_(*parts):
    return hashlib.blake2s(b"".join(parts)).digest()


def mac(key, data):
    return hashlib.blake2s(data, key=key, digest_size=16).digest()


def hmac2s(key, data):
    return hmac.new(key, data, hashlib.blake2s).digest()


def kdf(n, key, data):
    t0 = hmac2s(key, data)
    out, last = [], b""
    for i in range(1, n + 1):
        last = hmac2s(t0, last + bytes([i]))
        out.append(last)
    return out


def dh(secret, public):
    return X25519PrivateKey.from_private_bytes(secret).exchange(X25519PublicKey.from_public_bytes(public))


def public(secret):
    return X25519PrivateKey.from_private_bytes(secret).public_key().public_bytes_raw()


def seal(key, plain, aad):
    return ChaCha20Poly1305(key).encrypt(bytes(12), plain, aad)


def open_(key, sealed, aad):
    return ChaCha20Poly1305(key).decrypt(bytes(12), sealed, aad)


def with_macs(body, receiver_public, cookie=None):
    m = body + mac(hash_(b"mac1----", receiver_public), body)
    return m + (mac(cookie, m) if cookie else bytes(16))


def start(responder_public):
    ck = hash_(CONSTRUCTION)
    return ck, hash_(hash_(ck, IDENTIFIER), responder_public)


def initiation(s_i, e_i, pub_r, index, tai64n):
    """Returns (message, chaining key, hash)."""
    ck, h = start(pub_r)
    body = b"\x01\0\0\0" + index.to_bytes(4, "little") + public(e_i)
    (ck,) = kdf(1, ck, public(e_i))
    h = hash_(h, public(e_i))
    ck, k = kdf(2, ck, dh(e_i, pub_r))
    static = seal(k, public(s_i), h)
    h = hash_(h, static)
    ck, k = kdf(2, ck, dh(s_i, pub_r))
    stamp = seal(k, tai64n, h)
    h = hash_(h, stamp)
    return with_macs(body + static + stamp, pub_r), ck, h


def read_initiation(s_r, m):
    """Returns (initiator static, ephemeral, index, timestamp, chaining key, hash)."""
    assert len(m) == 148 and m[:4] == b"\x01\0\0\0"
    assert m[116:132] == mac(hash_(b"mac1----", public(s_r)), m[:116])
    e = m[8:40]
    ck, h = start(public(s_r))
    (ck,) = kdf(1, ck, e)
    h = hash_(h, e)
    ck, k = kdf(2, ck, dh(s_r, e))
    pub_i = open_(k, m[40:88], h)
    h = hash_(h, m[40:88])
    ck, k = kdf(2, ck, dh(s_r, pub_i))
    stamp = open_(k, m[88:116], h)
    h = hash_(h, m[88:116])
    return pub_i, e, m[4:8], stamp, ck, h


def finish(ck, h, e_public, ee, se, psk):
    (ck,) = kdf(1, ck, e_public)
    h = hash_(h, e_public)
    (ck,) = kdf(1, ck, ee)
    (ck,) = kdf(1, ck, se)
    ck, t, k = kdf(3, ck, psk)
    return ck, hash_(h, t), k


def response(ck, h, pub_i, eph_i, index_i, e_r, index, psk):
    """Returns (message, responder's send key, responder's receive key)."""
    ck, h, k = finish(ck, h, public(e_r), dh(e_r, eph_i), dh(e_r, pub_i), psk)
    body = b"\x02\0\0\0" + index.to_bytes(4, "little") + index_i + public(e_r) + seal(k, b"", h)
    recv, send = kdf(2, ck, b"")
    return with_macs(body, pub_i), send, recv


def read_response(ck, h, s_i, e_i, m, psk):
    """Returns (initiator's send key, initiator's receive key)."""
    assert len(m) == 92 and m[:4] == b"\x02\0\0\0"
    assert m[60:76] == mac(hash_(b"mac1----", public(s_i)), m[:60])
    e = m[12:44]
    ck, h, k = finish(ck, h, e, dh(e_i, e), dh(s_i, e), psk)
    assert open_(k, m[44:60], h) == b""
    return tuple(kdf(2, ck, b""))


def cookie_reply(message, pub_r, cookie, nonce):
    key = hash_(b"cookie--", pub_r)
    mac1 = message[-32:-16]
    sealed = sodium.crypto_aead_xchacha20poly1305_ietf_encrypt(cookie, mac1, nonce, key)
    return b"\x03\0\0\0" + message[4:8] + nonce + sealed


def open_cookie(reply, mac1, pub_r):
    key = hash_(b"cookie--", pub_r)
    return sodium.crypto_aead_xchacha20poly1305_ietf_decrypt(reply[32:], mac1, reply[8:32], key)
