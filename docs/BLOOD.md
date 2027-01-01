# Keeping up with Blood

Vein is always built with the newest [Blood](https://github.com/anomalyco/blood/releases). Blood is young and changes fast: a small step
every few days is less work than a big one later, and its fixes for memory safety and TLS reach us at once.

`workspace.blood` pins the version. Any Blood since 0.0.19 reads that and fetches the pinned one by itself, so nobody has to install a
new one by hand. Every day the workflow *blood* looks for a newer release, and opens an issue "Move to Blood ..." when there is one.

## Moving to a new version

1. `tools/blood_update.sh` changes the pin, the lock, the checksums for CI and the version in `THIRD-PARTY.md`.
2. Read the notes of **every** release since ours, not only the last. Each has `UPGRADE.md` with what breaks, and `api-diff.txt` with every
   signature that came or went.
3. `tools/test.sh`, which also fails for a new warning of `blood lint`. Look whether the rules that are off in `blood-lint.json` have become better. Then measure the packet path with both versions, one after the other:
   `blood bench core/session/session_bench.blood`, here and in a copy of the commit before.
4. Add the version to the list below: what we got without doing anything, and what we changed. What we could use goes under *To adopt*, with
   the place in our code that would get better. What does not concern us stays out.
5. Move `.repos/blood` along, as below, and look there for what we wait for.
6. Make it a pull request of its own. CI builds the packages for every system with it.

If something in the new version keeps us from moving, write it here, with a link to the issue at Blood, and stay on the old one.

## What is coming

`.repos/blood` is a submodule with Blood's development branch, which is called `dev`. It is there to read: what the next release will have,
how something in `std` works, and whether a fault is fixed already. Vein is built with the release in `workspace.blood` and never with this.
A clone of Vein leaves it empty, and so does CI. To fill it, or to move it to the newest commit:

```sh
git submodule update --init --remote --filter=blob:none .repos/blood
git -C .repos/blood log --oneline v0.0.30.. -- std pkg/tls     # what is new since our release, in the parts that we use
```

The second time and later, `git status` shows `.repos/blood` as changed: commit that. Without `--remote`, the first command gets the commit that
is noted here, and not the newest. Leave out the paths of the second for all of Blood, which gets a few hundred commits a day.

Git does not remove a worktree in which this is filled, unless told to with `git worktree remove --force`. That also drops what is not committed
there, so look at `git status` first.

## To adopt

- **A compiler that runs on Windows** (0.0.21, experimental). CI builds the Windows program on Linux, and tests on Windows only that the
  package installs and works. With this, the tests of `node/` could run on Windows itself. Not tried yet.

## Waiting for

- **ML-KEM**, for [#7](https://github.com/Nsttt/vein/issues/7). 0.0.30 has none in `std.crypto`, so ours is in `core/session/mlkem.blood`. Blood has an open
  pull request, [#2605](https://github.com/anomalyco/blood/pull/2605), and ours uses its names. When a release has it: remove that file, write
  `std.crypto` for `vein.mlkem`, and let `core/session/mlkem_tests.blood` and `lab/cases/mlkem.sh` go on checking it.
- **SLH-DSA.** Blood has none, and nobody has asked for one yet. Ours is in `core/session/slhdsa.blood`, and rests on `std.crypto.Sha256` alone. ML-DSA is in the pull request above. Its
  signatures have 3 KB in place of 17, but it takes arithmetic with secrets, which we did not want to write ourselves.
- **Reads through two lists.** `hosts[h].peers[slot.to_u64()].line.current` is refused with `BorrowedDef`: a number or a flag, behind a second index that is a call, in a struct that is
  not `Copy`. Bind the index to a `let` first. Inside a test only `blood test` says so, and `blood check` does not. [#1342](https://github.com/anomalyco/blood/issues/1342) is close
  to it. 0.0.24 to 0.0.28 have it.

- **A clock that counts sleep.** `Clock.now` stands still while the machine sleeps, on Linux and macOS. [#7675](https://github.com/anomalyco/blood/issues/7675) asked for one that does not, and was closed by
  a program without an answer. We compare `Clock.now` with `Clock.wall` instead ([#297](https://github.com/Nsttt/vein/issues/297)), which takes a clock that somebody sets for sleep.

## What we took

### 0.0.30, from 0.0.28

- No code of ours had to change: what broke is in packages that we do not use. All tests pass, `blood lint` warns of nothing new, and sealing or opening a packet of 1408 bytes takes as long as before.
- To build on a Mac or on Linux with an ARM processor now takes Clang 18, or the 17 of Apple. Elsewhere 16 is still enough.
- For free: more fixes in the ownership checker.

### 0.0.28, from 0.0.26

- No code of ours had to change: what broke in 0.0.27 and 0.0.28 is in packages that we do not use, and in parts of `pkg/tls` that we do not call. All tests pass, `blood lint` warns of
  the same places as before, and sealing or opening a packet of 1408 bytes takes as long as before.
- The HTTPS of the console now also does P-384, for a browser that offers neither X25519 nor P-256. Anybody who reaches the console can ask for it before they log in. The first answer
  then takes 0.17 ms in place of 0.04 on a Mac, so we left it on. `groups` of `tls.ServerConfig` would turn it off.
- WebAssembly that has trapped refuses every further call, also the one that frees memory. The demo already loads its page again after a fault. On the home page of the site the picture
  would stand still until somebody loads it again. A page that wants to go on has to make a new instance.
- Looked at and left: `tls.awslc`, the C library AWS-LC in place of Blood's own TLS. It would be a new dependency, with code in C that comes compiled, and only the console uses TLS.

### 0.0.26, from 0.0.25

- `package.blood` at the top is new, and says that `veind.main` is the program of this workspace. Blood lets only a program use the whole machine (`std.sys.Host`). A package that another
  one of the workspace depends on is none any more, unless the package at the top names it ([#8271](https://github.com/anomalyco/blood/issues/8271)). `lab/checks` depends on `veind`.
- No code had to change besides that. All tests pass, `blood lint` warns of the same places as before, and sealing or opening a packet of 1408 bytes takes as long as before.
- Looked for and not found in our code: a constant in the braces of a pattern, such as `{ LIMIT }`. That always makes a new name now, without a word from the compiler.

### 0.0.25, from 0.0.24

- No code of ours had to change, and no signature in `std` did. All tests pass, `blood lint` has nothing new to warn of, and sealing or opening a packet of 1408 bytes takes as long
  as before.
- For free: correct loops that 0.0.24 refused with `view_escapes` compile again ([#8021](https://github.com/anomalyco/blood/issues/8021)). None of ours had run into that.

### 0.0.24, from 0.0.23

- `EPERM` has a kind of its own now, `IoKind.NotPermitted`, and is no longer `Denied`
  ([#599](https://github.com/anomalyco/blood/pull/599)). Three places of ours asked for `Denied` and had a branch for all others, so the compiler said
  nothing: a port or a tun device that the system does not permit would have been called an input/output error. When Blood has a new kind, look for
  `e.kind` in `node/`, and not only at what no longer compiles.
- Blood no longer follows a checkout to a version older than 0.0.24 by itself. `tools/compare.sh` and `tools/mixed.sh` build the last release
  too, so they now name its Blood with `BLOOD_TOOLCHAIN`, and allow fetching it with `BLOOD_TOOLCHAIN_AUTO`. By hand, in a checkout of an older
  Vein: `BLOOD_TOOLCHAIN=0.0.23 BLOOD_TOOLCHAIN_AUTO=1 blood build veind.main`.
- Everything else compiles as it was and all tests pass. Sealing or opening a packet of 1408 bytes takes as long as before. `blood lint`
  has nothing new to warn of.
- Taken: `std.os.IPV6_V6ONLY`, `std.os.IPPROTO_IPV6` and `Net.set_broadcast`, where we had the numbers of each system.
- For free: more fixes in the ownership checker.

### 0.0.23, from 0.0.22

- One line of a test had to change: what is passed as `mut` has to be a variable, a field or an element now, not the result of a call.
  All tests pass, and sealing or opening a packet of 1408 bytes takes as long as before.
- For free: a loop over pairs whose outer index carries on from one round to the next no longer gives wrong results, as it could in
  0.0.21 and 0.0.22 ([#4872](https://github.com/anomalyco/blood/pull/4872)).
- What Blood has compiled is in `~/.cache/blood` now, and no longer in `.blood/` of the checkout, which can be removed. Blood does not
  drop it when a checkout is gone: `docs/compiler-workflow.md` at Blood says how to find what is left. `tools/mutate.py` therefore keeps
  that of its copies beside them, and `tools/compare.sh` compiles each version from nothing.
- Looked at and left: `Fs.lock_path`, for the lock on the users of the console. It makes a file for the lock, and one that root made would
  keep the console out.

### 0.0.22, from 0.0.19

- No code of ours had to change. All tests pass, and sealing or opening a packet of 1408 bytes takes as long as before.
- For free: fixes in the ownership checker, which is what keeps memory safe (0.0.20). A stricter `pkg/tls`, which the HTTPS of the console
  uses (0.0.21): among others, it no longer takes odd spellings of an IPv4 address for a host name (0.0.22).
- New: the pin in `workspace.blood`.
- Looked at and left: `scrypt` and `pbkdf2`, since the console hashes passwords with Argon2id. `Fs.read_regular_bounded_fd`,
  since nothing of ours reads a file that it has open already.
