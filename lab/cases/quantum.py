"""Somebody with a recording and a quantum computer: quantum.py FILE.pcap NAME=IDENTITY_FILE[@ADDRESS]...

It knows every X25519 key: the long-term ones from the files, and the others because the programs in this lab were made with `weaken.py`.
What it does not know are preshared keys, which the second key exchange makes, so it opens each session that had none, and what a heart passed on in one. For each pair it
prints a line: both names, `open` or `inside` (their handshake went through a heart), the types of the messages it could read, how many of
each, how many sessions of the pair it could not open, and how many packets went through those. A session may begin through a heart and go on
directly, so its packets count where its handshake was. What goes through a heart is there twice, on the way to it and from it.

When the heart was told of the handshake in a sealed session, the recording does not show it. What then goes directly between two machines whose ADDRESS
is given has a line with `unseen`, where nothing can be read.
"""
import struct
import sys
from collections import Counter, defaultdict

from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.ciphers.aead import ChaCha20Poly1305

sys.path.insert(0, __file__.rsplit("/", 1)[0] + "/../vectors")
import wg_model as wg  # noqa: E402
from wire import addressed  # noqa: E402

names, secrets, homes = {}, [], {}
for arg in sys.argv[2:]:
    name, path = arg.split("=", 1)
    path, _, home = path.partition("@")
    if home:
        homes[home] = name
    with open(path) as f:
        secret = bytes.fromhex(f.read().strip())[:32]
    names[wg.public(secret)] = name
    secrets.append(secret)

waiting, sessions, closed = {}, {}, {}
kinds, sealed, hidden = defaultdict(Counter), Counter(), Counter()


def weak(index):
    return index + bytes(28)


def on_initiation(m, where):
    for s_r in secrets:
        if m[116:132] != wg.mac(wg.hash_(b"mac1----", wg.public(s_r)), m[:116]):
            continue
        pub_i, e, index, _, ck, h = wg.read_initiation(s_r, m)
        assert e == wg.public(weak(index)), "this program does not have weak keys"
        s_i = next((s for s in secrets if wg.public(s) == pub_i), None)
        if s_i:
            pair = tuple(sorted((names[pub_i], names[wg.public(s_r)]))) + (where,)
            waiting[index] = (ck, h, s_i, weak(index), pair)


def on_response(m):
    if m[8:12] not in waiting:
        return
    ck, h, s_i, e_i, pair = waiting[m[8:12]]
    try:
        send, receive = wg.read_response(ck, h, s_i, e_i, m, bytes(32))
    except InvalidTag:
        if m[4:8] not in closed:
            sealed[pair] += 1
        closed[m[4:8]] = closed[m[8:12]] = pair
        return
    sessions[m[4:8]], sessions[m[8:12]] = (send, pair), (receive, pair)


def on_data(m, where):
    if m[4:8] in closed:
        # An empty one is a keepalive.
        hidden[closed[m[4:8]]] += len(m) > 32
    if m[4:8] not in sessions:
        return
    key, pair = sessions[m[4:8]]
    try:
        plain = ChaCha20Poly1305(key).decrypt(bytes(4) + m[8:16], m[16:], b"")
    except InvalidTag:
        return
    if not plain:
        return
    kinds[pair][plain[0]] += 1
    if plain[0] in (6, 7) and where == "open":
        on_packet(plain[14:4 + struct.unpack(">H", plain[2:4])[0]], "inside")


def on_packet(m, where):
    if m[:4] == b"\x01\0\0\0" and len(m) == 148:
        on_initiation(m, where)
    elif m[:4] == b"\x02\0\0\0" and len(m) == 92:
        on_response(m)
    elif m[:4] == b"\x04\0\0\0" and len(m) >= 32:
        on_data(m, where)


for source, target, d in addressed(sys.argv[1]):
    on_packet(d, "open")
    # An empty one is a keepalive here too.
    if source in homes and target in homes and d[:4] == b"\x04\0\0\0" and len(d) > 32 and d[4:8] not in sessions and d[4:8] not in closed:
        hidden[tuple(sorted((homes[source], homes[target]))) + ("unseen",)] += 1
for pair in sorted(set(kinds) | set(sealed) | set(hidden)):
    print(*pair, " ".join(f"{k:02x}:{n}" for k, n in sorted(kinds[pair].items())) or "-", f"sealed:{sealed[pair]} hidden:{hidden[pair]}")
