# Making a release

GitHub builds and tests the packages. A person signs them, with a key that GitHub never has. So whoever breaks into the repository can
change what is offered, and cannot sign it.

## Before the first one

- `LICENSE` has to be there. Without it nobody may use the program, and the workflow refuses to go on.
- **Make the key of the releases,** on a machine of your own, and give it a good passphrase:

  ```sh
  ssh-keygen -t ed25519 -C releases@vein -f vein-release
  echo "releases@vein namespaces=\"vein-release\" $(cut -d' ' -f1,2 vein-release.pub)" >docs/release-signers
  ```

  Commit `docs/release-signers`. Keep `vein-release` off every server, with a copy in another place. Make a second key the same way, add its
  line too, and lock it away.
- **For the Mac** you need two certificates of Apple's developer program: *Developer ID Application* and *Developer ID Installer*. Without
  them the package works only from a terminal. They show your name to everybody who installs it.
- **On Windows** `install.ps1` is not signed, and Windows warns of it. Nothing here does that yet.

## Each time

1. Put the new version into `package.blood` of `core`, `node`, and into the README. Describe what changed, and above all whether old and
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
   what the workflow built from the commit that has the tag *in your copy*. Then it writes `SHA256SUMS`, signs it, checks the signature
   against `docs/release-signers`, and puts both into the draft. With certificates of Apple, it also makes the package for the Mac again,
   from that commit, and signs it:

   ```sh
   SIGN_APP="Developer ID Application: ..." SIGN_PKG="Developer ID Installer: ..." NOTARY=vein tools/release.sh v0.1.0 KEY
   ```

5. Install it on a machine of each kind, over the release before. Then publish the draft on GitHub.

## How people check it

They need `release-signers`, which is in `docs/`, and `ssh-keygen`, which macOS, Linux and Windows have. On macOS and Linux, with the name
of the file in place of `FILE`:

```sh
ssh-keygen -Y verify -f release-signers -I releases@vein -n vein-release -s SHA256SUMS.sig <SHA256SUMS && grep "  FILE$" SHA256SUMS | shasum -a 256 -c -
```

Look at the name of the file, too: it has the version that you want. It has to say `Good "vein-release" signature` **and** `FILE: OK`. On Windows, in PowerShell:

```powershell
cmd /c "ssh-keygen -Y verify -f release-signers -I releases@vein -n vein-release -s SHA256SUMS.sig < SHA256SUMS"
(Select-String -Path SHA256SUMS -Pattern "  FILE$").Line.Split(' ')[0] -eq (Get-FileHash FILE).Hash
```

This has to say `Good "vein-release" signature` and `True`.

If it does not, do not install the file. Load it again, and if it fails once more, tell us as [SECURITY.md](../SECURITY.md) says.

**What this is worth.** Whoever has `release-signers` from an earlier time, or from somewhere else, notices a release that does not
come from us. Whoever gets it for the first time from the same repository as the release does not, since somebody who took over
the repository would change both. So publish the fingerprint of the key, which `ssh-keygen -lf vein-release.pub` prints, in a second place that
has nothing to do with GitHub, such as your own site, and name that place in the README.

## When the key is lost or stolen

Go on with the second key. Take the line of the first out of `docs/release-signers`, and make a new second one.

**Everybody who kept the old file still believes the stolen key.** Nothing tells them by itself. So say it in every place where
people look: at the second place with the fingerprint, which is the one that counts, in the notes of the next release, in the README, and
as a security advisory on GitHub. Say which key is out, since when, which releases it signed that are good, and the fingerprint of the
new one. People then load `release-signers` again and compare it with that. Whoever installs seldom should look at the second place each
time.
