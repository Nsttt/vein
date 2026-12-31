---
title: Wake-on-LAN
description: Send a wake request to a sleeping machine through a member on the same LAN.
---

You can turn on the desktop at home from anywhere. Another member in its LAN has to be awake to pass the call on, such as a server or a small
computer that is always on.

## Before you start

- **The desktop has a network cable.** Most machines do not wake over Wi-Fi.
- **Waking is turned on in the desktop itself.** [Below](/docs/reach/wake/#configure-the-target-machine) is how.
- **You know its MAC address.** That is the one of its real network card, not the one that Vein shows. Look it up while the machine is on:

  | system | where |
  |---|---|
  | Linux | `ip link` |
  | macOS | *System Settings*, *Network*, *Details*, *Hardware* |
  | Windows | `ipconfig /all` |

- **The LAN there has IPv4.**

<a id="wake-it"></a>

## Send a wake request

**1. Allow it, once,** on the machine that is always on:

```sh
sudo vein set NETWORK allowWake=1
```

**2. Save the desktop under a name,** on the machine that you wake it from. MEMBER is the name of the machine that is always on, or its address
on the network:

```sh
sudo vein wake save desktop 02:11:22:33:44:55 via MEMBER
```

**3. Wake it:**

```sh
vein wake desktop
```

What is saved is also in the menu of [the app](/docs/machine/app/), under *Wake a machine*.

If the member in that LAN is a [bridge](/docs/reach/bridge/), leave out step 1 and `via MEMBER`.

<a id="see-whether-it-worked"></a>

## Verify that the machine is online

`vein wake` says when nobody passes the call on. Nobody hears whether the machine really woke. Only a ping to it can tell.

<a id="prepare-the-machine-that-sleeps"></a>

## Configure the target machine

**In its BIOS or UEFI,** turn on *Wake on LAN*, *Power on by PCI-E* or the like. Turn off *ErP* or *Deep sleep*, which cuts the power of the
network card.

**Then in its system:**

- **Windows:** open the network card in the Device Manager, and *Power Management* in its properties. Allow the device to wake the computer, and
  only a magic packet. If it does not wake after *Shut down*, turn off *Fast startup* in the power options.
- **Linux:** `sudo ethtool eth0` has to say `Wake-on: g`. `sudo ethtool -s eth0 wol g` turns it on until the next start.
- **macOS:** turn on *Wake for network access* in *System Settings*, *Energy*. A Mac wakes from sleep, and not when it is shut down.
