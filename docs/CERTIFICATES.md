# Certificates: why a network's config comes in pieces, and what comes next

[SPEC.md](SPEC.md#4-networks) has the format, byte by byte. This is about the reasons, about how to add something, and about two steps that
are not built yet.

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
| after one other member has changed | 153,066 bytes | 417 bytes: the head and one certificate |
| after a setting or a rule has changed | 153,066 bytes | about 25 KB: the head and the charter |
| everything, with 1024 members | 153,066 bytes | 323,878 bytes |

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
| charter | the exchange against quantum computers is required | yes | #7 |
| charter | the key that may hand the network over | no | #14 |
| certificate | end date | yes | #13 |

**Groups** were the first with the bit. Their numbers are in the certificate, with the bit: whoever skips them would let a member do what a rule for its group forbids. The names are in
the charter without it, since rules use the number. A rule has one field for the group of who sends and one for who gets it, and not a new kind of range, so that a rule can name
a group and a range together. That is how machines behind one bridge are told apart.

**Who would be left behind** is said before the operator turns such a thing on. A member names the must-know kinds that it knows, in the field
KNOWS of NET_HELLO, and whoever says nothing knows what there was before that field. The controller compares what it is about to sign with
that, and refuses it with a sentence such as "nas is too old for rules with groups and would lose the network", until the operator insists. So a new kind with the bit
goes into two more places: the lists in `core/network/known.blood`, and its word for people in `node/networks/known.blood`. [SPEC.md](SPEC.md#what-a-member-knows) has the rest.

Why the member lists every kind, and not only a number for its version: a feature can be taken back or come to one branch first, and then a number
says something wrong. The list has 38 bytes today.

An end date needs some patience for wrong clocks. Proposal: a member still counts for an hour after it, and the controller puts it out on
time.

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

- Whoever runs the controller decides who is in. Whoever steals its key can do the same, until #14.
- Every member sees the names, keys and addresses of all others.
- A heart learns none of this. It does not see heads, charters or certificates.
