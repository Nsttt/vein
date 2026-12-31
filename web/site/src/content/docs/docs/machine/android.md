---
title: Android app
description: Install Vein on an Android phone or tablet, join networks and configure the VPN.
---

With it a phone or a tablet is a member of your networks like any other machine: it has keys of its own, and what it sends is encrypted up to the
other member. It takes Android 9 or later and a processor with 64 bits from ARM, which nearly every phone has.

<a id="install-it"></a>

## Install the Android app

[Each release](https://github.com/Nsttt/vein/releases) has it as `vein-VERSION.apk`. Load that file on the phone and open it. Android asks once whether the browser may install apps. For a new version do
the same again: the app keeps its keys, its networks and its settings.

**It is signed with one key for good,** and Android takes an update only from the same key. So the first installation counts. On a computer with the tools of Android,
`apksigner verify --print-certs vein-VERSION.apk` has to print this as the SHA-256 digest of the certificate:

```
507f334a7cfe76a94a878d886d9b2e898cb7ac39fe0f41ac5d0be373a150f4a1
```

## Join a network

1. Get an invite, as for [a computer](/docs/machine/app/#join-a-network). Send it to the phone in any way that you trust.
2. Open *Vein*, tap *Join a network*, paste the invite, and tap *Join*. You can also share a text with an invite in it with Vein. A link that starts with
   `vein:` and goes on with the invite opens the same page.
3. Android asks once whether Vein may be the VPN of this phone. Without that it can reach nothing.
4. On a private network, somebody has to approve the phone. Until then the app says so, and shows the address of the phone for them.

Each network has a switch. One that is off sends nothing, nobody on it sees the phone, and it keeps its settings. Vein runs only while at least one is on, so with
all of them off it takes no battery and leaves the place of the VPN free. What was on comes back by itself after the phone was started anew. To have it on
always, choose Vein in the settings of Android, under *VPN*, as *Always-on VPN*.

<a id="what-works"></a>

## Supported features

- Members, and [whole LANs](/docs/reach/routes/) behind one of them, over Wi-Fi and mobile data. Members reach the phone, too.
- Several networks at the same time.
- Names of members, once you allow the network to look up names: tap the network, then *Use the network's DNS names*.
- [All traffic through a member](/docs/reach/exit/), with the same warning about IPv6.
- Everything that is not for one of your networks goes on as if there were no VPN.

<a id="what-does-not"></a>

## Platform limitations

- **Another VPN at the same time.** Android allows one. When another one starts, all networks go off, and Vein says so.
- **Names, if you have fixed a provider under *Private DNS*** in the settings of Android. Every name goes to that provider then. The app says so. Set it to
  *Automatic* to use the names of your networks.
- **Programs that look for others by sending to everybody,** such as games and apps for speakers and printers. What they send to 255.255.255.255 or to a
  multicast group stays on the Wi-Fi. If the program takes an address, type the one of the member.
- **Always being reached with the screen off.** Android lets the processor sleep, and then nobody may get through to the phone until it wakes up. What the
  phone itself begins works again after a moment.
- **Being a heart, a controller or a bridge.** Those need a machine that is always on.

<a id="when-something-does-not-work"></a>

## Troubleshooting

The first screen says what is wrong and what to do. *Log* shows what Vein did. It has the names of your networks and the addresses of other machines, so be
careful who you share it with.

<a id="a-phone-that-is-lost"></a>

## Revoke access for a lost phone

Whoever can unlock it is on your networks. Revoke its access on the page of the network, or with `vein net revoke NETWORK ADDRESS` using the phone's 16-character address. Members stop talking to it within
seconds. For a new phone, `vein net replace` gives it the place of the old one.
