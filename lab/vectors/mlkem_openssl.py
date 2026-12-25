"""Compares our ML-KEM-768 with that of OpenSSL (3.5 or later) on random keys and messages.

    python3 lab/vectors/mlkem_openssl.py PROGRAM [ROUNDS]

PROGRAM is `lab/checks/mlkem`, built. For each round both make a key pair from the same seed and encapsulate with the same random bytes, and
all that comes out has to be the same. Then each opens what the other one made, and one that was changed.
"""

import os
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor

PROGRAM, ROUNDS = sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else 200


def ours(questions):
    out = subprocess.run([PROGRAM, "answer"], input="".join(q + "\n" for q in questions), text=True, capture_output=True, check=True)
    lines = out.stdout.splitlines()
    assert len(lines) == len(questions), "it did not answer every question"
    return [line.split(" ") for line in lines]


def openssl(where, *args):
    subprocess.run(["openssl", *args], cwd=where, check=True, capture_output=True)


def theirs(case):
    seed, m, changed_at = case
    with tempfile.TemporaryDirectory() as d:
        def read(name):
            with open(f"{d}/{name}", "rb") as f:
                return f.read()

        openssl(d, "genpkey", "-algorithm", "ML-KEM-768", "-pkeyopt", f"hexseed:{seed.hex()}", "-out", "key")
        openssl(d, "pkey", "-in", "key", "-pubout", "-outform", "DER", "-out", "public")
        openssl(d, "pkeyutl", "-encap", "-inkey", "key", "-pkeyopt", f"hexikme:{m.hex()}", "-secret", "shared", "-out", "ct")
        ct = read("ct")
        bad = bytearray(ct)
        bad[changed_at // 8] ^= 1 << changed_at % 8
        with open(f"{d}/bad", "wb") as f:
            f.write(bad)
        openssl(d, "pkeyutl", "-decap", "-inkey", "key", "-in", "bad", "-secret", "other")
        # The key is the end of its DER.
        return [x.hex() for x in (read("public")[-1184:], ct, read("shared"), bad, read("other"))]


cases = [(os.urandom(64), os.urandom(32), int.from_bytes(os.urandom(4), "big") % 8704) for _ in range(ROUNDS)]
with ThreadPoolExecutor(4) as pool:
    expected = list(pool.map(theirs, cases))
pairs = ours([f"pair {seed.hex()}" for seed, _, _ in cases])
wraps = ours([f"wrap {ek} {m.hex()}" for (_, m, _), (ek, *_) in zip(cases, expected)])
opens = ours([f"open {seed.hex()} {ct}" for (seed, _, _), (_, ct, *_) in zip(cases, expected)])
others = ours([f"open {seed.hex()} {bad}" for (seed, _, _), (*_, bad, _) in zip(cases, expected)])
for i, (ek, ct, shared, bad, other) in enumerate(expected):
    same = pairs[i][0] == ek and wraps[i] == [ct, shared] and opens[i] == [shared] and others[i] == [other] and shared != other
    if not same:
        sys.exit(f"we differ from OpenSSL for the seed {cases[i][0].hex()} and the random bytes {cases[i][1].hex()}")
print(f"the same as OpenSSL in {ROUNDS} rounds")
