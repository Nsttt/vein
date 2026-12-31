---
title: Security model
description: Review what Vein protects, which components you trust and how to control access.
---

Traffic is encrypted from one of your machines to the other. Whatever carries it in between, a heart, a router or a provider, passes on what it cannot open.

<a id="how-it-protects-you"></a>

## Protection and trust boundaries

- **Sessions are WireGuard's.** Two machines use its handshake and packet format. Keys change every two minutes, and old ones are wiped.
  [Keys and encryption](/docs/inside/how-it-works/#keys-and-encryption) has the rest.
- **A heart cannot add anyone.** The controller signs the list of members, and each machine checks the signature and decides alone whose frames to take.
- **A network cannot take over your machine.** It may set addresses and routes in private ranges, and nothing else until you allow it. It never gets your own LAN or your
  router. See [Network permissions](/docs/machine/permissions/) for the defaults.
- **Members cannot pose as each other.** The MAC and IPv6 address of a machine follow from its key.

<a id="what-is-up-to-you"></a>

## Security recommendations

- **Run your own heart.** A heart sees who talks to whom, when and how much, and never what. On a server of its own it shares no key with your controller.
  See [Heart deployment](/docs/hearts/run-a-heart/) for setup instructions.
- **Join networks of people you know.** Whoever runs a network picks the addresses on your interface.
- **Turn on backups of the controller.** They are encrypted, for a key that you keep elsewhere. If the controller breaks, another machine goes on from a backup, and nobody has to join
  again. See [Controller recovery](/docs/network/lost-controller/) for the restore procedure.
- **Put a web server in front of the page of the container** when people reach it over the open internet. [Caddy takes three lines](/docs/network/console/#https-reverse-proxy).

<a id="how-it-is-tested"></a>

## Security testing

- **Expected values come from elsewhere:** from RFCs, from separate Python programs, or from slow and simple models of the same thing.
- **The kernel's WireGuard** talks to Vein's sessions in both directions.
- **Small internets** made of Linux network namespaces run the real program behind routers that lie, block or drop packets, and with members that cheat.
- **A script breaks the code on purpose,** one small change at a time, and checks that a test notices.

## Read on

- [What Vein protects against](https://github.com/Nsttt/vein/blob/main/docs/THREATS.md), and what it does not.
- [How it is tested](https://github.com/Nsttt/vein/blob/main/docs/TESTING.md), with all of the tests.
- [The protocol](https://github.com/Nsttt/vein/blob/main/docs/SPEC.md), byte by byte.
- [Limits](/docs/reference/limits/): what Vein cannot do.

If you found a hole, do not open an issue. [Report it in private](https://github.com/Nsttt/vein/blob/main/SECURITY.md#report-a-hole).
