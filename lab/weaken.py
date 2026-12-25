"""Makes a copy of the source whose X25519 keys anybody can guess, to stand in for a quantum computer: weaken.py DIRECTORY

The secret of each ephemeral key is the index of the session, which every handshake shows. With the long-term keys, which `lab/cases/quantum.py`
reads from the disk, whoever has a recording can then compute all that X25519 protects, as with a machine that breaks it. Nothing else is
touched. The copy also has nodes that serve as a heart without the second key exchange, like a Vein from before it.
"""
import sys

PATH = f"{sys.argv[1]}/core/engine.blood"
CHANGES = [
    # Both sides of a handshake draw their key right after they have a slot, and so an index.
    ("    let ephemeral = fresh_ephemeral(mut n)\n", "    let ephemeral = weak_ephemeral(n.slots[slot.to_u64()].index)\n", 2),
    ("priv fn fresh_ephemeral(", "priv fn weak_ephemeral(index: u32) -> vein.noise.Keypair {\n    let secret: [u8; 32] = [0; 32]\n"
     "    std.bytes.store_u32_le_slice(mut secret, 0, index)\n    vein.noise.Keypair.from_secret(mut secret)\n}\n\npriv fn fresh_ephemeral(", 1),
    ("    priv exchanges: bool = true\n", "    priv exchanges: bool\n", 1),
    ("tolls: new_tolls(k4), joins_second: 0, refused: 0,\n", "tolls: new_tolls(k4), joins_second: 0, refused: 0, exchanges: !is_heart,\n", 1),
]
with open(PATH) as f:
    text = f.read()
for old, new, count in CHANGES:
    if text.count(old) != count:
        sys.exit(f"weaken.py no longer fits core/engine.blood: {old.strip()!r} is there {text.count(old)} times and not {count}")
    text = text.replace(old, new)
with open(PATH, "w") as f:
    f.write(text)
