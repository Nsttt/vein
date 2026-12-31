---
title: Members and invites
description: Invite machines, verify pending requests, revoke access and replace member keys.
---

Manage the network in **Members** in the console, or use `vein net` on the controller.
On a Docker host, prefix each command with `docker compose exec node`. On a standalone controller, use administrator privileges.
Replace `home` with the network name and `ADDRESS` with the member's 16-character node address.

## Add a machine

In **Members → Add machine**, select the type of invite. These examples assume a private network.
On an [open network](/docs/network/members/#open-networks), machines can join without approval.

| Invite | Who can join | Default validity |
|---|---|---|
| Regular | Each machine requests approval. Verify each address. | Reusable |
| Pre-approved, single use | The first machine to use it | 7 days |
| Pre-approved, unlimited uses | Every machine that uses it during the validity period | 1 hour |

:::caution[Warning]
A pre-approved invite grants access. Treat it like a password. The controller displays it only once.
On the joining machine, use `sudo vein join -` and paste the secret into standard input to keep it out of shell history.
:::

Run only the command for the type of invite you need.

```sh
vein net invite home               # Regular invite
vein net invite home once nas      # Single use, with the member name nas
vein net invite home hour          # Multiple uses within an hour
```

Regular invites start with `vein1/` and pre-approved invites with `vein1-secret/`.
After a [controller handover](/docs/network/lost-controller/#let-another-member-take-over), these prefixes change to `vein2/` and `vein2-secret/`.

`vein net invite home list` lists active tickets. `vein net invite home revoke ID` revokes a ticket.
Members that already used the invite keep their access.

### Approve a machine

List pending requests with `vein net members home`. Compare the node address with the address shown by the app or `vein id`
on the joining machine. Approve only a match. The name is self-reported.

Select **Approve** in the console, or run one of these commands. The second form specifies an IPv4 address in the network's subnet.

```sh
vein net approve home ADDRESS
vein net approve home ADDRESS 10.77.0.9
```

<a id="approve-it-before-it-asks"></a>

### Approve by address

If you know its address already, it gets in at once when it joins. On the page this is *Approve by address*, or:

```sh
vein net expect home ADDRESS nas
```

### Deny a machine

Use `vein net deny home ADDRESS` for a pending request. Use `vein net revoke` for a current member. `vein net approve` restores access.

## Revoke access

On the page, open the member with *Edit* and choose *Revoke access*. Or:

```sh
vein net revoke home ADDRESS
```

The others stop talking to it within seconds, as soon as they hear of it. It keeps its name and address, and you find it under *Revoked* on the page. *Restore access* there, or `vein net approve`, lets it back in.

<a id="give-a-machine-an-expiry-date"></a>

## Set a membership expiry date

A member with an expiry date is a **guest**. After that it loses access by itself, also when nobody looks:

```sh
vein net until home ADDRESS 7d          # or 12h, or forever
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
vein net replace home ADDRESS NEW_ADDRESS
```

The new machine gets the name, IPv4 address, permissions, groups, owner, expiry date and note of the old one, and the old key has no access any more. Its IPv6 address is a
new one. A machine that talked to the old one just before may take up to a minute to find the new one.

:::danger[Be careful]
Never run two machines with one key. They push each other off the network again and again, and the page says so. Remove the file `identity` from a
disk image or a copy of a virtual machine before its first start.
:::

## Keep track of machines

Under *Edit*, each member has these two for you. Members do not see them:

- **Owner:** the person who answers for the machine. `vein net owner home ADDRESS NAME` sets it too.
- **Note:** anything you want to remember.

Below the members, the page lists those that have been offline for 90 days or more, with their owners. They keep their access until you revoke it.

## Open networks

Anybody who knows the ID of an **open** network gets in without approval. Create one with `vein net new party 10.80.0.0/16 open`, or change *Access* in the
settings of a network.

A machine that got in like this is removed when nobody has heard of it for 30 days. `vein net strangers party 12h` changes the time. One that you
approve, name or give a note stays.

If many strangers may come at once, `vein net rush party on` turns on approval when they take half of the free places within a day. Honest machines then
wait too, until you say `vein net rush party over`.

<a id="see-how-members-reach-each-other"></a>

## Connection reports

`vein net links home on` asks all members whom they talk to, and whether they do so directly or through a heart. `vein net links home` then shows it,
and so does the page. In its settings this is *Connection reports*. It is off at first, since it shows who talks to whom, and each member can [refuse it](/docs/machine/permissions/#optional-reports).
