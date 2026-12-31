---
title: Desktop app
description: Join or leave networks and change local permissions from the desktop app on Linux, macOS and Windows.
---

Use the desktop app to manage this machine's connection to each network.
To approve machines or edit network rules, open the [controller's web console](/docs/network/controller-screenshots/).
For a server without a desktop, use the [CLI](/docs/reference/commands/). For a phone, see the [Android app](/docs/machine/android/).

| Platform | Installation | Launch location |
|---|---|---|
| macOS | it comes with the package | in the menu bar, and in *Applications* |
| Windows | it comes with Vein | in the tray. Windows hides new icons: click the arrow in the taskbar and drag it out. Also in the Start menu |
| Debian, Ubuntu | [the command for desktops](/docs/start/install/#linux) | in the tray, on [most desktops](/docs/machine/app/#linux-desktops-with-and-without-a-tray). Always in the menu of applications |
| Other Linux | [the command for desktops](/docs/start/install/#linux) | the same |

It starts when you log in. If you have quit it, or cannot see the icon, open *Vein* like any other program: a window comes up.

## Join a network

1. Get an [invite](/docs/network/members/#add-a-machine) from whoever runs the network. It is one line that starts with `vein1/`, or with `vein2/` if the network got another
   controller. A pre-approved one, with `-secret` before the `/`, gets you in at once.
2. Click the icon, then *Join a network…*, and paste the invite.
3. On a private network, somebody has to approve your machine. Until then the app says *Waiting for approval*, and shows the address of your
   machine for them.

## Desktop screenshots

The main menu shows the node's connection status and each network's state. Open a network to copy an IP address,
change [local permissions](/docs/machine/permissions/) or leave the network. The screenshots use sample networks.
Select a screenshot to view it at full size.

### macOS menu bar

Select the Vein icon in the menu bar. Here, `work` is connected and `lab` is off.
The checkmark beside **Use the network's DNS names** applies to `work` on this Mac.

![The macOS menu shows work connected, lab off, and the Join a network and Open the console actions.](/screenshots/macos-menu.webp)
![The work submenu shows assigned IP addresses and checkmarks for private routes and DNS.](/screenshots/macos-permissions.webp)

### Windows system tray

Open the Vein icon in the notification area. Expand `work` to see its permissions.
Windows also provides **Prefer this network for games** for [LAN game discovery](/docs/reach/games/).

![The Windows 11 tray menu lists work with its IPv4 address and lab as off.](/screenshots/windows-menu.webp)
![The Windows network submenu includes On, copy actions, network permissions, the games setting and Leave.](/screenshots/windows-permissions.webp)

### Linux desktop window

On a desktop without a tray, open **Vein** from the applications menu.
Here, the node is **Connected** but the network still shows **Waiting for approval**.
Use **Copy** beside the machine's address so the operator can verify the pending request.

![The Linux app shows a connected node, a network waiting for approval and the button to copy the node address.](/screenshots/linux-pending.webp)

<a id="what-is-in-the-menu"></a>

## Desktop menu

| Menu item | Purpose |
|---|---|
| **How it is** | connected or not, and what to do if not |
| **Each network** | its state, and your address in it. Its own menu is [below](/docs/machine/app/#the-menu-of-a-network) |
| **Members that are reached through a heart** | shown while this machine talks to them, since that way is slower. The entry opens to the reason, and what would help |
| **Wake a machine** | once an administrator has [saved some](/docs/reach/wake/). The app says whether the call was sent, and nobody hears whether the machine woke |
| **Join a network…** | takes an invite |
| **Copy this machine's address** | for whoever has to approve it |
| **Open the console** | the page where you manage networks. The first time, the app asks for its address, such as `http://localhost:9798`. After that, one more entry changes it |
| **A newer Vein** | whether there is one, once an administrator has typed `sudo vein newer on`. The app installs nothing |
| **Quit** | closes the app. The machine stays on its networks, since Vein itself is a service |

### The menu of a network

- **On** has a check mark while the network is on. Without it, nothing is sent, and nobody on it sees this machine. It keeps its settings, so you can turn it on
  again at any time. An invite to it turns it on, too. On Linux, *On* is also in the window, at the top of each network.
- **Permissions** say what the network may do, such as answer for names or take all your traffic.
  See [Network permissions](/docs/machine/permissions/#permission-settings) for the available settings and defaults.
- You can also copy the addresses, and leave the network.

All of this applies to the whole machine, and so to everybody who uses it.

## Linux: desktops with and without a tray

Not every desktop shows icons of programs. Where it does not, open *Vein* from the menu of applications: its window shows the same as
the menu of the icon, and does the same.

| desktop | the icon |
|---|---|
| KDE Plasma, MATE | shows |
| Xfce, LXQt | shows, if the panel has the *Status Tray* or *Status Notifier* plugin, which is usual |
| Ubuntu | shows: Ubuntu brings the GNOME extension that it takes |
| **GNOME elsewhere,** such as Fedora Workstation and Debian | **does not show** until you install the extension: `sudo dnf install gnome-shell-extension-appindicator`, or `sudo apt install` with the same name. Then log out and in, and turn it on in *Extensions* |
| Sway or Hyprland with Waybar | shows, with the `tray` module |
| Cinnamon, Budgie, COSMIC | should show, but is not tested |
| **i3** with its own bar | **does not show** |

<a id="who-can-use-it"></a>

## Local user access

Only people whom an administrator has allowed. The first installation allows one: on macOS and Windows whoever is at the screen, and on
Linux whoever typed `sudo`. If it cannot tell who that is, it says so. An update allows nobody new. For somebody else:

```sh
sudo vein app allow USER
```

On Windows, leave out `sudo` and use a prompt that you opened with "Run as administrator". A name with a space needs quotes:
`vein app allow "COMPUTER\User Name"`. `vein app list` shows who is allowed, and `vein app forbid USER` takes it back.

Think about this on a machine that several people share. A network can change where the traffic of the machine goes, so whoever may
join one can do that to all the others. The same is true for every program that runs as that person. What the app can not do is
touch the networks that this machine controls, or read its keys. [The local API](/docs/reference/api/#user-tokens) says how that works.
