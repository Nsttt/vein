"""Compares our SLH-DSA with that of OpenSSL (3.5 or later) on random keys, contexts and messages.

    python3 lab/vectors/slhdsa_openssl.py PROGRAM [ROUNDS]

PROGRAM is `lab/checks/slhdsa`, built. In each round both make a key pair from the same seed and sign with the same random bytes, and the signatures
have to be the same, byte for byte. Then we check it as it is, and with one bit changed in the signature, the message, the context or the key.
"""

import os
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor

PROGRAM, ROUNDS = sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else 20


def ours(questions):
    out = subprocess.run([PROGRAM], input="".join(q + "\n" for q in questions), text=True, capture_output=True, check=True)
    lines = out.stdout.splitlines()
    assert len(lines) == len(questions), "it did not answer every question"
    return lines


def text(b):
    return b.hex() or "-"


def flip(b, at):
    b = bytearray(b)
    b[at // 8 % len(b)] ^= 1 << at % 8
    return bytes(b)


def theirs(case):
    kind, seed, context, message, fresh = case
    with tempfile.TemporaryDirectory() as d:
        def run(*args):
            subprocess.run(["openssl", *args], cwd=d, check=True, capture_output=True)

        def read(name):
            with open(f"{d}/{name}", "rb") as f:
                return f.read()

        with open(f"{d}/message", "wb") as f:
            f.write(message)
        run("genpkey", "-algorithm", f"SLH-DSA-SHA2-128{kind}", "-pkeyopt", f"hexseed:{seed.hex()}", "-out", "key")
        run("pkey", "-in", "key", "-pubout", "-outform", "DER", "-out", "public")
        options = ["-pkeyopt", f"hextest-entropy:{fresh.hex()}"]
        if context:
            options += ["-pkeyopt", f"hexcontext-string:{context.hex()}"]
        run("pkeyutl", "-sign", "-inkey", "key", "-in", "message", "-out", "signature", *options)
        # The key is the end of its DER.
        return read("public")[-32:], read("signature")


cases = []
for i in range(ROUNDS):
    n = os.urandom(3)
    cases.append(("sf"[i % 2], os.urandom(48), os.urandom(n[0] if i % 4 else 0), os.urandom(1 + n[1] * n[2] % 9000), os.urandom(16)))
with ThreadPoolExecutor(4) as pool:
    expected = list(pool.map(theirs, cases))
pairs = ours([f"pair {k} {seed.hex()}" for k, seed, *_ in cases])
signed = ours([f"sign {k} {seed.hex()} {text(c)} {text(m)} {fresh.hex()}" for k, seed, c, m, fresh in cases])
questions = []
for (k, _, c, m, _), (public, signature) in zip(cases, expected):
    at = int.from_bytes(os.urandom(4), "big")
    for p, x, y, s in [(public, c, m, signature), (public, c, m, flip(signature, at)), (public, c, flip(m, at), signature),
                       (flip(public, at), c, m, signature), (public, flip(c, at) if c else b"x", m, signature), (public, c, m, signature[:-1])]:
        questions.append(f"check {k} {p.hex()} {text(x)} {text(y)} {s.hex()}")
checks = ours(questions)
for i, (public, signature) in enumerate(expected):
    if pairs[i] != public.hex() or signed[i] != signature.hex() or checks[6 * i:6 * i + 6] != ["yes"] + ["no"] * 5:
        sys.exit(f"we differ from OpenSSL for SLH-DSA-SHA2-128{cases[i][0]} and the seed {cases[i][1].hex()}: {pairs[i] == public.hex()}, {signed[i] == signature.hex()}, {checks[6 * i:6 * i + 6]}")
print(f"the same as OpenSSL in {ROUNDS} rounds")
