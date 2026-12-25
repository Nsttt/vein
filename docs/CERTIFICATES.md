# Certificates: why a network's config comes in pieces, and what comes next

[SPEC.md](SPEC.md#4-networks) has the format, byte by byte. This is about the reasons, about how to add something, about how a network
gets another controller, and about two steps that are not built yet.

Up to config version 2 the controller signed one file with the settings and every member in it. Version 3 cuts that file into pieces: a
**charter** with the settings, a **certificate** for each member, and a **head** that says which of them count now. Everybody still holds all
pieces, so nothing that worked before is lost. But when something changes, only the piece that changed goes out.

## Why

- **Size.** When one member of 1024 got another name, everybody fetched the whole file again. The largest had 153,066 bytes, and 1023
  members fetched it: 157 MB that the controller sent for one name.
- **Room to grow.** The file had fixed fields, and a reader refused anything it did not know. So each new idea was a new version for
  everybody. #7, #10, #13 and #14 all waited for one. Now a new idea is a new field.
- **More than 1024 members, and members that do not see each other.** Neither is there yet. But both need a member that can prove by itself
  that it belongs, and that is what a certificate is.

| what a member fetches, at most | version 2 | version 3 |
|---|---|---|
| after one other member has changed | 153,066 bytes | 465 bytes: the head and one certificate |
| after a setting or a rule has changed | 153,066 bytes | about 25 KB: the head and the charter |
| everything, with 1024 members | 153,066 bytes | 336,210 bytes |

The numbers leave out what packets add. The first fetch got bigger, mostly by a signature and a header for each member. That is the price. A
member pays it when it joins, and again when it missed something that the controller does not remember any more: that forgets what changed
when it restarts, and keeps the last 1024 changes.

**Update every machine.** A Vein from before version 3 stays on its networks beside newer ones, with the settings it has. It still
hears when it is put out itself. But it does not understand what else an updated controller says, so it hears of no other change, and goes on
talking to somebody else who was put out. The others do not.

## Why not ZeroTier's certificates as they are

A ZeroTier certificate says that a node is on a network, and when that was signed. Two members accept each other if the times of their
certificates are close enough. So a member is put out by giving it no new certificate, with a revocation to make it faster, and everybody
else has to fetch new ones all the time.

It does not say who has which IP address. That takes a second kind of certificate. And nobody knows all members, so finding the owner of an
address takes a question to many.

Vein's members know all of that without asking, also while the controller is off. Who is in the network is who is under the head, so putting
somebody out needs no list of revoked certificates and no dates: the next head leaves them out.

## Adding a field

Ask: *is a node that skips this less safe than its owner thinks?* If so, the kind gets the highest bit, and a node that does not know it turns
the network off, or leaves that one member alone. If not, it gets no bit, and older nodes go on without it. Then take the next free number of
the table in SPEC.md, write it down there, and add it to `lab/vectors/identity_wire.py`, which writes the same bytes without our code.

What is waiting for a field, and what it should be:

| in | field | must know | issue |
|---|---|---|---|

**Groups** were the first with the bit. Their numbers are in the certificate, with the bit: whoever skips them would let a member do what a rule for its group forbids. The names are in
the charter without it, since rules use the number. A rule has one field for the group of who sends and one for who gets it, and not a new kind of range, so that a rule can name
a group and a range together. That is how machines behind one bridge are told apart.

**Who would be left behind** is said before the operator turns such a thing on. A member names the must-know kinds that it knows, in the field
KNOWS of NET_HELLO, and whoever says nothing knows what there was before that field. The controller compares what it is about to sign with
that, and refuses it with a sentence such as "nas is too old for rules with groups and would lose the network", until the operator insists. So a new kind with the bit
goes into two more places: the lists in `core/network/known.blood`, and its word for people in `node/networks/known.blood`. [SPEC.md](SPEC.md#what-a-member-knows) has the rest.

Why the member lists every kind, and not only a number for its version: a feature can be taken back or come to one branch first, and then a number
says something wrong. The list has 48 bytes today.

**End dates** (#13) have the bit as well: whoever skips one would go on talking to somebody whose time is over. The controller puts a member out on time, and members go by the date in the certificate only while they cannot ask it, an hour later.
[SPEC.md](SPEC.md#end-dates) says why.

## Another controller for a network

The ID of a network starts with the address of its first controller, and that address is a hash of the controller's key. So without more, a key
that was stolen or lost means a new network, and every machine has to join again. A **handover** gives the network a new controller with a key of
its own, under the same ID.

It takes a third key, the **handover key**. The charter names it, and its owner keeps it off the controller, like `artery.json` stays off the
hearts. It signs one thing only: who the controller is from now on. It cannot sign a config.

### What is signed

    handover = version u8 (1) | netid[12] | number u32be | by ed[32] | to x[32] ed[32] | next ed[32]
             | signature[64] over ("vein handover v1" || all before it), by the key `by`

`number` is 1 for the first handover of a network, and one more each time. `to` is the new controller. `next` is the key that may sign the
handover after this one. The charter has the same in a field of its own: a number, and the key that may sign the handover with that number.

### How a member checks it

A member keeps three things for each network, and saves them: who the controller is, which key may sign the next handover and with which number,
and the handovers that it has followed. It takes a handover only if all of this is so:

- it is for this network, and its number is the next one;
- `by` is the key that the member wrote down, and the signature is good.

Then `to` is the controller and `next` is the key for the number after it. Several handovers are followed one after the other, so a member that was
off during two of them needs both. Each node keeps the last 64.

**Who brings it does not matter.** Everything in it is checked by itself. So #8 can let members pass it on.

**The first key that a member hears of stays.** If it took each new one that the charter names, whoever steals the controller's key could name their own,
and the owner's key would be worth nothing. So the key changes only with a handover. The controller refuses to name another one, and a member
that sees another one in a charter goes on with the first and says so in `problems`. That means a handover key that is lost cannot be replaced. The network
goes on without one, as every network did before.

### What stops a false or an old one

- **A false one** is not signed by the key that the member wrote down. The old controller cannot make one, nor can a heart or a member.
- **An old one** has a number that has been used. One for another network has another ID in it.
- **Two different ones with one number,** both with good signatures, mean that the owner made a mistake or that the handover key was stolen. A member stays with
  the first that it got and says so in `problems`, as with two heads. If `next` is the same key in both, a further handover with the next number brings everybody
  together again: it follows from either of the two. That is why `vein handover sign` names the same key again, unless it is given another one.

### How revisions go on

A thief could sign a last config with the highest revision there is, and nothing would come after it. So a revision counts only among those of one
controller. A member that follows a handover keeps the config that it has in force, and takes the first head of the new controller, whatever its
revision. From then on, a head or a word of the old one is a stranger's.

### How the new controller starts

It has to be on the network before. Members answer only machines that they know, and what it needs is in the config that every member has: the settings, rules, routes,
members, their names, addresses and rights. It makes a network out of that, signs all of it with its own key, and saves it before anybody hears of it.

What only the old controller knew is not in there: notes, machines that were expected or ignored, those that were put out, and
whether the network was open. So it starts closed, and nobody who was put out gets back in by asking.

Then it calls every member and sends the handover. A member that follows asks it for the config, and that is how it knows. It goes on calling the
others, each once a minute at most and two a second in all, and after an hour every five minutes. So a member that was off hears it soon after it comes back.

### While the old and the new controller are both on

- **Members that have followed** take nothing from the old one.
- **The others** go on with the old one until the new one has reached them.
- **The old one, if it is still its owner's,** gets the handover from the new one. It checks it like a member, stops being the controller, and keeps the settings
  in a file. To whoever still asks it, it answers with the handover. That also leads there who has only the ID of the network.
- **The old one, if it is a thief's,** goes on. It can still tell those who have not heard of the handover whatever it wants. It can put the new controller and all others
  out of their list, and then such a member does not answer when the new one calls. There the owner of the machine has to leave the network and join it again
  with a new invite. The same is so for members that the thief has put out before the handover. So hand over soon.

If the old controller is on the network itself, it stays a member after the handover. If its key was stolen, put it out.

### A new machine

It knows nothing but its invite. For a network that was never handed over the ID says it all, and the invite is what it always was. After a handover the
invite also has the key of the present controller, and is marked `vein2`, so that an older Vein says that it has to be updated. An old invite then leads to the old
controller, which leads on to the new one if it is on and honest. Give out no old invites after a theft.

An invite that lets in by itself has the key too, and is marked `vein2-secret`. The machine shows its ticket to that controller and to nobody else. The ones that the old
controller made are good for nothing after a handover, since the new one never had them.

An invite never changes the controller of a network that a machine is on already. Otherwise a false invite could take over what works.

### Networks from before this

They have no handover key, and no new network has one by itself, since it must not be made on the controller. The page and `vein net handover` say so, and what follows from it:
if the key of this controller is lost or stolen, every machine has to join a new network. To get one:

1. `vein handover init`, on another machine. It writes `handover.json`, which has the secret, and prints a line with the public key. The line is signed with
   the key, so a wrong letter is noticed. That matters because the key cannot be changed later.
2. Paste the line into the page, or `vein net handover NETWORK LINE` on the controller. The next charter has the key.

Members write it down when they get that charter. One that is off until after a handover never saw the key, and has to join again. So has one that
the thief reached first. An older Vein skips the field, and stays with the old controller until it is updated. Its saved charter has the key, so it can
follow then.

## Next: members pass it on (#8)

To other members only. A head with the same revision and a later `issued_at` would say "revision N was still the newest then". How a node picks
between several members that offer something is to be written with this step. Whatever it is, it has to keep this:

- **The first head comes from the controller.** An old one has a good signature too, and could still list somebody who was put out. A node with
  nothing in force cannot tell. After that it only goes forward. "Denied" and "no such network" count only from the controller. A node that was
  refused has to remember the head it had across a restart, which it does not do today.
- **A head proves what is right, and not that the sender has it.** A member can offer a true head and then send rubbish or nothing. That must
  not keep a node from a newer revision that somebody else can deliver, nor make it fetch without end.
- Two different heads with one revision are reported, wherever they come from.

It has a price. A member that cannot reach the controller may hear of revision 11, which lets somebody in, and not yet of 12, which puts them out
again. Until 12 arrives it talks to them. Today it would not have heard of 11 either. We would take that: the same way brings it 12, and without
it nobody could be let in while the controller is out of reach, which #8 asks for.

## Later: networks where members do not hold everything

For more than 1024 members, or for members that should not see each other. A member then shows its certificate when it opens a session. That is
why each certificate has a signature of its own already, which nothing checks today: the head vouches for all of them.

This needs a design of its own. It has to answer:

- Who says which member has an IP address while the controller is off?
- How does a member learn that somebody was put out, when it does not hold the list? Here a list of revoked certificates is needed.
- Nodes would have to answer handshakes of strangers, which they refuse today. What does that cost under attack?
- Who gets a broadcast? #12 has a part of the answer.

A network would say in its charter that it is of this kind, in a field that must be known. All others stay as they are.

## What this does not change

- Whoever runs the controller decides who is in. Whoever steals its key can do the same, until the network is handed over.
- Every member sees the names, keys and addresses of all others.
- A heart learns none of this. It does not see heads, charters or certificates.
