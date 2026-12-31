# Making a release

GitHub builds and tests the packages. A person signs them, with a key that GitHub never has. So whoever breaks into the repository can
change what is offered, and cannot sign it.

**A release can also go out without a signature,** as 0.1.0 did. Its packages and its image work like any other. But `vein check` and `vein newer` have nothing to go by,
`tools/apt.sh` takes no such release, [the scripts that install Vein](#the-scripts-that-install-vein) refuse it, and nobody can tell its files from others that somebody put there who broke into the repository. Then leave out step 4 below.

| | who | what |
|---|---|---|
| 1 | `release-please.yml` | keeps a pull request open with the next version and `CHANGELOG.md`, by the commits on `main` |
| 2 | a person | merges it |
| 3 | `release-please.yml`, `release.yml` | make the tag and a draft, build and test everything, and put the packages into the draft |
| 4 | a person | signs the draft, tries it and publishes it |
| 5 | `image.yml` | puts [the image of the container](#the-image-of-the-container) into the registry of GitHub, and then has Cloudflare put [the site](#the-site) online |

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
  Until both keys are there, `release-please.yml` proposes no release, and says so in its run.
- **Make two quantum-safe keys** beside them, with OpenSSL 3.5 or later. The SSH keys could be forged with a large quantum computer, and these could not:

  ```sh
  for k in vein-release vein-release-next; do
    openssl genpkey -algorithm SLH-DSA-SHA2-128s -aes-256-cbc -out $k.slh
    echo "# vein-release slh-dsa-sha2-128s $(openssl pkey -in $k.slh -pubout -outform DER | tail -c 32 | openssl base64)"
  done >>docs/release-signers
  ```

  Commit the file, run `tools/release_keys.sh` and commit what that writes. Keep `vein-release.slh` beside `vein-release`, since `tools/release.sh` looks for it there, and
  each `next` with the other one. **From then on a list needs a signature of each kind,** and a Vein that was built with these keys takes no other. Do it early: a key only
  helps the machines that had it before somebody could forge the other one. The lines are comments to `ssh-keygen`, which does not know such keys.
- **Let the workflows open pull requests:** in the settings of the repository, under *Actions* and *General*, turn on *Allow GitHub Actions to create
  and approve pull requests*.
- **Publish both fingerprints** in a second place: [what a signature is worth](#what-a-signature-is-worth) says why.
- **For the apt repository, make two keys more.** apt knows OpenPGP and not the signatures of `ssh-keygen`. The same holds for them: one in use, one locked
  away, off every server.

  ```sh
  for k in vein-apt vein-apt-next; do gpg --quick-generate-key "$k <releases@vein>" ed25519 sign never; done
  gpg --armor --export "=vein-apt <releases@vein>" "=vein-apt-next <releases@vein>" >docs/apt-keys.asc
  ```

  Commit `docs/apt-keys.asc`, and publish the fingerprints beside the others.
- **The common hearts:** the signed file `aorta` is `packaging/aorta`. After a change to the list, commit the new one there. Every package and the apps for phones then bring it, and a machine that has never run
  Vein starts with those hearts. The file is public. `aorta.json` and `aorta-next.json`, which can change it, never go into the repository.
  **Look at the common hearts when a release raises a version in `core/types.blood`.** Two nodes talk only if the `PROTOCOL_VERSION` of each is at least the `OLDEST_VERSION` of the
  other. If the hearts would no longer reach the new release, update them together with it. Those who stay on a version that the hearts no longer take are cut off then.
- **For the app for Android** there is one key, and there can never be another: a phone takes an update only from the key that it knows. It was made with
  `app/android/new_key.sh app/android/signer.pem | PROGRAM`, where PROGRAM puts what it reads into a password manager. So the private key was never on a disk. `app/android/signer.pem`
  is its certificate, which is public. Keep a second copy of the key somewhere else: without it nobody can update the app on any phone again. It is RSA, because no Android can
  check a signature that would last against a quantum computer. [The list](#the-list) has the sum of the file, and a signature of each kind.
- **For the Mac** you need two certificates of Apple's developer program: *Developer ID Application* and *Developer ID Installer*. Without
  them the package works only from a terminal. They show your name to everybody who installs it.
- **On Windows** neither the `.msi` nor `install.ps1` is signed. So Windows warns before it opens the `.msi`, and names no publisher when it asks for the rights of an
  administrator. A certificate for that costs money each year, and nothing here signs with one yet.

## Each time

1. Look at the pull request *chore: release VERSION*. It puts the version into `package.blood` of `core` and `node`, into `VERSION` in `node/main.blood` and into
   `web/site/src/data/release.json` for the site, and it grows with each commit on `main`. The commits say which version is next: with `fix:` or `perf:` the last number goes up, with `feat:` the one in the middle, and
   `feat!:` is for what old nodes do not understand. Before 1.0.0 that also raises the one in the middle. For another version, push a commit with the line
   `Release-As: 0.3.0` at the end of its message. The tests of this pull request wait until you click *Approve workflows to run*.
2. Find out whether it is slower than the last release, on a Linux machine or a Mac with Docker that has little else to do:

   ```sh
   BLOOD_LINUX=DIR tools/compare.sh LAST_TAG main
   ```

   DIR has the Linux `blood` for the processor of that machine: `tools/ci/get-blood.sh DIR linux-x86_64` fills it, or `linux-arm64`. It takes about
   five minutes. If a line says WORSE, find out why before you go on, or write into the notes of the release what got slower and what people get
   for it. Before the first release there is nothing to compare with.

   Then see whether the two share a network, and whether an update keeps what a machine had. CI does this too:

   ```sh
   BLOOD_LINUX=DIR tools/mixed.sh
   ```

   It takes the last release and what is checked out. Without a release before, it says NOT TESTED and ends with 3: then name two commits.
3. Merge it. That makes the tag, such as `v0.1.0`, and a **draft** of the release, which nobody else sees. The workflow *release* then builds everything, runs all
   tests, tries random input on six machines, as much as one would in an hour, and puts the packages into the draft. If it breaks off for a reason that has nothing to do with the code, run its
   failed jobs again. If the code is at fault, delete the draft, leave the tag, and mend it on `main`: the next pull request has the next version.
4. On your Mac, in a copy of the repository that you trust: `git pull --tags`, and then `tools/release.sh v0.1.0 KEY`. It loads the draft and makes sure that it is
   what the workflow built from the commit that has the tag *in your copy*. Then it writes [the list](#the-list), signs it, checks the signature
   against `docs/release-signers`, and puts both into the draft. With certificates of Apple, it also makes the package for the Mac again,
   from that commit, and signs it:

   ```sh
   SIGN_APP="Developer ID Application: ..." SIGN_PKG="Developer ID Installer: ..." NOTARY=vein tools/release.sh v0.1.0 KEY
   ```

   The app for Android is made in the same way, with its key in `SIGN_APK_KEY`. Without that the release has no app. Let the password manager put the key into the environment of this one
   command, so that it is in no file and in no history. This takes the tools of Android, as [ANDROID.md](ANDROID.md#build-it) lists them. With
   [botwarden](https://github.com/Nsttt/botwarden), where ITEM is what `botwarden find` prints for the key:

   ```sh
   botwarden run --env "SIGN_APK_KEY=ITEM" -- tools/release.sh v0.1.0 KEY
   ```

   All in one: what is made here has to be made in the same call, since each call signs the list anew.

5. Install it on a machine of each kind, over the release before. Write into the notes of the draft whether old and new nodes understand each other. Then publish
   it on GitHub. That starts the workflow *image*. After the first release, make the package `vein` public in its settings on GitHub: a new one is private.

6. Make the [apt repository](#the-apt-repository) again from the release, and put it on its web server.
7. See that the workflow *image* is green. Its last job waits until [the site](#the-site) offers the new version.

**At least every two months,** also when there is nothing to release: `tools/release.sh renew v0.1.0 KEY`, with the newest tag. It signs the
list again with the date of today, and changes nothing else. Then load the release and make the apt repository again. Without that nobody can tell a quiet time from somebody who keeps the news
from them. After 90 days the scripts that install Vein refuse the list too, so nobody could install it with one command then.

## The image of the container

`ghcr.io/nsttt/vein` has an image for each release, under its version and, for the newest, as `latest`. Both are for amd64 and arm64. `image.yml` makes them once the
release is published. It takes the program from the `.tar.gz` of the release. If the release is signed, that has to be on the signed list. To make the image again with the
newest packages of Debian: `gh workflow run image.yml -f tag=v0.1.0`.

**Nobody signs the image itself.** GitHub makes it, so whoever breaks into the repository could put another one there. Whoever wants to rule that out loads the `.tar.gz` for
the own processor, checks it as [below](#how-people-check-it), puts it into `out/linux`, and runs `packaging/container/build.sh`.

## The site

It goes online by itself, as the last step of the workflow *image*: the site offers a release only when people can get all of it. No merge changes it. [What `main` has](../web/site/README.md)
is at an address of its own before that.

```mermaid
sequenceDiagram
  participant P as A person
  participant G as image.yml at GitHub
  participant C as Cloudflare
  P->>G: publishes the signed release
  G->>G: pushes the image
  G->>C: asks for a build of main (SITE_HOOK)
  C->>C: is the newest release newer than the site, signed, and can people load it?
  C->>C: is its tag on main?
  C->>C: builds what has the tag, and puts it online
  G->>C: waits until install.sh names the version
```

`web/site/scripts/ask.mjs` is the part at GitHub, and `online.mjs` beside it the part at Cloudflare. GitHub has no login for Cloudflare, only the secret `SITE_HOOK`: an address that starts a build of `main`, and does nothing else.

**To set it up,** at Cloudflare, under *Settings* and *Builds* of the Worker `vein-site`: the deploy command is `pnpm run online`, and a deploy hook for the branch `main` gives the address. Put that into
the secrets of the repository as `SITE_HOOK`, with `gh secret set SITE_HOOK`, which asks for it. Without the secret, the workflow says that the site is still to be put online.

**By hand:** `pnpm run deploy` in `web/site`, on the commit that has the tag. It refuses until the release is published and signed, and anybody can fetch the image. For a mistake on the site that cannot wait for the
next release, this puts what is checked out online.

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
- **The systems** are `debian-amd64`, `debian-arm64`, `debian-app` (the app in the tray), `linux-amd64`, `linux-arm64`, `macos-arm64`,
  `windows-amd64` (the `.zip`), `windows-msi` and `android-arm64`. `tools/release.sh` refuses a file that belongs to none, or that has another version in its name.
- **The signature** is Ed25519, as `ssh-keygen -Y sign` makes it (`SSHSIG`, with the name space `vein-release`). Behind it, in the same file, is one of SLH-DSA-SHA2-128s
  (FIPS 205) with the context `vein-release`, once `docs/release-signers` has a key for that. It rests on SHA-256 alone, so a quantum computer is not known to forge it.
  `vein check`, `vein newer` and `tools/release.sh` want both. The command with `ssh-keygen` below looks at the first one only, and so do `tools/apt.sh` and the workflow for the image.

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

## The scripts that install Vein

`curl -fsSL https://vein.nstlopez.com/install.sh | sudo sh`, and `irm https://vein.nstlopez.com/install.ps1 | iex` on Windows. They are in `packaging/get/`, and
`web/site/scripts/sources.mjs` puts the lines of `docs/release-signers` into them when it builds the site.

- **They ask GitHub for the newest release**, so a new one needs no change to them. It has to be signed, less than 90 days ago, and no older than the one in
  `web/site/src/data/release.json`. So [the site](#the-site) goes online after the release is published.
- **The keys come from the site and the packages from GitHub.** So whoever can only change a release cannot pass off a package as ours. Whoever can push to the repository can: Cloudflare builds the site from it, with
  a login that may change the site. Machines that have Vein already are safe from that, since `vein check` and `vein newer` go by the keys in the program.
- **They look at the first signature only,** as `ssh-keygen` does. A system has nothing that could check the quantum-safe one. `vein check` does, on a machine that has Vein.
- **After a change of the keys** put the site online again, or the scripts refuse what the new key has signed.

`packaging/get/test.sh` installs with it on Linux and has it refuse releases that somebody changed. `packaging/get/test-mac.sh` and `packaging/get/test.ps1` do so in CI, on machines that
can be thrown away.

## The apt repository

`tools/apt.sh` makes one for Debian and Ubuntu, for amd64 and arm64, with the app in the tray. It is a directory of plain files, for any web server or any
host of static pages:

```sh
gh release download v0.1.0 -D release
tools/apt.sh release repository "=vein-apt <releases@vein>"
```

It checks the signed list of the release first, and takes only what is on it. Then it signs the repository and reads it as apt will. Put all of `repository` at
its address, and `dists` last. What is there of the version before may stay for a day, for machines that are just loading it.

People add it once, with the address in place of `ADDRESS`:

```sh
sudo install -d /etc/apt/keyrings
sudo curl -sSf https://ADDRESS/vein.pgp -o /etc/apt/keyrings/vein.pgp
gpg --show-keys --with-fingerprint /etc/apt/keyrings/vein.pgp       # compare with the fingerprints in the second place
sudo tee /etc/apt/sources.list.d/vein.sources <<END
Types: deb
URIs: https://ADDRESS
Suites: stable
Components: main
Signed-By: /etc/apt/keyrings/vein.pgp
END
sudo apt update && sudo apt install vein            # on a desktop also vein-app
```

After that, Vein comes with `sudo apt upgrade` like everything else. The key counts for this repository alone, and this repository can still replace any package
of the system, as every repository can.

apt refuses the repository 90 days after it was made, and says so at each `apt update`. That is on purpose: somebody between a machine and the server could
otherwise show it the same old one for ever. apt also keeps the newer one when it is shown an older one later.

`packaging/linux/apt_test.sh` goes all the way in a container, from adding the repository to an update that keeps identity, networks and settings,
and has apt refuse one that a stranger signed, one that has run out, and one with a changed package.

**If a key of the repository is lost or stolen,** sign with the second one, which every machine has already. Then make a new second one, and ask people to load
`vein.pgp` again: until then their machines still believe a stolen key.

## Updating on the other systems

There is nothing that updates by itself. [The scripts](#the-scripts-that-install-vein) update, too. By hand, load the new package, `vein check FILE`, and install it over the old one. The service starts again with
the new program, so the network is away for a second or two. Identity, networks and settings are in the state directory, which no package touches.

| | update | tested by |
|---|---|---|
| Debian, Ubuntu without the repository | `sudo apt install ./vein_VERSION_amd64.deb`, on a desktop with `./vein-app_VERSION_all.deb` too | `packaging/linux/test.sh` |
| Other Linux with systemd | unpack the `.tar.gz`, then `sudo ./install.sh`, and `sudo ./install.sh app` if the app is there | `packaging/linux/test.sh` |
| UniFi gateways | unpack the `.tar.gz` for arm64, then `./install.sh`, which keeps everything in `/data/vein` there | `packaging/linux/test.sh`, on a system that imitates one |
| macOS | `sudo installer -pkg vein-VERSION.pkg -target /` | `tools/ci/update-mac.sh`, in CI only, since it installs Vein |
| Windows | open the new `.msi` | `packaging/windows/msi_test.ps1` |
| Windows, with the `.zip` | unpack it, then `powershell -ExecutionPolicy Bypass -File install.ps1` as administrator | `packaging/windows/test.ps1` |
| The container | `docker compose pull`, or build the new image, then `docker compose up -d`. The keys are in its volumes | `packaging/container/test.sh` |

Not all machines have to be updated at once. `lab/cases/mixed.sh` has the last release and the new one on one network, first with a new member among old ones, and then
with the heart, the controller and the other member updated one after the other. At each step they reach each other, directly and through the
heart, and hear of a change that the controller makes.

To go back, install the older package the same way. The same lab tries that with a member. Read the notes of the release first: they say when that does not work.

## Building a release again

Nobody has to believe that a package was made from the code of its tag: whoever builds it again gets the same bytes.

```sh
git checkout v0.1.0
tools/ci/get-blood.sh DIR linux-x86_64                      # or linux-arm64, for the processor of your machine
BLOOD_LINUX=DIR packaging/linux/build.sh
tools/repeat.sh out/linux/vein_0.1.0_amd64.deb THEIRS.deb   # says SAME, INSIDE or DIFFERENT
```

`tools/repeat.sh linux`, `macos` or `windows` builds a commit twice, with a minute between, in another directory, time zone and `umask`, and compares. This is what
it says:

| package | |
|---|---|
| `.deb` for both processors, `vein-app` | the same, byte for byte. CI looks at one of them for every change |
| `.tar.gz` for both processors | the same, byte for byte |
| `.zip` for Windows | the same, byte for byte |
| `.msi` for Windows | every file in it is the one of the `.zip`, and `msi.ps1`. The file around them is not the same: `wixl` writes the time and an ID that it draws into it |
| `.pkg` for the Mac | every file in it is the same, with its rights. The file around them is not: `pkgbuild` and `productbuild` write the time of the build into it, and nothing tells them another one. With certificates of Apple there are also signatures with a time that Apple gives |
| the image of the container | not the same, and not on the signed list. It takes the newest packages of Debian on the day when it is built. The program in it is the one of the `.tar.gz` |

It does not matter whether your machine has an arm64 or an x86-64 processor. By itself Blood makes a program for its own processor in another way than
one for another, so `packaging/linux/build.sh` has it make both as if for another one. The container of the labs links them, and the program for Windows
too. Set `BLOOD_LINUX` there as well: without it your machine links that program with what it has, and it is another one.

To see whether CI made the same as you, build the commit that it built. For a pull request that is the merge commit that its log names, and not the last one
of the branch. The sums are in the log of the jobs *Linux packages* and *Windows package*, on the lines that start with `built`.

It takes the same tools, too:

- **Blood** is pinned, with its checksum. So are the C# compiler, the driver and all else that `packaging/windows/build.sh` loads, but not the libraries of the
  Windows SDK, which `xwin` loads in the version that is current.
- **Clang and the libraries for Linux** come from Debian 13 in `lab/Dockerfile`, in the version of the day. An update there can change the program.
  Then compare with an image of the day of the release, or see with `tools/repeat.sh MINE THEIRS` that nothing but `vein` differs.
- **On a Mac** the version of Xcode counts, for the app and for `vein`. The log of the workflow names its runner.

All files in a package have the time of the commit (`packaging/when.sh`). `SOURCE_DATE_EPOCH` sets another one.

## When the key is lost or stolen

Go on with the second key, which people know already, and make a new second one. If the first is only lost, its line can stay, and
`renew` works with the other key. If it is stolen, take its line out of `docs/release-signers` and make a new release: `renew` then no longer
trusts what the first key has signed.

**Everybody who kept the old file still believes the stolen key.** Nothing tells them by itself. So say it in every place where
people look: at the second place with the fingerprint, which is the one that counts, in the notes of the next release, in the README, and
as a security advisory on GitHub. Say which key is out, since when, which releases it signed that are good, and the fingerprint of the
new one. People then load `release-signers` again and compare it with that. Whoever installs seldom should look at the second place each
time.
