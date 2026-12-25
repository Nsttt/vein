"""Prints core/session/mlkem_vectors_tests.blood: what NIST expects of ML-KEM-768.

    python3 lab/vectors/mlkem_vectors.py DIRECTORY > core/session/mlkem_vectors_tests.blood

DIRECTORY has the two files `internalProjection.json` of https://github.com/usnistgov/ACVP-Server, from
`gen-val/json-files/ML-KEM-keyGen-FIPS203` and `gen-val/json-files/ML-KEM-encapDecap-FIPS203`, as `keygen.json` and `encapdecap.json`.
All cases for ML-KEM-768 are taken. Of an output only the SHA-256 is written down, because the keys are long.
"""

import hashlib
import json
import sys


def groups(name, function=None):
    with open(f"{sys.argv[1]}/{name}.json") as f:
        found = [g for g in json.load(f)["testGroups"] if g["parameterSet"] == "ML-KEM-768" and g.get("function") == function]
    assert len(found) == 1
    return found[0]["tests"]


def digest(text):
    return hashlib.sha256(bytes.fromhex(text)).hexdigest()


def table(name, what, rows):
    print(f"/// {what}")
    print(f"priv const {name}: [[str; {len(rows[0])}]; {len(rows)}] = [")
    for row in rows:
        print("    [" + ", ".join(f'"{x.lower()}"' for x in row) + "],")
    print("]\n")


def verdict(t):
    return "yes" if t["testPassed"] else "no"


print("// Written by lab/vectors/mlkem_vectors.py from the ACVP vectors of NIST. Do not edit.")
print("namespace vein.mlkem\n")
table("ACVP_KEYGEN", "Seed, SHA-256 of the public key, SHA-256 of the secret key.",
      [(t["d"] + t["z"], digest(t["ek"]), digest(t["dk"])) for t in groups("keygen")])
table("ACVP_ENCAPS", "Public key, random bytes, SHA-256 of the ciphertext, shared secret.",
      [(t["ek"], t["m"], digest(t["c"]), t["k"]) for t in groups("encapdecap", "encapsulation")])
table("ACVP_DECAPS", "Secret key, ciphertext, shared secret, what kind of case it is.",
      [(t["dk"], t["c"], t["k"], t["reason"]) for t in groups("encapdecap", "decapsulation")])
table("ACVP_DK_CHECK", "Secret key, whether it is good.",
      [(t["dk"], verdict(t)) for t in groups("encapdecap", "decapsulationKeyCheck")])
table("ACVP_EK_CHECK", "Public key, whether it is good.",
      [(t["ek"], verdict(t)) for t in groups("encapdecap", "encapsulationKeyCheck")])
