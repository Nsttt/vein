---
title: When something does not work
description: From what you see to what helps.
---

Start with these three, on the machine that has the problem:

```sh
sudo vein status       # is this machine connected
sudo vein networks     # is each network up, and are its routes used
sudo vein path NAME    # why one member is slow or missing
```

Each says what is wrong, as far as Vein knows. Then find what you see:

| what you see | where to look |
|---|---|
| The machine does not get onto the network | [A machine cannot join](/docs/start/troubleshooting/#a-machine-cannot-join) |
| A member does not answer | [A member is not reached](/docs/start/troubleshooting/#a-member-is-not-reached) |
| A member answers, but it is slow | [A connection is slow](/docs/start/troubleshooting/#a-connection-is-slow) |
| The IP address works, and the name does not | [A name is not found](/docs/start/troubleshooting/#a-name-is-not-found) |
| Members work, and the LAN behind one of them does not | [A route does not work](/docs/start/troubleshooting/#a-route-does-not-work) |
| The page does not open, or the container does not start | [The container](/docs/start/troubleshooting/#the-container) |

## A machine cannot join

**It says that it waits for approval.** Whoever runs the network has to approve it: [Approve a machine](/docs/network/members/#approve-a-machine).

**It looks for the controller.** The controller has not answered. See whether that machine is on, and what `vein status` says there.

**No heart answers.** The machine cannot find anybody. Check that it is on the internet, and that a firewall lets out UDP on port 9797, or TCP on
port 443.

**The invite does not work any more.** A pre-approved invite works once, or for an hour. Ask for a new one.

**The invite names another aorta.** The two machines know different hearts. [Invites name a heart](/docs/hearts/#invites-name-a-heart) says what is wrong then.

**It joined and has no IPv4 address.** Its LAN has the same range as the network, so it could not tell the two apart. It still has its IPv6 address there. Move
the [network to another range](/docs/reach/names/#move-a-network-to-another-range).

## A member is not reached

Ask why. NAME is the name of the member, its address, or its IP address:

```sh
sudo vein path NAME
```

If `vein path` says that the member **is reached**, Vein works, and something else stops your program:

1. The rules of the network. On the controller, `vein net test NETWORK FROM TO tcp 22` says which one decides.
2. A firewall on the other machine. It has to allow the port on the interface of Vein, such as `vein0`.
3. The program there. It has to listen on the address of the machine on the network, and not only on `127.0.0.1`.

If it is **not connected**, the member is off, offline, or uses other hearts. See what `vein status` says there.

## A connection is slow

`sudo vein path NAME` says whether the member *is reached directly* or *through a heart*. The way through a heart is slower. The next two lines say why, and what
would help:

| why | what helps |
|---|---|
| One or both routers change ports | turn on port mapping (UPnP, NAT-PMP or PCP) in one of the two routers. Or [forward a port](/docs/start/troubleshooting/#forward-a-port-by-hand). One side is enough |
| UDP is blocked at one side | the firewall there has to let UDP out, and the answers in |
| Packets come from there, and no answer gets back | a firewall between the two has to let UDP pass in both directions |
| One has only IPv4 outside, and the other only IPv6 | one of the two needs what the other has |
| One of the two is a heart | nothing. The others come to a heart, so it looks for no direct path |
| Nothing was sent in the last minute | ping the member, and ask again |

Vein says so when it does not know the reason. Whether a router changes ports, for one, shows only with two hearts at different places.

### Forward a port by hand

In the router, send UDP port 9797 to the machine. Then tell Vein how it looks from outside, in [`vein.conf`](/docs/reference/settings/#veinconf):

```json
{ "advertise": ["203.0.113.7:9797"] }
```

A heart behind a port forward needs this too. So does a machine that shares a router with its heart, since the heart cannot tell how that machine looks from
outside.

## A name is not found

1. Try the IP address from the page. If that does not answer either, the name is not the problem: see [above](/docs/start/troubleshooting/#a-member-is-not-reached).
2. `sudo vein get NETWORK allowDNS` has to say that names are allowed on this machine. [Turn names on](/docs/reach/names/#turn-names-on) if not.
3. Look at the name itself. `Ana's Büro PC` is `anas-buro-pc`, and the name of the network comes after it: `anas-buro-pc.home.internal`.
4. On Android, a fixed provider under *Private DNS* gets every question. Set it to *Automatic*.

## A route does not work

[Reach a whole LAN](/docs/reach/routes/#see-whether-it-works) has a list to go through. Nearly always it is one of these at the gateway: its system does not forward, the
answers have no way back, or its firewall stops the packets.

For a bridge, see [the list there](/docs/reach/bridge/#if-nothing-at-home-answers).

## The container

**Port 9797 is taken.** Vein is installed on the same machine. Give the container another port, and start it again:

```sh
echo VEIN_PORT=9799 >> .env
docker compose up -d
```

**The page does not open from another machine.** At first only the machine with the container reaches it:
[Reach the page from another machine](/docs/network/console/#reach-the-page-from-another-machine).

**The page is gone after a change in `console.conf`.** There is a mistake in the file. `docker compose logs console` names it.

**Nobody knows the password.** [Set a new one](/docs/network/console/#if-nobody-can-sign-in-any-more) from the machine that runs the container.

**A service in a container does not join.** Its log says why: [What the log says](/docs/network/service/#what-the-log-says).

## Two machines have one key

The page says so, and where the two are. Somebody copied a disk image, a virtual machine or a volume with the file `identity` in it. The two push each other off
the network, again and again. Stop Vein on one of them, remove the file `identity` from its [state directory](/docs/reference/settings/#the-state-directory), and start it
again. It makes a key of its own and asks to join.

## A network says that Vein is too old

The network uses something that the Vein on this machine does not know. The machine turns the network off, and does not go on with half of the rules.
[Update Vein](/docs/start/install/#update) there.

## Report a problem

If none of this helps, [open an issue](https://github.com/Nsttt/vein/issues). Say which system and which version of Vein you have, and what `vein status` and
`vein path` print. Issues are public, and both have addresses of your machines, so take those out first.

For a hole in the security, do not open an issue. [Report it in private](https://github.com/Nsttt/vein/blob/main/SECURITY.md#report-a-hole).
