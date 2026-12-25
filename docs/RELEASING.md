# Making a release

GitHub builds and tests the packages. A person signs them, with a key that GitHub never has. So whoever breaks into the repository can
change what is offered, and cannot sign it.

## Before the first one

- `LICENSE` has to be there. Without it nobody may use the program, and the workflow refuses to go on.
- **Make two keys,** on a machine of your own, each with a good passphrase:

  ```sh
  for k in vein-release vein-release-next; do ssh-keygen -t ed25519 -C releases@vein -f $k; done
  for k in vein-release vein-release-next; do
    echo "releases@vein namespaces=\"vein-release\" $(cut -d' ' -f1,2 $k.pub)"
  done >docs/release-signers
  ```

  Commit `docs/release-signers`. Whoever releases holds `vein-release`, off every server. The other one is for the day when the first is
  lost or stolen: lock it away in another place, and sign nothing with it before that. A copy of the first belongs there, too. With fewer
  than two keys the workflow and `tools/release.sh` refuse to go on, since a key that nobody has heard of before helps nobody.

  Then run `tools/release_keys.sh` and commit what it writes. It builds the public keys into the program, which `vein newer` and `vein check` need.
- **Publish both fingerprints** in a second place: [what a signature is worth](#what-a-signature-is-worth) says why.
- **For the Mac** you need two certificates of Apple's developer program: *Developer ID Application* and *Developer ID Installer*. Without
  them the package works only from a terminal. They show your name to everybody who installs it.
- **On Windows** `install.ps1` is not signed, and Windows warns of it. Nothing here does that yet.

## Each time

1. Put the new version into `package.blood` of `core` and `node`, into `VERSION` in `node/main.blood`, and into the README. Describe what changed, and above all whether old and
   new nodes understand each other.
2. Find out whether it is slower than the last release, on a Linux machine or a Mac with Docker that has little else to do:

   ```sh
   BLOOD_LINUX=DIR tools/compare.sh LAST_TAG main
   ```

   DIR has the Linux `blood` for the processor of that machine: `tools/ci/get-blood.sh DIR linux-x86_64` fills it, or `linux-arm64`. It takes about
   five minutes. If a line says WORSE, find out why before you go on, or write into the notes of the release what got slower and what people get
   for it. Before the first release there is nothing to compare with.
3. Merge that, and push a tag: `git tag v0.1.0 && git push origin v0.1.0`. The workflow *release* builds everything, runs all tests, tries
   random input for half an hour, and makes a **draft** with the packages. Nobody else sees it.
4. On your Mac, in a copy of the repository that you trust: `tools/release.sh v0.1.0 KEY`. It loads the draft and makes sure that it is
   what the workflow built from the commit that has the tag *in your copy*. Then it writes [the list](#the-list), signs it, checks the signature
   against `docs/release-signers`, and puts both into the draft. With certificates of Apple, it also makes the package for the Mac again,
   from that commit, and signs it:

   ```sh
   SIGN_APP="Developer ID Application: ..." SIGN_PKG="Developer ID Installer: ..." NOTARY=vein tools/release.sh v0.1.0 KEY
   ```

5. Install it on a machine of each kind, over the release before. Then publish the draft on GitHub.

**At least every two months,** also when there is nothing to release: `tools/release.sh renew v0.1.0 KEY`, with the newest tag. It signs the
list again with the date of today, and changes nothing else. Without that nobody can tell a quiet time from somebody who keeps the news
from them.

## The list

A release has one signed file, `vein-release.txt`, with the signature in `vein-release.txt.sig`:

```
vein-release 1
version 0.1.0
released 2026-02-03
signed 2026-04-01T09:30:00Z
debian-amd64 0123...  vein_0.1.0_amd64.deb
macos-arm64 4567...  vein-0.1.0.pkg
```

| line | what it is |
|---|---|
| 1 | the format. A program that knows only 1 takes no other |
| 2 | the version of the newest release |
| 3 | the day when its files were signed first |
| 4 | when this list was signed, in UTC |
| all others | the system, the SHA-256 of the file, two spaces, and its name |

- **Why not only the files, or their sums?** Those say that a file is ours, and not that it is the newest. Somebody could offer an old
  release with a hole in it, with every signature in order. The list with the later `signed` counts, so an old one is noticed by whoever has
  seen a newer one. By whoever has not, too, if they look at the date: a list that is older than **three months** says that somebody forgot to
  renew it, or that somebody keeps the newer ones back.
- **It is the only list.** There is no `SHA256SUMS` beside it: the sums are in it, and two lists could say different things.
- **The systems** are `debian-amd64`, `debian-arm64`, `debian-app` (the app in the tray), `linux-amd64`, `linux-arm64`, `macos-arm64` and
  `windows-amd64`. `tools/release.sh` refuses a file that belongs to none, or that has another version in its name.
- **The signature** is Ed25519, as `ssh-keygen -Y sign` makes it (`SSHSIG`, with the name space `vein-release`). A quantum computer could
  forge it. A hash-based signature beside it, such as SLH-DSA, would stand against that, and its size would not matter here. It
  waits until Blood has one, since a node could not check it before.

## How a node hears of it

`vein newer` loads the list from the newest release on GitHub, and the node says whether it names a newer version. `vein newer on` has the app in the
tray do that once a day. Until somebody turns it on, nothing asks.

- **Who asks.** Not the node. It runs with all rights, and the only HTTPS in Blood is young: whoever found a hole in that would have the machine.
  Its service may not start anything with fewer rights either, and should not get leave to. So the command asks, with the `curl` of the
  system, and as `nobody` when an administrator types it. Windows has no such user, so there use an ordinary prompt.
- **What it tells.** The request has no version, no address of the node, no name, and not even the version of `curl`. Whoever is asked sees that
  a machine asked, and its IP address. `tools/newer_test.mjs` looks at every header.
- **What counts.** The signature by one of the two keys that the program was built with. Then the date: a list that was signed before the one that the node has seen
  is refused, also after a restart, and so is one from the future. One that is older than 90 days says nothing about today, and the node says that.
- **What the node does.** It says so in `vein status`, on the page and in the app. It loads and installs nothing.

A server has no tray. There a timer does it, such as `/etc/cron.daily/vein-newer` with these two lines, and `chmod 755`:

```sh
#!/bin/sh
vein newer >/dev/null 2>&1
```

The container has no `curl`. Load the two files on its host, and hand them over:

```sh
curl -sSfLO https://github.com/Nsttt/vein/releases/latest/download/vein-release.txt -O https://github.com/Nsttt/vein/releases/latest/download/vein-release.txt.sig
docker compose cp vein-release.txt node:/tmp/ && docker compose cp vein-release.txt.sig node:/tmp/ && docker compose exec node vein newer read /tmp/vein-release.txt
```

The same works for a machine without internet: `vein newer read FILE`, with `FILE.sig` beside it.

## How people check it

**Whoever has Vein already** needs no more than that. With `vein-release.txt` and `vein-release.txt.sig` beside the package, on every system:

```sh
vein check FILE
```

It has to say `FILE is good`. The keys come from the Vein that is there, so nobody can give you false ones with the new package.

**For the first time** it takes a few more words.


They need three files beside the one that they want: `vein-release.txt` and `vein-release.txt.sig` from the release, and `release-signers`, which is
in `docs/`. And `ssh-keygen`, which macOS, Linux and Windows have. On macOS and Linux, with the name of the file in place of `FILE`:

```sh
ssh-keygen -Y verify -f release-signers -I releases@vein -n vein-release -s vein-release.txt.sig <vein-release.txt && grep "  FILE$" vein-release.txt | cut -d' ' -f2- | shasum -a 256 -c - && head -4 vein-release.txt
```

It has to say `Good "vein-release" signature` **and** `FILE: OK`. Then look at the last two lines: `signed` has to be less than three months ago.

On Windows, in PowerShell:

```powershell
cmd /c "ssh-keygen -Y verify -f release-signers -I releases@vein -n vein-release -s vein-release.txt.sig < vein-release.txt"
(Select-String -Path vein-release.txt -Pattern "  FILE$").Line.Split(' ')[1] -eq (Get-FileHash FILE).Hash
Get-Content vein-release.txt -TotalCount 4
```

This has to say `Good "vein-release" signature` and `True`, and the same holds for the date.

### When it fails

Do not install the file.

- **Another signature, or `FILE: FAILED`:** load all of them again. If it fails once more, tell us as [SECURITY.md](../SECURITY.md) says.
- **The date is older than three months:** look at the releases of the repository from another network. If there is a newer one, somebody keeps
  it from you. If not, we forgot to renew the list: tell us, in an issue.

### What a signature is worth

Whoever has `release-signers` from an earlier time, or from somewhere else, notices a release that does not
come from us. Whoever gets it for the first time from the same repository as the release does not, since somebody who took over
the repository would change both. So publish the fingerprints of both keys, which `ssh-keygen -lf vein-release.pub` prints, in a second place that
has nothing to do with GitHub, such as your own site, and name that place in the README.

## When the key is lost or stolen

Go on with the second key, which people know already, and make a new second one. If the first is only lost, its line can stay, and
`renew` works with the other key. If it is stolen, take its line out of `docs/release-signers` and make a new release: `renew` then no longer
trusts what the first key has signed.

**Everybody who kept the old file still believes the stolen key.** Nothing tells them by itself. So say it in every place where
people look: at the second place with the fingerprint, which is the one that counts, in the notes of the next release, in the README, and
as a security advisory on GitHub. Say which key is out, since when, which releases it signed that are good, and the fingerprint of the
new one. People then load `release-signers` again and compare it with that. Whoever installs seldom should look at the second place each
time.
