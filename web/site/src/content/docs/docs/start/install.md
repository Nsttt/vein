---
title: Install
description: Put Vein on Linux, macOS or Windows, update it, and take it off again.
---

Install Vein on each machine that is to be on your network. The package starts a service, which comes back after a restart.

| system | what it needs |
|---|---|
| [Debian and Ubuntu](/docs/start/install/#debian-and-ubuntu) | Debian 12, Ubuntu 24.04 or later, on x86-64 or arm64 |
| [Other Linux](/docs/start/install/#other-linux) | systemd, on x86-64 or arm64 |
| [macOS](/docs/start/install/#macos) | macOS 15 or later, on Apple silicon |
| [Windows](/docs/start/install/#windows) | Windows 10 or 11, on x86-64 with AVX2, which most processors have had since 2013 |
| [Android](/docs/machine/android/) | Android 9 or later. It has a page of its own |
| [UniFi gateways](/docs/machine/unifi/) | a recent UniFi OS. They have a page of their own |

Download the package for your system from [Get Vein](/get/). In the commands below, put its
version in the place of `VERSION`.

## Debian and Ubuntu

On a server:

```sh
sudo apt install ./vein_VERSION_amd64.deb
```

On a desktop, install [the app in the tray](/docs/machine/app/) with it:

```sh
sudo apt install ./vein_VERSION_amd64.deb ./vein-app_VERSION_all.deb
```

Not every Linux desktop shows icons in a tray. [The app](/docs/machine/app/#linux-desktops-with-and-without-a-tray) says which ones do, and what to
do on the others.

## Other Linux

Unpack the `.tar.gz`, and run this in its directory:

```sh
sudo ./install.sh
sudo ./install.sh app      # only on a desktop: the app in the tray
```

## macOS

```sh
sudo installer -pkg vein-VERSION.pkg -target /
```

The app in the menu bar comes with it. The package is not signed, so the Finder refuses to open it. The command works.

## Windows

Unpack the `.zip`. Open PowerShell with *Run as administrator*, go to the unpacked directory, and run:

```powershell
powershell -ExecutionPolicy Bypass -File install.ps1
```

The app in the tray comes with it. Windows hides new icons: click the arrow in the taskbar and drag it out.

## See whether it runs

```sh
sudo vein status
```

On Windows, leave out `sudo` here and in all other commands, and use the PowerShell that you opened as administrator.

The machine is on no network yet. Go on with [your first network](/docs/start/first-network/), or [join one](/docs/machine/app/#join-a-network) if somebody
gave you an invite.

## Update

Install the new package over the old one, with the same command. The machine keeps its identity, its networks and its settings.

**Hear of new versions.** Nothing asks for them until you turn it on, and nothing ever installs itself:

```sh
sudo vein newer         # ask once, now
sudo vein newer on      # have the app in the tray ask once a day
```

If you run a network, its page and `vein net members NETWORK` also show which members have an older version than the others.

**Check a package before you install it.** Download `vein-release.txt` and `vein-release.txt.sig` of the same release into the same
directory. Then `vein check FILE` says whether the package is ours.

## Remove

| system | keep the machine's identity | remove everything |
|---|---|---|
| Debian and Ubuntu | `sudo apt remove vein` | `sudo apt purge vein vein-app` |
| Other Linux | `sudo ./install.sh uninstall` | `sudo ./install.sh purge` |
| macOS | `sudo vein-uninstall` | `sudo vein-uninstall --purge` |
| Windows, in `C:\Program Files\Vein` | `uninstall.ps1` | `uninstall.ps1 -Purge` |

With its identity, the machine is the same member when you install Vein again. Without it, somebody has to approve it anew.

Some routers keep a port open until somebody closes it. Vein closes what it opened there when you remove it. If the router does not answer,
it says what to remove by hand. On Debian and Ubuntu this happens at `remove`. A later `purge` can only list what is left.
