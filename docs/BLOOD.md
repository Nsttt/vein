# Keeping up with Blood

Vein is always built with the newest [Blood](https://github.com/anomalyco/blood/releases). Blood is young and changes fast: a small step
every few days is less work than a big one later, and its fixes for memory safety and TLS reach us at once.

`workspace.blood` pins the version. Any Blood since 0.0.19 reads that and fetches the pinned one by itself, so nobody has to install a
new one by hand. Every day the workflow *blood* looks for a newer release, and opens an issue "Move to Blood ..." when there is one.

## Moving to a new version

1. `tools/blood_update.sh` changes the pin, the lock, the checksums for CI and the version in `THIRD-PARTY.md`.
2. Read the notes of **every** release since ours, not only the last. Each has `UPGRADE.md` with what breaks, and `api-diff.txt` with every
   signature that came or went.
3. `tools/test.sh`, and `blood lint` for warnings that are new. Then measure the packet path with both versions, one after the other:
   `blood bench core/session_bench.blood`, here and in a copy of the commit before.
4. Add the version to the list below: what we got without doing anything, and what we changed. What we could use goes under *To adopt*, with
   the place in our code that would get better. What does not concern us stays out.
5. Make it a pull request of its own. CI builds the packages for every system with it.

If something in the new version keeps us from moving, write it here, with a link to the issue at Blood, and stay on the old one.

## To adopt

- **A compiler that runs on Windows** (0.0.21, experimental). CI builds the Windows program on Linux, and tests on Windows only that the
  package installs and works. With this, the tests of `node/` could run on Windows itself. Not tried yet.

## Waiting for

- **ML-KEM**, for [#7](https://github.com/Nsttt/vein/issues/7). 0.0.22 has none in `std.crypto`.

## What we took

### 0.0.22, from 0.0.19

- No code of ours had to change. All tests pass, and sealing or opening a packet of 1408 bytes takes as long as before.
- For free: fixes in the ownership checker, which is what keeps memory safe (0.0.20). A stricter `pkg/tls`, which the HTTPS of the console
  uses (0.0.21): among others, it no longer takes odd spellings of an IPv4 address for a host name (0.0.22).
- New: the pin in `workspace.blood`.
- Looked at and left: `scrypt` and `pbkdf2`, since the console hashes passwords with Argon2id. `Fs.read_regular_bounded_fd`,
  since nothing of ours reads a file that it has open already.
