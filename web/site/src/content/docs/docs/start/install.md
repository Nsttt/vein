---
title: Install Vein
description: Install, verify, update or remove Vein on Linux, macOS or Windows.
---

Install Vein on each machine that is to be on your network. One command does it, and starts a service that comes back after a restart.

| system | what it needs |
|---|---|
| [Linux](/docs/start/install/#linux) | Debian 12, Ubuntu 24.04 or later, or another Linux with systemd, on x86-64 or arm64 |
| [macOS](/docs/start/install/#macos) | macOS 15 or later, on Apple silicon |
| [Windows](/docs/start/install/#windows) | Windows 10 or 11, on x86-64 with AVX2, which most processors have had since 2013 |
| [Docker](/docs/network/console/) | for the controller, with or without its page. It has a page of its own |
| [Android](/docs/machine/android/) | Android 9 or later. It has a page of its own |
| [UniFi gateways](/docs/machine/unifi/) | a recent UniFi OS. They have a page of their own |
| [TrueNAS](/docs/machine/truenas/) | it takes Vein as an app. It has a page of its own |

## Linux

On a server:

```sh
curl -fsSL https://vein.nstlopez.com/install.sh | sudo sh
```

On a desktop, this installs [the desktop app](/docs/machine/app/) with it:

```sh
curl -fsSL https://vein.nstlopez.com/install.sh | sudo sh -s -- app
```

Not every Linux desktop shows icons in a tray. [The app](/docs/machine/app/#linux-desktops-with-and-without-a-tray) says which ones do, and what to
do on the others.

## macOS

In the Terminal:

```sh
curl -fsSL https://vein.nstlopez.com/install.sh | sudo sh
```

The app in the menu bar comes with it.

## Windows

1. Download `vein-VERSION.msi` from [Get Vein](/get/) and open it.
2. Windows may say that it protected your PC, since it does not know who made the file. Click *More info*, then *Run anyway*.
3. Allow Vein to make changes. When it is done, the app opens its window by itself.

The app in the tray comes with it. Windows hides new icons: click the arrow in the taskbar and drag it out.

**With a command,** on a server for example. Open PowerShell with *Run as administrator*, and run:

```powershell
irm https://vein.nstlopez.com/install.ps1 | iex
```

The command checks our signature with the OpenSSH client of Windows, version 8.1 or later. The first releases of Windows 10 have an older one, or none.
Take the `.msi` there.

<a id="see-whether-it-runs"></a>

## Check the service status

```sh
sudo vein status
```

On Windows, leave out `sudo` here and in all other commands, and use the PowerShell that you opened as administrator.

The machine is on no network yet. Go on with [your first network](/docs/start/first-network/), or [join one](/docs/machine/app/#join-a-network) if somebody
gave you an invite.

## Update

Run the command for your system again, or open the new `.msi` on Windows. The machine keeps its identity, its networks and its settings.

**Hear of new versions.** Nothing asks for them until you turn it on, and nothing ever installs itself:

```sh
sudo vein newer         # ask once, now
sudo vein newer on      # have the app in the tray ask once a day
```

If you run a network, its page and `vein net members NETWORK` also show which members have an older version than the others.

<a id="what-the-command-does"></a>

## Package verification

It loads the list of the newest release from GitHub and checks our signature on it. Then it loads the package for your system, compares it with that
list, and installs it. If something does not fit, it says so and installs nothing.

To read the script first, open [install.sh](https://vein.nstlopez.com/install.sh) or [install.ps1](https://vein.nstlopez.com/install.ps1) in the browser.

## Install a package by hand

Download the package for your system from [Get Vein](/get/), and put its version in the place of `VERSION`. A machine without internet takes it the
same way.

| system | command |
|---|---|
| Debian and Ubuntu | `sudo apt install ./vein_VERSION_amd64.deb`, on a desktop with `./vein-app_VERSION_all.deb` behind it |
| Other Linux | unpack the `.tar.gz`, then `sudo ./install.sh` in its directory, and `sudo ./install.sh app` on a desktop |
| macOS | `sudo installer -pkg vein-VERSION.pkg -target /` |
| Windows | `msiexec /i vein-VERSION.msi`, as administrator. Or unpack the `.zip`, then `powershell -ExecutionPolicy Bypass -File install.ps1` in its directory, as administrator |

**Check it first.** Download `vein-release.txt` and `vein-release.txt.sig` of the same release into the same directory. On a machine that has Vein
already, `vein check FILE` says whether the package is ours.

## Remove

| system | keep the machine's identity | remove everything |
|---|---|---|
| Debian and Ubuntu | `sudo apt remove vein` | `sudo apt purge vein`, on a desktop `sudo apt purge vein vein-app` |
| Other Linux, in the unpacked `.tar.gz` | `sudo ./install.sh uninstall` | `sudo ./install.sh purge` |
| macOS | `sudo vein-uninstall` | `sudo vein-uninstall --purge` |
| Windows, with the `.msi` | *Vein* under *Installed apps* in the settings of Windows | `uninstall.ps1 -Purge` in `C:\Program Files\Vein` first, then the same |
| Windows, with the command or the `.zip` | `uninstall.ps1` in `C:\Program Files\Vein` | `uninstall.ps1 -Purge` there |

With its identity, the machine is the same member when you install Vein again. Without it, somebody has to approve it anew.

Some routers keep a port open until somebody closes it. Vein closes what it opened there when you remove it. If the router does not answer,
it says what to remove by hand. On Debian and Ubuntu this happens at `remove`. A later `purge` can only list what is left.
