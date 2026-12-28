# The app in the tray

On a desktop you use Vein from an icon in the menu bar or the tray. It shows whether this machine is connected, and it joins and
leaves networks. It does not manage networks: that is what [the container](CONSOLE.md) is for. On a server without a desktop, the
`vein` commands do the same. For a phone there is [an app of its own](ANDROID.md).

| | how to get it | where it is |
|---|---|---|
| macOS | it comes with the package | in the menu bar, and in *Applications* |
| Windows | it comes with `install.ps1` | in the tray. Windows hides new icons: click the arrow in the taskbar and drag it out. Also in the Start menu |
| Debian, Ubuntu | `sudo apt install ./vein_*.deb ./vein-app_*.deb` | in the tray, on [most desktops](#linux-desktops-with-and-without-a-tray). Always in the menu of applications |
| Other Linux | `sudo ./install.sh`, then `sudo ./install.sh app` | the same |

It starts when you log in. If you have quit it, or cannot see the icon, open *Vein* like any other program: a window comes up.

## Join a network

1. Get an invite. It is one line that starts with `vein1/`, or with `vein1-secret/` for one that lets you in at once. For a network that got another controller it is `vein2/` or `vein2-secret/`. Whoever runs the network copies it from the page of the container,
   under *Add a machine*.
2. Click the icon, then *Join a network…*, and paste the invite.
3. A private network has to let your machine in. Until then the app says *Waiting for approval*, and shows the address of your
   machine for whoever has to approve it.

## What is in the menu

- **How it is.** Connected or not, and what to do if not.
- **Each network,** with its state and your address in it. In its own menu you can turn it off and on, copy the
  addresses, leave the network, and set its permissions on this machine. *On* has a check mark while the network is on. Without it the network says
  *Off*: nothing is sent, and nobody on it sees this machine. It keeps its settings, so you can turn it on again at any time. An invite to it turns it on, too.
  On Linux, *On* is also in the window, at the top of each network.

  The permissions of a network:

  | | |
  |---|---|
  | Assign an address and private routes | on when you join. Without it this machine has no IPv4 address there |
  | Use public IP ranges | whoever runs the network could then draw in traffic for public addresses they pick |
  | Send all internet traffic through the network | the machine at the other end sees where your traffic goes |
  | Use the network's DNS names | names that end in the domain of the network then lead to its members, or to what its name server says if it has one |
  | Prefer this network for games | only on Windows. For games that do not list the others: what they send to everybody then goes to this network, and no more to your LAN. One network at a time |

  These apply to the whole machine, so to everybody who uses it. So does turning a network off.
- **Members that are reached through a heart,** which is slower, while this machine talks to them. The entry opens to the reason, and what
  would help. `vein path NAME` also lists where it looked for a direct path.
- **Wake a machine,** once an administrator of this one has saved some: `sudo vein wake save desktop 02:11:22:33:44:55 via MEMBER`. MEMBER is another machine
  that is awake on the same LAN. [BRIDGE.md](BRIDGE.md#wake-a-machine) says what the sleeping machine needs. The app says whether the packet was sent.
  Whether the machine woke, nobody hears.
- **Join a network…**
- **Copy this machine's address.**
- **Open the console.** This is the page where you manage networks. The first time, the app asks for its address, such as `http://localhost:9798`. After that there
  is one more entry to change it.
- **Whether there is a newer Vein,** once an administrator has typed `sudo vein newer on`. The app then asks once a day. It does not install
  anything.
- **Quit.** The icon goes away. The machine stays on its networks, since the node is a service of its own.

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

## Who can use it

Only people whom an administrator has allowed. The first installation allows one: on macOS and Windows whoever is at the screen, and on
Linux whoever typed `sudo`. If it cannot tell who that is, it says so. An update allows nobody new. For somebody else:

```sh
sudo vein app allow USER
```

On Windows, leave out `sudo` and use a prompt that you opened with "Run as administrator". A name with a space needs quotes:
`vein app allow "COMPUTER\User Name"`. `vein app list` shows who is allowed, and `vein app forbid USER` takes it back.

Think about this on a machine that several people share. A network can change where the traffic of the machine goes, so whoever may
join one can do that to all the others. The same is true for every program that runs as that person. What the app can not do is
touch the networks that this machine controls, or read its keys. [API.md](API.md#the-token-of-users) says how that works.
