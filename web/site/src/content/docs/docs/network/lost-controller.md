---
title: If the controller is lost
description: "Copies and handover keys: what to prepare, and what to do when it happens."
---

The **controller** is the one node that can change a network. Its key and its networks are in one place: the volume `node` of the container, or the
state directory of the machine. Without them, nobody can let a machine in or put one out any more.

**While it is only off, nothing is lost.** The network goes on, and only changes wait. This page is for when it does not come back.

## Prepare two things

Each helps in another case, so make both. It takes a few minutes, and you cannot do it afterwards.

| what happened | what helps | what you need for it |
|---|---|---|
| the disk or the machine broke, or you move to another one | [put a copy back](/docs/network/lost-controller/#put-a-copy-back). It is the same controller again, with everything that it knew | a copy, and `copy.key` |
| somebody stole its key, or there is no copy | [another member takes over](/docs/network/lost-controller/#let-another-member-take-over), with a key of its own | `handover.json` |

![A copy of the controller that broke is put on another machine. That has the same key, and the members follow it.](../../../../assets/docs/lost-1.svg "A copy: another machine is the same controller again, with the same key.")
![The controller is gone. The NAS, which was a member, is the controller now and has a key of its own. The other members follow it.](../../../../assets/docs/lost-2.svg "A handover: a member becomes the controller, with a key of its own. So this also helps when the old key was stolen.")

:::note[Important]
Make both keys on another machine, not on the controller. Keep them where you still find them in some years, such as with your passwords.
:::

The page cannot name either key for you, since whoever names one can read the copies or take the networks. So use the commands below. In the
container, they start with `docker compose exec node vein`, and otherwise with `sudo vein`.

### Keep copies

**1.** On another machine, make the key. This writes `copy.key` and prints a public key:

```sh
vein copy init
```

**2.** On the controller, name that public key:

```sh
docker compose exec node vein copy key age1...
```

From now on the controller makes a copy every 24 hours, and keeps the last seven. They are encrypted, and it cannot read them itself.

**3.** Take the copies elsewhere. They are in `/var/lib/vein/copies`, on the same disk as the controller. Download them on the page, or have the
controller write them to another place, which the container has to see:

```json
{ "copyDirectory": "/mnt/nas/vein" }
```

This goes into [`vein.conf`](/docs/reference/settings/#veinconf).

**See whether it works:** `vein copy` says when the last one was made. If one fails, the page and `vein status` say so. `vein copy now` makes one at
once, and `vein copy every 6` one every 6 hours.

A copy does not have `vein.conf`, nor the users of the page, which are on the volume `console`.

### Make a handover key

**1.** On another machine, make the key. This writes `handover.json` and prints a line for the next step:

```sh
vein handover init
```

**2.** On the controller, name it for each network. One key can serve several:

```sh
docker compose exec node vein net handover NETWORK vein-key1/...
```

**See whether it works:** the settings of the network say so under *If the controller is lost*.

If the network [hides its members](/docs/network/rules/#hide-machines-from-each-other), also choose a member that could take over, with *Can take over the network*
under *More*. It needs the whole list of members, and only the controller can give it that. The settings say so if there is none.

## Put a copy back

On a new controller that has no networks yet, open *Copies of this controller*, *Put a copy back* on the page. Give it the file and the last line of
`copy.key`. Or, where the node runs:

```sh
vein copy restore vein-ADDRESS-DATE.age copy.key
```

It starts again as the old controller. Members find it by themselves, and nobody joins again.

:::danger[Be careful]
Never run both. If the old one comes on again, it notices the other, says so and stops changing things. Switch it off, or run
`vein net rival NETWORK theirs` on the one that is to stay.
:::

**What to look at after that:**

- **Newer changes.** If something changed after the copy was made, the controller hears it from the first member that asks. It says what is different,
  and changes nothing until you tell it to go on, on the page of the network or with `vein net rival NETWORK theirs`.
- **Secret invites are gone,** since one may have been used after the copy. Make new ones.
- **Its own networks.** If the old one was on networks itself, the page says so, and `vein join` brings them back. The command does that by itself.
- **Its public address,** if it has one that you gave out. Change it there.

What the new machine had before is in `before-restore`, in its state directory. A copy also opens without Vein:

```sh
age -d -i copy.key FILE | tar -xf -
```

## Let another member take over

This works with `handover.json`, also when the key of the old controller was stolen. The new controller has to be a member already, since the others
know only who is on the network.

**1.** On that member, run this. It prints what to sign:

```sh
sudo vein net take NETWORK
```

**2.** Where `handover.json` is, sign it. This prints the last step:

```sh
vein handover sign handover.json REQUEST
```

**3.** Back on the member, run the line that you got:

```sh
sudo vein net take HANDOVER
```

The network keeps its ID, and nobody joins again. Members that are off follow when they are back. The page of the new controller says who has not yet.

**What to look at after that:**

- **If the key was stolen,** put the old controller out of the network, and give out new invites. They start with `vein2/`, and name the
  new controller.
- **Missing machines.** If the new controller had missed something, some machines on its list are not in. It says so, and you let in those that
  belong there.
- **What it does not know:** your notes, whom you expected, and whom you turned away. It starts with approval for each new machine.

## If you have prepared nothing

Without a copy and without a handover key, nobody can change the network any more. It goes on as it is, but every machine has to join a new one before
you can let anybody in or put anybody out.

## Have a network stop without its controller

A network goes on for as long as its controller is off. If you would rather have it stop at some point, set a limit:

```sh
vein net limit NETWORK 30d
```

A machine that hears nothing from the controller for that long, nor from a member that did, leaves the network until it hears again. On the page this
is *Machines out of touch*.

## Copy the whole volume

A `tar` of the volume works too, without any key. It is as secret as the volume itself:

```sh
(umask 077; docker compose exec -T node tar -C /var/lib/vein -cf - . >vein-node.new) && mv vein-node.new vein-node.tar
```

To put it back, before the first `docker compose up -d`:

```sh
docker compose run --rm -T --entrypoint tar node -C /var/lib/vein -xf - <vein-node.tar
```
