---
title: Your first network
description: "From nothing to the first ping: start the container, make a network, and let your machines in."
---

At the end of this page, two of your machines are on one private network and can ping each other, wherever they are.

There are two parts. A **container** gives you a page in the browser, where you make networks and let machines in. **Vein on each machine**
joins them, with the app in the tray or with a command.

## Before you start

- A machine that is always on and has Docker, for the container. If you have none, use [commands instead](/docs/start/first-network/#without-the-container).
- Two machines to connect, with [Vein installed](/docs/start/install/).

## 1. Start the container

```sh
mkdir vein && cd vein
curl -O https://vein.nstlopez.com/compose.yaml
docker compose up -d
docker compose logs console
```

The last command shows the password of the user `admin`.

:::note
If Vein is installed on this machine too, both want port 9797. Give the container another one before you start it:
`echo VEIN_PORT=9799 > .env`
:::

## 2. Make a network

Open `http://localhost:9798` on that machine and log in as `admin`. Give the network a name, and click *Make the network*.

*Add a machine* now shows the **invite**: one line that starts with `vein1/`.

If the container runs on a server, bring its page to your computer first. [From your laptop to your server](/docs/start/laptop-to-server/) shows how.

## 3. Join from each machine

**With the app:** click its icon in the menu bar or the tray, then *Join a network…*, and paste the invite.

**With a command:**

```sh
sudo vein join INVITE
```

The invite is no secret. It only lets a machine ask.

## 4. Let them in

Each machine that asks appears on the page. Compare the address there with the one that the machine shows, and click *Allow*.

:::note[Important]
Compare the address, not the name. A machine can say any name, but nobody can make up the address of another one.
:::

## 5. Try it

The page shows the IP address of each member. From one machine, ping the other:

```sh
ping 10.77.0.2
```

If nothing answers, `sudo vein path NAME` says why in one sentence. [When something does not work](/docs/start/troubleshooting/) has the rest.

## What you have now

- **The machines talk to each other, not to the container.** You can turn it off, and they go on, also after a restart. Only changes wait
  until it is back, such as letting somebody in.
- **They found each other through a heart.** That is a server that introduces machines, and passes on what it cannot read when they find no
  direct path. Vein comes with a common one. Whoever runs it sees the addresses of your machines and which of them talk to each other:
  [What a heart learns](/docs/hearts/what-a-heart-learns/) has all of it. You can also [run your own](/docs/hearts/run-a-heart/).

## Without the container

Any machine with Vein can manage networks. Take one that is always on. This makes a network called `home`, and prints its invite:

```sh
sudo vein net new home 10.77.0.0/24
sudo vein net invite home
```

Join from each machine, as in step 3. The machine that manages the network is not on it by itself, so join from there too if you want that.

Then see who asks, and let them in by their address:

```sh
sudo vein net members home
sudo vein net allow home ADDRESS
```

## Next steps

- [Use names](/docs/reach/names/) such as `nas.home.internal` and not IP addresses.
- [Decide who may reach what](/docs/network/rules/). At first, everybody on a network reaches everybody.
- [Reach a whole LAN](/docs/reach/routes/) through one machine.
- [Prepare for the loss of the controller](/docs/network/lost-controller/). Do this before you depend on the network.
- [Manage members](/docs/network/members/): invites that let a machine in by themselves, guests, and new keys.
