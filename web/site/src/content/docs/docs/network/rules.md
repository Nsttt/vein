---
title: Rules and groups
description: Decide who may reach what, and who sees whom.
---

At first, everybody on a network reaches everybody. **Rules** change that for the whole network. They run at the sender and again at the
receiver, so no member can get around them on its own.

Run the commands on the controller. In the container, put `docker compose exec node` before them. The page has all of this too, in the settings of a
network under *Groups*, *Rules* and *Visibility*.

## Example: laptops reach servers, and nothing else

**1. Make two groups,** and put machines into them:

```sh
vein net groups home add laptops
vein net groups home add servers
vein net group home anna-laptop laptops
vein net group home nas servers
```

**2. Write the rules to a file** `rules.txt`:

```
accept tcp from @laptops to @servers dport 443
accept icmp from @laptops to @servers
accept icmp6 from @laptops to @servers
drop
```

**3. Load it:**

```sh
vein net rules home rules.txt
```

**4. Test it.** This says whether the laptop may open port 443 of the NAS, and which rule decides:

```sh
vein net test home anna-laptop nas tcp 443
```

A new laptop now needs only its group, and no new rule.

## How rules work

- **The first rule that fits decides.** What fits none passes.
- **A last line with only `drop` turns that round.** Then only what a rule allows passes. Such a network is **closed**.
- **Answers find their way back by themselves** in a closed network, for TCP, UDP and pings. So do large packets that travel in pieces.
- **`icmp` is a ping over IPv4, and `icmp6` one over IPv6.** Allow both, since a name leads to the IPv6 address first.

A single rule can also just forbid something. This stops Telnet and lets all else pass:

```
drop tcp dport 23
```

On the page this choice is *Unmatched traffic*, *Allow* or *Block*. To create a network that is closed from the start:

```sh
vein net new home 10.77.0.0/24 closed
```

`vein net rules home` without a file shows the rules that count now.

## Name machines in a rule

| | stands for |
|---|---|
| `@laptops` | the members in that group |
| `@none` | all members that are in no group |
| `10.77.0.5` | an IP address |

A group is about the machine and not its address, so nobody gets more rights by taking the address of somebody else. What is behind a bridge
counts as the bridge.

`vein net group home MEMBER` without a group takes the machine out of all groups.

## Hide machines from each other

A network can **hide** its members. Then a machine sees only those that the rules let it talk to, or that may talk to it. Of all others it learns
no name, no key and no IP address, and not even that they are there. A guest who may use one printer does not learn what else you have.

![A guest, a NAS, a printer and a home PC, each connected to each other one.](../../../../assets/docs/see-1.svg "At first, everybody on a network sees everybody.")
![The guest is connected to the printer alone. The NAS and the home PC are faint, and have no names.](../../../../assets/docs/see-2.svg "The members are hidden, and one rule lets the guest reach the printer. This is all that the guest learns of.")

A network that was closed from the start does this by itself. For any other:

```sh
vein net hide home on
```

The rules decide who sees whom, so there is nothing else to set. Look at the result:

```sh
vein net sees home anna-laptop
```

This lists whom the laptop sees, and by which rule.

:::caution[Warning]
A rule that names nobody, such as `accept icmp`, connects all members. Then all of them also see each other.
:::

What else is different on such a network:

- **Everybody can still read the rules,** with the names of groups and every IP address in them. So name groups in rules, not single machines.
- **New machines need the controller.** While it is off, members still tell each other of new settings and rules, and of who was revoked. Only
  the controller can introduce a new machine, or one that got other rights.
- **Not every member can take the network over.** That takes the whole list of members. Give it to one before you need it, with
  `vein net whole home MEMBER on`, or turn on [backups](/docs/network/lost-controller/#turn-on-backups).
- **It can be larger:** 16,384 members and not 1024, as long as each sees 1024 others on average.
