---
title: Manage members
description: Invites, approval, expiry dates, and machines with a new key.
---

A **member** is a machine that is on a network because its controller says so. You manage members on the page of the network, or with `vein net` on
the controller. In the container, put `docker compose exec node` before the commands.

## Add a machine

| the invite | who gets in | use it for |
|---|---|---|
| **invite** | nobody by itself: you approve each machine | people, since you can compare the address with them |
| **pre-approved invite, single use** | the first machine that uses it, within 7 days | a server, or anything that nobody sits at |
| **pre-approved invite, unlimited uses** | every machine that uses it within an hour | many machines at once |

The page has both kinds under *Add machine*. The commands are:

```sh
vein net invite home               # the invite. It starts with vein1/
vein net invite home once nas      # a pre-approved one, for a machine that will be called nas
vein net invite home hour          # a pre-approved one, for an hour
```

:::caution[Warning]
Share a pre-approved invite like a password. Whoever has it gets in. It starts with `vein1-secret/`, and nobody can see it again after you created it.
:::

If the network [got another controller](/docs/network/lost-controller/#let-another-member-take-over), its invites start with `vein2/` and `vein2-secret/`.

`vein net invite home list` shows the pre-approved invites that still work, and `vein net invite home revoke ID` revokes one.

### Approve a machine

With the plain invite, a machine is pending until you approve it. On the page click *Approve*, or:

```sh
vein net members home                   # who is on it, and who is pending
vein net approve home ADDRESS           # approve it
vein net approve home ADDRESS 10.77.0.9 # approve it with this IP address
```

Compare the address with the one that the machine shows. The app shows it while it waits, and `vein id` prints it.

### Approve it before it asks

If you know its address already, it gets in at once when it joins. On the page this is *Approve by address*, or:

```sh
vein net expect home ADDRESS nas
```

### Deny a machine

`vein net deny home ADDRESS` turns down a machine that you do not want to hear of. `approve` takes that back.

## Revoke access

On the page, open the member with *Edit* and choose *Revoke access*. Or:

```sh
vein net revoke home MEMBER
```

The others stop talking to it within seconds, as soon as they hear of it. It keeps its name and address, and you find it under *Revoked* on the page. *Restore access* there, or `vein net approve`, lets it back in.

## Give a machine an expiry date

A member with an expiry date is a **guest**. After that it loses access by itself, also when nobody looks:

```sh
vein net until home MEMBER 7d          # or 12h, or forever
```

On the page this is *Expires*, under *Edit* of the member. It keeps its name and address, and *Restore access* lets it in again without an expiry date.

If the controller is off when the time is over, the other machines stop with the guest by themselves an hour later.

## Replace the key of a machine

Do this for a new computer, or when a key was stolen or lost.

**1.** Give the machine a new key: install Vein on the new one, or stop Vein on the old one and remove the file `identity` from its
[state directory](/docs/reference/settings/#the-state-directory).

**2.** Join the network from it, and look up its new address with `vein id`.

**3.** On the page, open the old member with *Edit* and choose *Replace key*. Or:

```sh
vein net replace home MEMBER NEW_ADDRESS
```

The new machine gets the name, IPv4 address, permissions, groups, owner, expiry date and note of the old one, and the old key has no access any more. Its IPv6 address is a
new one. A machine that talked to the old one just before may take up to a minute to find the new one.

:::danger[Be careful]
Never run two machines with one key. They push each other off the network again and again, and the page says so. Remove the file `identity` from a
disk image or a copy of a virtual machine before its first start.
:::

## Keep track of machines

Under *Edit*, each member has these two for you. Members do not see them:

- **Owner:** the person who answers for the machine. `vein net owner home MEMBER NAME` sets it too.
- **Note:** anything you want to remember.

Below the members, the page lists those that have been offline for 90 days or more, with their owners. They keep their access until you revoke it.

## Open networks

Anybody who knows the ID of an **open** network gets in without approval. Create one with `vein net new party 10.80.0.0/16 open`, or change *Access* in the
settings of a network.

A machine that got in like this is removed when nobody has heard of it for 30 days. `vein net strangers party 12h` changes the time. One that you
approve, name or give a note stays.

If many strangers may come at once, `vein net rush party on` turns on approval when they take half of the free places within a day. Honest machines then
wait too, until you say `vein net rush party over`.

## See how members reach each other

`vein net links home on` asks all members whom they talk to, and whether they do so directly or through a heart. `vein net links home` then shows it,
and so does the page. In its settings this is *Connection reports*. It is off at first, since it shows who talks to whom, and each member can [refuse it](/docs/machine/permissions/#reports-that-you-can-turn-off).
