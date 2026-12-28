---
title: Docs
description: Install Vein, make a network, and look up what a command or a setting does.
---

**New here?** [Install Vein](/docs/install/), and then make [your first network](/docs/first-network/). To get to one server with SSH, follow [From your laptop to your server](/docs/laptop-to-server/) and nothing else.

**Something is wrong?** [When something does not work](/docs/troubleshooting/) goes from what you see to what helps.

**From ZeroTier?** [Moving from ZeroTier](/docs/from-zerotier/) has the words and commands side by side.

## Three words

| | |
|---|---|
| **Heart** | a server that introduces your machines to each other, and cannot read what they send |
| **Controller** | the one machine that decides who is in a network |
| **Artery** | the signed list of your own hearts, if you run some |

## Start

| | |
|---|---|
| [Install](/docs/install/) | Put Vein on Linux, macOS or Windows, update it, and take it off again. |
| [Your first network](/docs/first-network/) | From nothing to the first ping: start the container, make a network, and let your machines in. |
| [From your laptop to your server](/docs/laptop-to-server/) | Reach a server by its name with SSH, and close its port 22 to the internet. |
| [When something does not work](/docs/troubleshooting/) | From what you see to what helps. |

## On your machine

| | |
|---|---|
| [The app in the tray](/docs/app/) | Join and leave networks from the menu bar or the tray. |
| [The app for Android](/docs/android/) | Take a phone or a tablet onto your networks. |
| [What a network may do](/docs/permissions/) | What you can allow a network on your machine, and what your machine tells others. |

## Reach more

| | |
|---|---|
| [Reach a whole LAN](/docs/routes/) | Get to machines without Vein, through one member in their LAN. |
| [Send all traffic through a member](/docs/exit/) | Use the internet as if you were somewhere else. |
| [Bring a home LAN in](/docs/bridge/) | Let printers, media servers and games at home find your machines, and be found. |
| [Names and addresses](/docs/names/) | Type nas.home.internal and not an IP address, and move a network to another range. |
| [Games on a network](/docs/games/) | For games that look for others in the LAN. |
| [Wake a machine that sleeps](/docs/wake/) | Turn on the desktop at home from anywhere. |

## Run a network

| | |
|---|---|
| [The container and its page](/docs/console/) | Set it up, reach it from other machines, and give others a login. |
| [Manage members](/docs/members/) | Invites, guests, end dates, and machines with a new key. |
| [Rules and groups](/docs/rules/) | Decide who may reach what, and who sees whom. |
| [If the controller is lost](/docs/lost-controller/) | Copies and handover keys: what to prepare, and what to do when it happens. |
| [Put a service on a network](/docs/service/) | A container that joins with one setting. |
| [A page of your own](/docs/own-page/) | Serve a page that you made, behind the login of the container. |

## Hearts

| | |
|---|---|
| [Hearts and arteries](/docs/hearts/) | How your machines find each other, and which servers they use for that. |
| [Run your own heart](/docs/run-a-heart/) | Set one up, change it, and see how full it is. |
| [What a heart learns](/docs/what-a-heart-learns/) | What whoever runs a heart can know about your machines, what is kept, and what it never sees. |

## Look it up

| | |
|---|---|
| [Commands](/docs/commands/) | Every command of vein, by what it is for. |
| [Settings and files](/docs/settings/) | Every key of vein.conf, and what is in the state directory. |
| [The local API](/docs/api/) | Write a program or a page of your own. |
| [Limits](/docs/limits/) | How large a network can be, and what Vein cannot do. |
| [Moving from ZeroTier](/docs/from-zerotier/) | The words, commands, files and settings side by side. |

## Inside

| | |
|---|---|
| [How it works](/docs/how-it-works/) | How two machines meet, what is encrypted, and who decides. |
| [Three machines in one](/docs/try/) | Run a heart and two machines inside one Linux machine. |

How Vein is built is written down in [the repository](https://github.com/Nsttt/vein): [the protocol](https://github.com/Nsttt/vein/blob/main/docs/SPEC.md), byte by byte, [what Vein protects against](https://github.com/Nsttt/vein/blob/main/docs/THREATS.md), and
[how it is tested](https://github.com/Nsttt/vein/blob/main/docs/TESTING.md).
