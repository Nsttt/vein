---
title: Manage members
description: Invites, guests, end dates, and machines with a new key.
---

A **member** is a machine that is on a network because its controller says so. You manage members on the page of the network, or with `vein net` on
the controller. In the container, put `docker compose exec node` before the commands.

## Add a machine

| the invite | who gets in | use it for |
|---|---|---|
| **invite** | nobody by itself: you allow each machine | people, since you can compare the address with them |
| **secret invite, once** | the first machine that uses it, within 7 days | a server, or anything that nobody sits at |
| **secret invite, for an hour** | every machine that uses it within an hour | many machines at once |

The page has both kinds under *Add a machine*. The commands are:

```sh
vein net invite home               # the invite. It starts with vein1/
vein net invite home once nas      # a secret one, for a machine that will be called nas
vein net invite home hour          # a secret one, for an hour
```

:::caution[Warning]
Hand over a secret invite like a password. Whoever has it gets in. It starts with `vein1-secret/`, and nobody can see it again after you made it.
:::

If the network [got another controller](/docs/network/lost-controller/#let-another-member-take-over), its invites start with `vein2/` and `vein2-secret/`.

`vein net invite home list` shows the secret invites that still work, and `vein net invite home take-back ID` ends one.

### Let a machine in

With the plain invite, a machine asks and waits. On the page click *Allow*, or:

```sh
vein net members home                 # who is on it, and who asks
vein net allow home ADDRESS           # let it in
vein net allow home ADDRESS 10.77.0.9 # let it in with this IP address
```

Compare the address with the one that the machine shows. The app shows it while it waits, and `vein id` prints it.

### Let it in before it asks

If you know its address already, it gets in at once when it joins:

```sh
vein net expect home ADDRESS nas
```

### Turn one away

`vein net ignore home ADDRESS` hides a request that you do not want to hear of. `allow` takes that back.

## Put a machine out

On the page, or:

```sh
vein net deny home MEMBER
```

The others stop talking to it within seconds, as soon as they hear of it.

## Give a machine an end date

A member with a last day is a **guest**. When the time is over it loses the network by itself, also when nobody looks:

```sh
vein net until home MEMBER 7d          # or 12h, or forever
```

On the page this is *Last day*, under *More* of the member. It keeps its name and address, and *Let back in* lets it in again without an end date.

If the controller is off when the time is over, the other machines stop with the guest by themselves an hour later.

## Replace the key of a machine

Do this for a new computer, or when a key was stolen or lost.

**1.** Give the machine a new key: install Vein on the new one, or stop Vein on the old one and remove the file `identity` from its
[state directory](/docs/reference/settings/#the-state-directory).

**2.** Join the network from it, and look up its new address with `vein id`.

**3.** On the page, open the old member with *More* and choose *Replace the key*. Or:

```sh
vein net replace home MEMBER NEW_ADDRESS
```

The new machine gets the name, IPv4 address, rights, groups, owner, last day and note of the old one, and the old key is out. Its IPv6 address is a
new one. A machine that talked to the old one just before may take up to a minute to find the new one.

:::danger[Be careful]
Never run two machines with one key. They push each other off the network again and again, and the page says so. Remove the file `identity` from a
disk image or a copy of a virtual machine before its first start.
:::

## Keep track of machines

Under *More*, each member has these for you alone. Members do not see them:

- **Owner:** the person who answers for the machine. `vein net owner home MEMBER NAME` sets it too.
- **Note:** anything you want to remember.

Below the members, the page lists those that nobody has seen for 90 days, with their owners. Nothing happens to them by itself.

## Open networks

Anybody who knows the ID of an **open** network gets in without your yes. Make one with `vein net new party 10.80.0.0/16 open`, or change *Who gets
in* in the settings of a network.

A machine that got in like this loses its place when nobody has heard of it for 30 days. `vein net strangers party 12h` changes the time. Whom you
allow, name or give a note stays.

If many strangers may come at once, `vein net rush party on` has the network ask for your approval when they take half of the free places within a
day. Honest newcomers then wait too, until you say `vein net rush party over`.

## See how members reach each other

`vein net links home on` asks all members whom they talk to, and whether they do so directly or through a heart. `vein net links home` then shows it,
and so does the page. It is off at first, since it shows who talks to whom, and each member can [refuse it](/docs/machine/permissions/#reports-that-you-can-turn-off).
