---
title: From your laptop to your server
description: Reach a server by its name with SSH, and close its port 22 to the internet.
---

At the end of this page, `ssh web.work.internal` on your laptop leads to your server, wherever the two are. Port 22 no longer has to be open to the
internet for that.

## Before you start

- A server with Linux, SSH and Docker.
- A laptop with macOS, Windows or Linux.

Here the server is called `web`, and the network `work`. Take other names if you like.

## 1. Start the page on the server

A container has the page on which you make networks and let machines in. On the server:

```sh
mkdir vein && cd vein
curl -O https://vein.nstlopez.com/compose.yaml
echo VEIN_PORT=9799 > .env
docker compose up -d
docker compose logs console
```

The last command shows the password of `admin`. The `.env` is there because the server itself gets Vein too, in step 3, and the two cannot share a port. If your user may not use Docker, put `sudo` before the
commands that start with `docker`.

Nobody reaches the page from outside. Bring it to your laptop through SSH, and leave this open:

```sh
ssh -L 9798:localhost:9798 you@SERVER
```

Then open `http://localhost:9798` on the laptop, and log in as `admin`.

## 2. Make the network

Give it the name `work`, and click *Make the network*. The range of addresses can stay as it is. You are on the page of the network now, with *Add a machine* open.

## 3. Take the server in

Install Vein on the server. [Install Vein](/docs/start/install/) has all systems, and on Debian and Ubuntu it is this:

```sh
sudo apt install ./vein_VERSION_amd64.deb
```

Nobody sits at a server, so it gets an invite that lets it in by itself. On the page, below *Or give it an invite that lets it in by itself*, type `web` as the name for the
machine, and click *Make a secret invite*:

![The page shows the secret invite once, and below it the command for a server.](../../../../assets/docs/secret-invite.png)

Copy the command and run it on the server. It answers with the address that the server has on the network:

```
joined wjktp59mv0nxsywn5r3g on vein0 as 10.62.221.1/24
```

Whoever has such an invite gets in, so treat it like a password. This one works once.

## 4. Take your laptop in

[Install Vein](/docs/start/install/) on the laptop, too. Copy the invite from the page, the one that begins with `vein1/`. Click the icon of Vein in the menu bar or the tray, then *Join a network…*, and paste it.

This invite is no secret. It only lets a machine ask, and you decide on the page. Compare the address with the one that the app shows, and click *Allow*:

![The page says that one machine waits for approval, with its address and the button Allow.](../../../../assets/docs/laptop-waits.png)

A network may not change how your laptop looks up names until you allow it. In the menu of Vein, open `work` and turn on *Use the network's DNS names*. Without the app, two commands do the same:

```sh
sudo vein join INVITE
sudo vein set NETWORK allowDNS=1
```

NETWORK is the ID of the network, which the page shows at its top.

## 5. Log in by name

```sh
ssh you@web.work.internal
```

`sudo vein path web` says which way your packets take.

If the name is not found, try the IPv4 address from the page. When that works, only the names are missing, and [A name is not found](/docs/start/troubleshooting/#a-name-is-not-found) says what
to look at.

Other programs on the server work in the same way, such as a database or a page that you are working on. Let them listen on the address that the server has on the network, which `vein join` printed, and not on all
addresses. Otherwise the whole internet can reach them too, unless a firewall stops it.

## Close port 22 to the internet

If the server has a firewall, SSH has to be allowed on the interface of Vein. With `ufw`:

```sh
sudo ufw allow in on vein0 to any port 22 proto tcp
```

Vein itself needs no open port here. If the server is on several networks, `sudo vein networks` says which interface belongs to which.

Now take the old rule away that opens port 22 to everybody, but do not lock yourself out:

1. Know how to get to the console of the server at your provider. That is your way in if all else fails.
2. Stay logged in, and take the old rule away in that terminal.
3. Open a second terminal, and see that `ssh you@web.work.internal` still works. Before step 2 this says nothing, since the old rule let you in as well.
4. If it does not work, put the old rule back in the first terminal.

## Let laptops reach servers, and nothing else

On a new network everybody reaches everybody. To change that, open *Settings* of the network:

1. Under *Groups*, add `laptops` and `servers`.
2. On the page *Members*, open each machine with *More*, and tick its group.
3. Under *Rules*, save this:

```
accept tcp from @laptops to @servers
accept icmp from @laptops
accept icmp6 from @laptops
drop
```

The first rule that fits decides, and the last one stops the rest. [Rules and groups](/docs/network/rules/) has more. Now no server can open anything to your laptop, and the next one only needs its group and no new rule. *Try it out* below the rules says what may pass
before you save them. The page itself decides about the rules, so it should not stay on a server that they are meant to hold back: see below.

## What you can replace

- **The page.** While its container is off, your machines go on reaching each other. Only changes wait. Whoever breaks into the server where it runs can change the network, so for more than a try
  give it a machine that does nothing else. [The container](/docs/network/console/) has the rest about it, and it is optional: there are [commands for all of it](/docs/start/first-network/#without-the-container).
- **The heart.** Your machines found each other through the common heart, a server that cannot read what they send. It sees their addresses, and which of them talk to each other. [What a heart learns](/docs/hearts/what-a-heart-learns/) has all of that, and with
  [a heart of your own](/docs/hearts/run-a-heart/) you keep it to yourself.
- **The machine.** A single service can be on the network instead of a whole server: [a container with one setting](/docs/network/service/).
