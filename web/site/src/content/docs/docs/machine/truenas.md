---
title: TrueNAS
description: Join a TrueNAS system to a Vein network using the TrueNAS Apps interface.
---

Your NAS becomes a member of a network. The others then reach its shares, its page and its SSH from anywhere, and you open no port to the internet.
All of it happens on the page of TrueNAS.

## Before you start

- TrueNAS 25.04 or later, with a pool chosen for apps.
- A [network](/docs/start/first-network/) that you control.

:::note
This was tested on other Linux systems, with the settings that TrueNAS has, and not yet on a TrueNAS itself.
[Tell us](https://github.com/Nsttt/vein/issues/170) how it went on yours.
:::

## 1. Create a dataset

Under *Datasets*, add one with the name `vein` and the preset *Generic*, and leave its permissions as they are. It keeps the key of the NAS, so do not
share it over SMB or NFS.

## 2. Create a pre-approved invite

On the page of the network, under *Add machine* and *Pre-approved invite*, or on the controller:

```sh
vein net invite home once nas
```

## 3. Install the app

Under *Apps*, *Discover Apps*, open the menu with the three dots and choose *Install via YAML*. Call it `vein`, and paste this:

```yaml
services:
  vein:
    image: ghcr.io/nsttt/vein
    restart: unless-stopped
    network_mode: host
    cap_add: [NET_ADMIN]
    devices: ["/dev/net/tun"]
    environment:
      VEIN_JOIN: vein1-secret/...
    configs:
      - source: settings
        target: /var/lib/vein/vein.conf
    volumes:
      - /mnt/tank/vein:/var/lib/vein
      - /proc/sys/net/ipv6/conf:/run/vein-ipv6
configs:
  settings:
    content: |
      {
        "interfacePrefix": "tapvein",
        "interfacePrefixBlacklist": ["docker", "br-"]
      }
```

Change two things before you save it:

- your invite, after `VEIN_JOIN:`
- the place of the dataset, if your pool is not called `tank`

## See whether it works

The log of the app has to say that the network is up:

```
network home (ID) is up on tapvein0 as 10.77.0.5/24
```

From another member, open `http://10.77.0.5` for the page of TrueNAS, or `smb://10.77.0.5` for its shares. If TrueNAS shows its page or its shares only
on chosen addresses, they stay there: choose all of them, `0.0.0.0`.

If the log says something else, look at [what it means](/docs/network/service/#log-messages).

<a id="what-the-lines-are-for"></a>

## Compose settings

| line | why |
|---|---|
| `network_mode: host` | the NAS itself is on the network, and not only the app |
| `/mnt/tank/vein` | the key of the NAS. It stays the same machine after an update, as long as this dataset is there |
| `/proc/sys/net/ipv6/conf` | Vein turns off router advertisements on its own interface, or a member could pose as a router. With the network of the host, Docker has no other way for that |
| `interfacePrefix` | TrueNAS takes the addresses from interfaces that it does not know, but leaves alone those that start with `tap` |
| `interfacePrefixBlacklist` | other members need not try the bridges of Docker |

**If your heart runs in a container on the same NAS,** such as [the Compose deployment](/docs/network/console/), take `"docker"` and `"br-"` out of that list. Otherwise
the log says `no heart answers`.

**If the NAS has a network card for storage alone,** add the start of its name to `interfacePrefixBlacklist`, such as `"enp5s0"`. Vein then never uses that
card. The names are on the page of TrueNAS, under *Network*. All other settings of [`vein.conf`](/docs/reference/settings/#veinconf) can go there too.

<a id="update-it"></a>

## Update the app

TrueNAS says when there is a newer image, and the update button of the app gets it. The NAS keeps its key, its address and its networks.

<a id="take-it-off-the-network"></a>

## Leave the network

Do this before you delete the app. Open the shell of its container, on the page of the app, and leave:

```sh
vein leave NETWORK
```

Otherwise the interface `tapvein0` stays until the NAS restarts, without addresses. It does no harm.

<a id="what-does-not-work-there"></a>

## Platform limitations

- **Names on the NAS itself.** Others find it as `nas.home.internal`, but the NAS cannot look up [names](/docs/reach/names/) of a network, since TrueNAS has no
  systemd-resolved. Use addresses there.
