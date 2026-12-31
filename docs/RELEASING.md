# Making a release

Merge the pull request *chore: release VERSION*. GitHub does all the rest.

| | who | what |
|---|---|---|
| 1 | `release-please.yml` | keeps a pull request open with the next version and `CHANGELOG.md`, by the commits on `main` |
| 2 | a person | merges it |
| 3 | `release-please.yml` | makes the tag and a draft of the release |
| 4 | `release.yml` | builds and tests everything, signs the app for Android, makes [the list](#the-list) and [the proof of where each file comes from](#how-people-check-it), and publishes the release |
| 5 | `image.yml` | puts [the image of the container](#the-image-of-the-container) into the registry of GitHub, and then has Cloudflare put [the site](#the-site) online |

Nobody signs a release with a key of ours. [Why](adr/0009-github-vouches-for-releases.md).

## Before the first one

- `LICENSE` has to be there. Without it nobody may use the program, and the workflow refuses to go on.
- **Protect the account at GitHub,** with a passkey. Whoever has it can publish a release, and change the site.
- **Let the workflows open pull requests:** in the settings of the repository, under *Actions* and *General*, turn on *Allow GitHub Actions to create
  and approve pull requests*.
- **For the apt repository, make two keys,** if there is to be one. apt takes nothing without a signature of OpenPGP. One is in use. The other one is for the day when the first is lost or stolen:
  lock it away in another place, off every server.

  ```sh
  for k in vein-apt vein-apt-next; do gpg --quick-generate-key "$k <releases@vein>" ed25519 sign never; done
  gpg --armor --export "=vein-apt <releases@vein>" "=vein-apt-next <releases@vein>" >docs/apt-keys.asc
  ```

  Commit `docs/apt-keys.asc`, and publish the fingerprints in a second place that has nothing to do with GitHub.
- **The common hearts:** the signed file `aorta` is `packaging/aorta`. After a change to the list, commit the new one there. Every package and the apps for phones then bring it, and a machine that has never run
  Vein starts with those hearts. The file is public. `aorta.json` and `aorta-next.json`, which can change it, never go into the repository.
  **Look at the common hearts when a release raises a version in `core/types.blood`.** Two nodes talk only if the `PROTOCOL_VERSION` of each is at least the `OLDEST_VERSION` of the
  other. If the hearts would no longer reach the new release, update them together with it. Those who stay on a version that the hearts no longer take are cut off then.
- **For the app for Android** there is one key, and there can never be another: a phone takes an update only from the key that it knows. It was made with
  `app/android/new_key.sh app/android/signer.pem | PROGRAM`, where PROGRAM puts what it reads into a password manager. `app/android/signer.pem` is its certificate, which is public.
  `release.yml` signs with it, so it is also in the secret `SIGN_APK_KEY` of the repository: `gh secret set SIGN_APK_KEY` asks for it. Without the secret `release-please.yml` proposes no release.
  Keep the one in the password manager, and a second copy somewhere else: GitHub shows a secret to nobody, and without the key nobody can update the app on any phone again.
  It is RSA, because no Android can check a signature that would last against a quantum computer.
- **For the Mac** the package works only from a terminal, since Apple does not know who made it. Two certificates of Apple's developer program would change that, *Developer ID Application* and
  *Developer ID Installer*, which show your name to everybody who installs it. `packaging/macos/build.sh` can sign with them, and `release.yml` does not do so yet.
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
3. Merge it. The workflow *release* builds everything, runs all tests, tries random input on six machines, as much as one would in an hour, and publishes the release with its packages.
   If it breaks off for a reason that has nothing to do with the code, run its failed jobs again. If the code is at fault, delete the draft, leave the tag, and mend it on `main`: the next pull request has the next version.
4. See that the workflow *image* is green. Its last job waits until [the site](#the-site) offers the new version. After the first release, make the package `vein` public in its settings on GitHub: a new one is private.
5. Install it on a machine of each kind, over the release before. If something is wrong, mend it on `main` and make the next release: what people have loaded does not change any more.
6. If there is an [apt repository](#the-apt-repository), make it again from the release, and put it on its web server.

## The image of the container

`ghcr.io/nsttt/vein` has an image for each release, under its version and, for the newest, as `latest`. Both are for amd64 and arm64. `image.yml` makes them once the
release is published. It takes the program from the `.tar.gz` of the release, if GitHub [has the proof](#how-people-check-it) that `release.yml` has built it from that tag. To make the image again with the
newest packages of Debian: `gh workflow run image.yml -f tag=v0.3.0`.

**Nobody signs the image itself.** GitHub makes it, so whoever breaks into the repository could put another one there. Whoever wants to rule that out loads the `.tar.gz` for
the own processor, checks it as [below](#how-people-check-it), puts it into `out/linux`, and runs `packaging/container/build.sh`.

## The site

It goes online by itself, as the last step of the workflow *image*: the site offers a release only when people can get all of it. No merge changes it. [What `main` has](../web/site/README.md)
is at an address of its own before that.

```mermaid
sequenceDiagram
  participant R as release.yml at GitHub
  participant G as image.yml at GitHub
  participant C as Cloudflare
  R->>G: has published the release
  G->>G: pushes the image
  G->>C: asks for a build of main (SITE_HOOK)
  C->>C: is the newest release newer than the site, and can people load it?
  C->>C: is its tag on main?
  C->>C: builds what has the tag, and puts it online
  G->>C: waits until install.sh names the version
```

`web/site/scripts/ask.mjs` is the part at GitHub, and `online.mjs` beside it the part at Cloudflare. GitHub has no login for Cloudflare, only the secret `SITE_HOOK`: an address that starts a build of `main`, and does nothing else.

**To set it up,** at Cloudflare, under *Settings* and *Builds* of the Worker `vein-site`: the deploy command is `pnpm run online`, and a deploy hook for the branch `main` gives the address. Put that into
the secrets of the repository as `SITE_HOOK`, with `gh secret set SITE_HOOK`, which asks for it. Without the secret, the workflow says that the site is still to be put online.

**By hand:** `pnpm run deploy` in `web/site`, on the commit that has the tag. It refuses until the release is published, and anybody can fetch the image. For a mistake on the site that cannot wait for the
next release, this puts what is checked out online.

## The list

A release has a file that says what is in it, `vein-release.txt`. `tools/release_list.sh` makes it:

```
vein-release 2
version 0.1.0
released 2026-02-03
debian-amd64 0123...  vein_0.1.0_amd64.deb
macos-arm64 4567...  vein-0.1.0.pkg
```

| line | what it is |
|---|---|
| 1 | the format. A program that knows only 2 takes no other |
| 2 | the version |
| 3 | the day when it came out, in UTC |
| all others | the system, the SHA-256 of the file, two spaces, and its name |

- **What it is for.** The scripts that install Vein read which file they want and notice one that broke on the way. `vein newer` reads the version.
- **What it is not.** It proves nothing: whoever can change a package of the release can change the list too.
- **The systems** are `debian-amd64`, `debian-arm64`, `debian-app` (the app in the tray), `linux-amd64`, `linux-arm64`, `macos-arm64`,
  `windows-amd64` (the `.zip`), `windows-msi` and `android-arm64`. A release has to have all of them, or `release.yml` does not publish it.

## How a node hears of it

`vein newer` loads the list from the newest release on GitHub, and the node says whether it names a newer version. `vein newer on` has the app in the
tray do that once a day. Until somebody turns it on, nothing asks.

- **Who asks.** Not the node. It runs with all rights, and the only HTTPS in Blood is young: whoever found a hole in that would have the machine.
  Its service may not start anything with fewer rights either, and should not get leave to. So the command asks, with the `curl` of the
  system, and as `nobody` when an administrator types it. Windows has no such user, so there use an ordinary prompt.
- **What it tells.** The request has no version, no address of the node, no name, and not even the version of `curl`. Whoever is asked sees that
  a machine asked, and its IP address. `tools/newer_test.mjs` looks at every header.
- **What counts.** What the list says, as it comes over HTTPS from GitHub. Whoever may use the app on a machine can hand the node a list too, and so have it name a version that does not exist.
- **What the node does.** It says so in `vein status`, on the page and in the app. It loads and installs nothing.

A server has no tray. There a timer does it, such as `/etc/cron.daily/vein-newer` with these two lines, and `chmod 755`:

```sh
#!/bin/sh
vein newer >/dev/null 2>&1
```

The container has no `curl`. Load the list on its host, and hand it over:

```sh
curl -sSfLO https://github.com/Nsttt/vein/releases/latest/download/vein-release.txt
docker compose cp vein-release.txt node:/tmp/ && docker compose exec node vein newer read /tmp/vein-release.txt
```

The same works for a machine without internet: `vein newer read FILE`.

## How people check it

GitHub keeps a proof for each file of a release: which workflow of which repository has built it, from which commit. With the [program of GitHub](https://cli.github.com):

```sh
gh attestation verify FILE --repo Nsttt/vein
```

It says `Verification succeeded!`, or that there is no such proof. Then do not install the file, and tell us as [SECURITY.md](../SECURITY.md) says. `--signer-workflow Nsttt/vein/.github/workflows/release.yml` asks for that
workflow too, and `--source-ref refs/tags/v0.1.0` for the tag. `tools/built_from.sh` does both, for the image and for the apt repository. Releases before 0.3.0 have no such proof.

**What it is worth.** Somebody who changes a file of a release cannot make a proof for it. Somebody who can push to the repository can, since then our own workflow builds what they want. Then the proof names
the commit, and everybody can read that. Whoever wants to rely on nobody [builds the release again](#building-a-release-again).

## The scripts that install Vein

`curl -fsSL https://vein.nstlopez.com/install.sh | sudo sh`, and `irm https://vein.nstlopez.com/install.ps1 | iex` on Windows. They are in `packaging/get/`, and
`web/site/scripts/sources.mjs` puts the version of the site into them when it builds that.

- **They ask GitHub for the newest release**, so a new one needs no change to them. It must be no older than the one in `web/site/src/data/release.json`. So [the site](#the-site) goes online after the release is published.
- **They compare the package with [the list](#the-list).** That notices a file that broke on the way, and nobody who can change the release.

`packaging/get/test.sh` installs with it on Linux and has it refuse releases that somebody changed. `packaging/get/test-mac.sh` and `packaging/get/test.ps1` do so in CI, on machines that
can be thrown away.

## The apt repository

`tools/apt.sh` makes one for Debian and Ubuntu, for amd64 and arm64, with the app in the tray. It is a directory of plain files, for any web server or any
host of static pages:

```sh
gh release download v0.1.0 -D release
tools/apt.sh release repository "=vein-apt <releases@vein>"
```

It takes only what is on the list of the release, and [what GitHub says](#how-people-check-it) that `release.yml` has built from its tag. Then it signs the repository and reads it as apt will. Put all of `repository` at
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

There is nothing that updates by itself. [The scripts](#the-scripts-that-install-vein) update, too. By hand, load the new package and install it over the old one. The service starts again with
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
| the image of the container | not the same. It takes the newest packages of Debian on the day when it is built. The program in it is the one of the `.tar.gz` |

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
