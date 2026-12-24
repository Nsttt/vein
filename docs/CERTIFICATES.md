# Certificates: the plan for config version 3

**Nothing of this is built.** [SPEC.md](SPEC.md#4-networks) says how networks work today. This is the design that comes next, so that it can
be argued about before there is code.

Today the controller signs one file with the settings and every member in it. Version 3 cuts that file into pieces: one for the settings,
and one **certificate** for each member. Everybody still holds all pieces, so nothing that works today is lost. But when something changes,
only the piece that changed goes out.

## Why

- **Size.** When one member of 1024 is renamed, everybody fetches the whole file again. The largest one has 153,066 bytes, and 1023 members
  fetch it: 157 MB that the controller sends for one name. With certificates it is at most 441 bytes for each, or 0.45 MB.
- **Room to grow.** The file has fixed fields, and a reader refuses anything it does not know. So each new idea is a new version for
  everybody. #7, #10, #13 and #14 all wait for one. Here a new idea is a new field.
- **More than 1024 members, and members that do not see each other.** Neither is part of the first steps. But both need a member that can
  prove by itself that it belongs, and that is what a certificate is.

What stays: the WireGuard handshake, the 80-bit addresses, the network id, and the MAC and IPv6 address that follow from a key.

## Why not ZeroTier's certificates as they are

A ZeroTier certificate says that a node is on a network, and when that was signed. Two members accept each other if the times of their
certificates are close enough. So a member is put out by giving it no new certificate, with a revocation to make it faster, and everybody
else has to fetch new ones all the time.

It does not say who has which IP address. That takes a second kind of certificate. And nobody knows all members, so finding the owner of an
address takes a question to many.

Vein's members know all of that today without asking, also while the controller is off. The first steps keep it so.

## The pieces

All three are signed by the controller. Each starts with `version u8 (3) | suite u8 | netid[12]` and ends with the signature. Suite 1 is
Ed25519 with BLAKE2s-256. The suite fixes how long hashes and signatures are, so a reader knows where the fields end, and another suite can
follow without another layout. #7 asks for that. Times are Unix seconds.

**The charter** has the settings: name, MTU, subnet, rules, routes, DNS, broadcast.

    charter = start | issued_at u64be | fields | signature over ("vein charter v3" || all before it)

**A certificate** is about one member. Its address stands outside the fields, so that a node can sort and remove a certificate even when it
does not know the kind of key in it. If it does know the keys, the address must follow from them.

    certificate = start | addr[10] | issued_at u64be | fields | signature over ("vein member v3" || all before it)

**The head** says which charter and which certificates count now. It is what a member asks for first. With suite 1 it has 162 bytes.

    head = start | revision u64be | issued_at u64be | member_count u32be | charter hash[32] | members hash[32]
         | signature over ("vein head v3" || all before it)

A hash of a charter or a certificate covers all its bytes, with the signature. Otherwise somebody who passes one on could spoil the signature
without anybody noticing. The members hash is BLAKE2s-256 over the hashes of all certificates, one after the other, in the order of the
addresses, compared byte by byte. Without members it is the hash of nothing. So:

- **Who is in the network is who is under the head.** A certificate that is not, does not count, whoever signed it and whenever.
- **Putting somebody out needs no list of revoked certificates.** The next head leaves it out. That is as fast as today.
- One signature vouches for everything. A new member checks one, and not 1024.

A node keeps two heads apart: the one **in force**, whose pieces it has and has checked, and the one it is **fetching**. Whatever it says about
its revision is about the first. So a fetch that breaks off is taken up again, and never passes for done. For a new head, the first of these
that fits decides:

1. It has the same revision as one of the two, and another count or hash. It is refused, and the node says so: the controller has signed two
   different things.
2. It has the same revision as one of the two, and the same count and hashes. There is nothing new. If it is the one being fetched, a fetch
   that has stopped goes on where it was. A later `issued_at` only says that nothing had changed until then.
3. Its revision is lower than that of either of the two. It is old, and changes nothing. Answers can arrive in another order than they left.
4. The node is fetching, and pieces have come within the last 2 seconds. It finishes that first, as today, and then asks for news at once. Else
   a network that keeps changing would never be fetched. What it finishes may be behind already, but it is newer than what was in force.
5. All others are worth fetching. It takes the place of a fetch that has stopped, if there is one, and comes into force with its pieces, and
   not before.

The head in force is saved with its pieces, so a restart does not make a node forget how far it was.

**What is down stays down.** There are two ways to get there:

- *The controller says "denied" or "no such network".* The node drops the fetch under way and all pieces, also those it has saved, and keeps
  only the head, to compare. It now has nothing in force, and says revision 0. After that, only a head that the controller itself sends in
  answer to a new NET_HELLO brings the network back, and never one that was on its way or that another member has. It may be the very head the
  node kept, if the "denied" was late. Then the node fetches all of it again. An older one still changes nothing, and one with the kept
  revision and other hashes is refused, as in rule 1.
- *The node does not know something that it must know.* That revision still comes into force and is saved, with the network down. So a restart
  does not bring back the older settings. A later revision without that field ends it, and so does a newer Vein that knows the field.

## Fields

They are written like those of HELLO: `kind u16be | len u16be | value`, each kind at most once, in rising order. The charter, the certificate
and the rule have a table of kinds each.

**The highest bit of a kind says that a reader must know it.** It is part of the number: fields are sorted with it, and no number is used
both with and without it. Without the bit, a node that does not know the field skips it. With the bit:

- In the charter, the node takes the network down and says that this Vein is too old for it.
- In a certificate, the node has nothing to do with that one member, and says so. It keeps the certificate, because the members hash covers it,
  and what it does know in there still counts: nobody else may use that member's IP address. If it is the node's own certificate, the
  node takes the network down, as above.

The question for each new field is: *is a node that skips this less safe than its owner thinks?* If so, it gets the bit.

| in | field | must know | value |
|---|---|---|---|
| charter | name, MTU, subnet, DNS, broadcast off | MTU, subnet and broadcast | as in version 2 |
| charter | rules | yes | see below |
| charter | routes | no | as in version 2 |
| charter | groups: number and name | no | for people. Rules use the number (#10) |
| charter | the exchange against quantum computers is required | yes | empty (#7) |
| charter | the key that may hand the network over | no | #14 |
| certificate | X25519 key | yes | 32 bytes. A longer kind of key is another field |
| certificate | Ed25519 key | yes | the same |
| certificate | IPv4 address | yes | |
| certificate | bridge | yes | empty: it is one if the field is there |
| certificate | name | no | |
| certificate | groups it is in, at most 8 | yes | u16be each, in rising order, each once (#10) |
| certificate | end date | yes | Unix seconds (#13) |

The rules are one field, and each rule in it is `len u16be | action u8 | fields`. **All fields and actions of a rule must be known,** bit or
not: a rule with a condition left out matches more than it says, and a `drop` that is skipped lets traffic in. If one is not known, that counts
as a field of the charter that must be known and is not.

**Before the operator turns something on,** the page should say who would be left behind. So a member says what it knows when it asks for news,
in a field of NET_HELLO (after #42): the must-know kinds of the charter, those of a certificate, all kinds of a rule, and the actions, as
four lists. The page can then say: "nas is too old for rules with groups and would lose the network."

## Fetching what changed

1. A node says which revision it has in force: NET_HELLO, as today.
2. The controller looks up who is asking, as today. A member gets the head. Everybody else gets NET_STATUS and nothing more: waiting for
   approval, denied, or no such network. The last two take the network down, and the controller repeats them as today when it puts
   somebody out or deletes a network. A head is never the answer to a node that is not a member, and neither is a piece.
3. If the head has a higher revision, the member asks for the changes from its revision to that one. It gets the charter if that is another
   one, and for each address that differs either the certificate that counts now, or that it is gone. Each address comes once, whatever
   happened to it in between.
4. It applies them to a copy and computes both hashes. If they are those of the head, the copy goes into force, all of it at once. If not,
   or if the controller does not remember a revision that old, it asks for everything at that revision.

Every request names the revision it leads to, and the answer is the same bytes until the last chunk. If the network changes meanwhile, the
controller keeps the last few revisions for those who are halfway, as today. If it does not have the wanted one any more, it answers with
the present head, which the member treats like any other. The fetch has stopped then, so by rule 5 it starts again from the revision in force.

The controller saves the signed head, charter and certificates as they are, before it tells anyone. It does not make them anew when it starts:
with another `issued_at` they would have other hashes under the same revision, and every member would refuse them.

The checks of today apply before anything goes into force: no two members share a key, address, MAC or IPv4 address, and every limit holds.

New messages get new numbers from 0x14 on. An older node drops those and is told nothing. There has been no release, so version 2 goes
away with this, and a controller turns its saved networks into version 3 when it starts. Members have to be updated along with it.

| what a member fetches, at most | version 2 | version 3 |
|---|---|---|
| after one member has changed | 153,066 bytes | 441 bytes: the head and one certificate |
| after a setting or a rule has changed | 153,066 bytes | about 25 KB: the head and the charter |
| everything, with 1024 members | 153,066 bytes | about 310 KB |
| everything, with 1024 names of 10 letters and nothing else set | 82 KB | 195 KB |

A KB is 1000 bytes, and the numbers leave out what packets add. A certificate has 279 bytes at most, with a name of 63 letters, 8 groups and an
end date. The largest charter is an estimate, without names of groups, since a rule is a little longer than today. The first fetch gets
bigger, mostly by a signature and a header for each member. That is the price, and each member pays it once.

## The steps

Each is useful by itself, and can be the last one.

1. **Version 3 with the pieces, and all members hold all of them.** It does what version 2 does, and no more. After it, #7, #10, #13 and
   #14 can each add their fields alone.
2. **Members pass it on** (#8), to other members only. A head with the same revision and a later time says "revision N was still the newest
   then". How a node picks between several members that offer something is to be written with this step. Whatever it is, it has to keep this:
   - **The first head comes from the controller.** An old one has a good signature too, and could still list somebody who was put out. A
     node with nothing in force cannot tell. After that it only goes forward. "Denied" and "no such network" count only from the controller.
   - **A head proves what is right, and not that the sender has it.** A member can offer a true head and then send rubbish or nothing. That
     must not keep a node from a newer revision that somebody else can deliver, nor make it fetch without end.
   - Two different heads with one revision are reported, wherever they come from.

   It has a price. A member that cannot reach the controller may hear of revision 11, which lets somebody in, and not yet of 12, which puts
   them out again. Until 12 arrives it talks to them. Today it would not have heard of 11 either. We take that: the same way brings it 12,
   and without it nobody could be let in while the controller is out of reach, which #8 asks for.
3. **Networks where members do not hold everything:** for more than 1024 members, or for members that should not see each other. A member
   then shows its certificate when it opens a session. This needs a design of its own. It has to answer:
   - Who says which member has an IP address while the controller is off?
   - How does a member learn that somebody was put out, when it does not hold the list? Here a list of revoked certificates is needed.
   - Nodes would have to answer handshakes of strangers, which they refuse today. What does that cost under attack?
   - Who gets a broadcast? #12 has a part of the answer.

   A network says in its charter that it is of this kind, in a field that must be known. All others stay as they are.

## What this does not change

- Whoever runs the controller decides who is in. Whoever steals its key can do the same, until #14.
- In steps 1 and 2 every member sees the names, keys and addresses of all others.
- A heart learns none of this. It does not see heads, charters or certificates.

## To decide

- **Does a certificate need a signature of its own in step 1?** The head vouches for it already, and without it the first fetch would be
  66 KB smaller. Proposal: sign it. Step 3 needs that, and adding it later would change every certificate.
- **How many changes does a controller remember?** Proposal: the last 1024. Who was away for longer fetches everything.
- **An end date and a wrong clock.** Proposal: a member still counts for an hour after its end date. The controller puts it out on time.

## Step 1 is done when

- [ ] SPEC.md has the number of every kind and the bytes of every message and value. This text leaves them open.
- [ ] Two programs, ours and one in Python written from SPEC.md alone, make the same bytes for the same network.
- [ ] A lab with version 3 passes everything that `lab/all.sh` checks today.
- [ ] In the simulator, a new name for one of 1024 members costs each member less than 1 KB.
- [ ] A test takes thousands of random changes in random steps, and ends at the same members as a fresh fetch.
- [ ] A test has a field from the future in the charter, in a certificate, in the node's own
      certificate and in a rule, with and without the bit.
- [ ] No cut or changed byte of a head, charter, certificate or list of changes traps, and `tools/fuzz.sh` covers all four.
- [ ] Tests change the network while a member is fetching, once and every second, cut a fetch off, restart the node or the controller, and ask
      for a revision that is gone. Each time the member ends at the newest one.
- [ ] A test has two heads with the same revision that differ, also while the first is being fetched.
- [ ] A node hears "denied" in the middle of a fetch, and another one does not know a field that it must know. Both stay down, also after a
      restart. Let in again at the same revision, the first one comes back.
- [ ] A node that is waiting, denied or put out gets no head and no piece. One whose network was deleted takes it down.
- [ ] A member that was put out is refused as fast as before: `lab/revoke.sh`.
- [ ] A controller with a saved network of version 2 starts, and its members keep their addresses.
