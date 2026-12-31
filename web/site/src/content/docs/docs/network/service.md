---
title: Docker services
description: Connect a single service to Vein using Docker Compose and a dedicated Vein container.
---

A service in a container can be a member of a network by itself. Members then reach that service, and not the whole server that it runs on. It takes
one more container and one setting.

## Before you start

- A [network](/docs/start/first-network/) that you control.
- Docker, with `docker compose`.

## 1. Create a pre-approved invite

Nobody sits at a container, so give it an invite that needs no approval. Create it on the page of the network, under *Add machine* and *Pre-approved invite*, or
on the controller:

```sh
vein net invite home once web
```

Put it into a file `.env`, and not into a file that others see:

```
VEIN_JOIN=vein1-secret/...
```

## 2. Add Vein beside your service

This puts nginx on the network. `network_mode` is what joins the two: your service uses the network of the container `vein`.

```yaml
services:
  vein:
    image: ghcr.io/nsttt/vein
    hostname: web
    restart: unless-stopped
    cap_add: [NET_ADMIN]
    devices: ["/dev/net/tun"]
    sysctls:
      net.ipv6.conf.default.accept_ra: "0"
    environment:
      VEIN_JOIN: ${VEIN_JOIN}
    volumes:
      - vein:/var/lib/vein
  web:
    image: nginx
    network_mode: "service:vein"
    depends_on:
      vein:
        condition: service_healthy
        restart: true
volumes:
  vein:
```

<a id="3-start-it"></a>

## 3. Start the service

```sh
docker compose up -d
docker compose logs vein
```

The log has to say that the network is up:

```
network home (ID) is up on vein0 as 10.77.0.2/24
```

From another member, open `http://10.77.0.2`, or `http://web.home.internal` if it [uses names](/docs/reach/names/).

:::danger[Be careful]
**Keep the volume, and give each container its own.** It holds the key of the machine, and the key is who it is. Without it, the container is a new
machine each time. With a copy of it, two containers push each other off the network again and again. So never put `/var/lib/vein` into an image.
:::

<a id="put-the-whole-server-on-the-network"></a>

## Host networking

The container can also use the network of its host. Then members reach everything on that machine, as if Vein were [installed](/docs/start/install/) there. It is for
systems where you cannot install it, and takes other settings than the ones above: [TrueNAS](/docs/machine/truenas/) has them.

<a id="use-an-invite-that-is-no-secret"></a>

## Join with a regular invite

With a plain invite, somebody has to approve the container. Do that before, or `docker compose up` gives up on `web` while it waits. This makes the
identity and prints its address:

```sh
docker compose run --rm vein id
```

Then, on the controller:

```sh
vein net expect home ADDRESS web
```

<a id="change-its-networks"></a>

## Update network membership

The container uses each invite once. After a restart it is on the networks that it was on before. With another value in `VEIN_JOIN` it joins the new
networks too, and leaves none:

```sh
docker compose exec vein vein leave NETWORK
```

A network that you left stays left, though `VEIN_JOIN` still names it.

With `network_mode: host`, the interface of a network stays on the machine when the container is gone, so that what you have built on it
goes on with the next container. `vein leave` removes it, and so does a restart of the machine.

<a id="what-the-log-says"></a>

## Log messages

| line | what to do |
|---|---|
| `network ID: looking for its controller` | nothing yet. The controller has not answered. It may be off, or the network may be gone |
| `network ID: waiting for approval. Whoever runs it has to approve ADDRESS` | approve it on the page, or with `vein net approve` |
| `network ID: denied. Whoever runs it has denied ADDRESS` | somebody denied it on the page. `vein net approve` takes that back |
| `network ID: the invite does not work any more` | the pre-approved invite was used, has expired or was revoked. Create another one |
| `no heart answers: still trying` | look at the internet connection of this machine, and at that of the heart |
| `VEIN_JOIN: a part of this invite is missing` | copy the invite again. The others in `VEIN_JOIN` are used all the same |

<a id="when-it-counts-as-healthy"></a>

## Container health checks

The container runs `vein health` every 10 seconds. It is healthy when every network in `VEIN_JOIN` is up and a heart answers. `docker inspect` shows
what is missing otherwise.

- Networks that somebody joined by hand do not count. One that somebody left does, as long as `VEIN_JOIN` names it.
- A lost heart shows after about a minute.
- Docker does not restart what is unhealthy, and that would not help. If the node dies, its container ends, and `restart` brings it back.

<a id="if-its-key-was-stolen-or-lost"></a>

## Replace a lost or compromised key

Start the container with an empty volume, so that it makes a new key. Then [replace the key](/docs/network/members/#replace-the-key-of-a-machine) of the old member
on the page. The new one gets its name and its IPv4 address.
