# Certificates: why a network's config comes in pieces, and what comes next

[SPEC.md](SPEC.md#4-networks) has the format, byte by byte. This is about the reasons, about how to add something, about how a network
gets another controller, how members pass its config on, how to replace a controller, and how a network hides its members from each other.

Up to config version 2 the controller signed one file with the settings and every member in it. Version 3 cuts that file into pieces: a
**charter** with the settings, a **certificate** for each member, and a **head** that says which of them count now. Everybody still holds all
pieces, unless the network [hides its members](#networks-that-hide-their-members), so nothing that worked before is lost. But when something changes, only the piece that changed goes out.

## Why

- **Size.** When one member of 1024 got another name, everybody fetched the whole file again. The largest had 153,066 bytes, and 1023
  members fetched it: 157 MB that the controller sent for one name.
- **Room to grow.** The file had fixed fields, and a reader refused anything it did not know. So each new idea was a new version for
  everybody. #7, #10, #13 and #14 all waited for one. Now a new idea is a new field.

| what a member fetches, at most | version 2 | now, in version 5 |
|---|---|---|
| after one other member has changed | 153,066 bytes | 17.6 KB: the head, its lasting signature and one certificate |
| after a setting or a rule has changed | 153,066 bytes | 49.2 KB: the head, that signature and the charter |
| everything, with 1024 members | 153,066 bytes | 324,630 bytes |

**Version 4 added the lasting signature,** which a quantum computer is not known to forge. It has 17 KB. That would have been far too much for each certificate, but the head vouches for all of
them, so one is enough for everything. A member gets it with each change. Its other form has 8 KB and takes twenty times as long to make, and a controller stands still while it signs.

**Version 5 took the signatures off the charter and the certificates.** Until then the controller signed each of them as well, so that a member could prove one day with its certificate alone that it
belongs. Nothing ever checked those signatures, since the head has the hash of every byte. They were of today's kind only, so nobody could have trusted one alone. And what looks like protection and is none
misleads whoever reads the code.

The numbers leave out what packets add. The first fetch got bigger, by what a header and the lasting keys take for each member. That is the price. A
member pays it when it joins, and again when it missed something that the controller does not remember any more: that forgets what changed
when it restarts, and keeps the last 1024 changes.

**Older versions are left behind.** Vein 0.1 does not talk to this one, and addresses cover more keys since version 4, so every machine gets a new one. Networks have to be made and joined again. Before 1.0.0 that may happen again.

## Why not ZeroTier's certificates as they are

A ZeroTier certificate says that a node is on a network, and when that was signed. Two members accept each other if the times of their
certificates are close enough. So a member is revoked by giving it no new certificate, with a revocation to make it faster, and everybody
else has to fetch new ones all the time.

It does not say who has which IP address. That takes a second kind of certificate. And nobody knows all members, so finding the owner of an
address takes a question to many.

Vein's members know all of that without asking, also while the controller is off. Who is in the network is who is under the head, so putting
somebody out needs no list of revoked certificates and no dates: the next head leaves them out.

## Adding a field

Ask: *is a node that skips this less safe than its administrator thinks?* If so, the kind gets the highest bit, and a node that does not know it turns
the network off, or leaves that one member alone. If not, it gets no bit, and such nodes go on without it. Then take the next free number of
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
says something wrong. The list has 50 bytes today.

**Expiry dates** (#13) have the bit as well: whoever skips one would go on talking to somebody whose time is over. The controller revokes a member on time, and members go by the date in the certificate only while they cannot ask it, an hour later.
[SPEC.md](SPEC.md#expiry-dates) says why.

## Another controller for a network

The ID of a network starts with the address of its first controller, and that address is a hash of the controller's key. So without more, a key
that was stolen or lost means a new network, and every machine has to join again. A **handover** gives the network a new controller with a key of
its own, under the same ID.

It takes a third key, the **handover key**. The charter names it, and the operator keeps it off the controller, like `artery.json` stays off the
hearts. It signs one thing only: who the controller is from now on. It cannot sign a config.

### What is signed

    handover = version u8 (2) | netid[12] | number u32be | by[32] | to x[32] ed[32] lasting[32] | next[32]
             | signature[7984] over all before it, by the key `by`: one of Ed25519 and one of SLH-DSA

`number` is 1 for the first handover of a network, and one more each time. `to` is the new controller. `next` is the key that may sign the
handover after this one. The charter has the same in a field of its own: a number, and the key that may sign the handover with that number.

### How a member checks it

A member keeps three things for each network, and saves them: who the controller is, which key may sign the next handover and with which number,
and the handovers that it has followed. It takes a handover only if all of this is so:

- it is for this network, and its number is the next one;
- `by` is the key that the member wrote down, and the signature is good.

Then `to` is the controller and `next` is the key for the number after it. Several handovers are followed one after the other, so a member that was
off during two of them needs both. Each node keeps the last 64.

**Who brings it does not matter.** Everything in it is checked by itself. So [members pass it on](#members-pass-it-on).

**The first key that a member hears of stays.** If it took each new one that the charter names, whoever steals the controller's key could name their own,
and the operator's key would be worth nothing. So the key changes only with a handover. The controller refuses to name another one, and a member
that sees another one in a charter goes on with the first and says so in `problems`. That means a handover key that is lost cannot be replaced. The network
goes on without one, as every network did before.

### What stops a false or an old one

- **A false one** is not signed by the key that the member wrote down. The old controller cannot make one, nor can a heart or a member.
- **An old one** has a number that has been used. One for another network has another ID in it.
- **Two different ones with one number,** both with good signatures, mean that the operator made a mistake or that the handover key was stolen. A member stays with
  the first that it got and says so in `problems`, as with two heads. If `next` is the same key in both, a further handover with the next number brings everybody
  together again: it follows from either of the two. That is why `vein handover sign` names the same key again, unless it is given another one.

### How revisions go on

A thief could sign a last config with the highest revision there is, and nothing would come after it. So a revision counts only among those of one
controller. A member that follows a handover keeps the config that it has in force, and takes the first head of the new controller, whatever its
revision. From then on, a head or a word of the old one is a stranger's.

### How the new controller starts

It has to be on the network before. Members answer only machines that they know, and what it needs is in the config that every member has: the settings, rules, routes,
members, their names, addresses and rights. It makes a network out of that, signs all of it with its own key, and saves it before anybody hears of it.

What only the old controller knew is not in there: notes, machines that were expected or denied, those that were revoked, and
whether the network was open. So it starts private, and nobody who was revoked gets back in by asking.

Then it calls every member and sends the handover. A member that follows asks it for the config, and that is how it knows. It goes on calling the
others, each once a minute at most and two a second in all, and after an hour every five minutes. So a member that was off hears it soon after it comes back.

### While the old and the new controller are both on

- **Members that have followed** take nothing from the old one.
- **The others** go on with the old one until the new one has reached them.
- **The old one, if the operator still has it,** gets the handover from the new one. It checks it like a member, stops being the controller, and keeps the settings
  in a file. To whoever still asks it, it answers with the handover. That also leads there who has only the ID of the network.
- **The old one, if it is a thief's,** goes on. It can still tell those who have not heard of the handover whatever it wants. It can put the new controller and all others
  out of their list, and then such a member does not answer when the new one calls. There somebody has to leave the network and join it again
  with a new invite. The same is so for members that the thief has revoked before the handover. So hand over soon.

If the old controller is on the network itself, it stays a member after the handover. If its key was stolen, revoke it.

### A new machine

It knows nothing but its invite. For a network that was never handed over the ID says it all, and the invite is what it always was. After a handover the
invite also has the key of the present controller, and is marked `vein2`. An old invite then leads to the old
controller, which leads on to the new one if it is on and honest. Give out no old invites after a theft.

A pre-approved invite has the key too, and is marked `vein2-secret`. The machine shows its ticket to that controller and to nobody else. The ones that the old
controller made are good for nothing after a handover, since the new one never had them.

An invite never changes the controller of a network that a machine is on already. Otherwise a false invite could take over what works.

### How a network gets its key

No network has a handover key by itself, since it must not be made on the controller. The page and `vein net handover` say so, and what follows from it:
if the key of this controller is lost or stolen, every machine has to join a new network. To get one:

1. `vein handover init`, on another machine. It writes `handover.json`, which has the secret, and prints a line with the public key. The line is signed with
   the key, so a wrong letter is noticed. That matters because the key cannot be changed later.
2. `vein net handover NETWORK LINE` on the controller, as an administrator. The page and the token of the controller cannot do that, since whoever has the key can take the network for good. The next charter has the key.

Members write it down when they get that charter. One that is off until after a handover never saw the key, and has to join again. So has one that
the thief reached first.

## Members pass it on

A member hands what it has to other members of the network, and to nobody else. So one that cannot reach the controller still hears that somebody was revoked
or approved, from a third one that can. The code is in `core/network/passing.blood`, and the bytes are in [SPEC.md](SPEC.md#members-pass-it-on).

It takes two small messages. NET_NEWS says "this is the head that I have", and NET_ASK "I have revision N: have you a newer one?". The pieces travel as they do
from the controller. Nothing new is signed: a head proves by itself that the controller said it.

**Why not NET_HELLO and NET_HEAD?** With messages of their own nobody can take what a member says for the word of the controller.

### What stays with the controller

- **The first head.** An old one has a good signature too, and could still list somebody who was revoked. A node with nothing in force cannot tell. So it takes no
  head from a member, and has nobody to take one from: who is a member is in the config in force.
- **"Denied" and "no such network".** From a member they mean nothing.
- **It only goes forward.** A lower revision changes nothing, wherever it comes from. A node that was turned away saves the head that it had, so a restart does not make it
  take an older one.
- **The controller goes first.** A member fetches from it for as long as it answers, and from another member only when it has been silent for 3 seconds, or has not brought
  within 2 seconds what that member offers.

After a handover, a member does take the first head of the new controller from another member. What it has in force is from the old controller, so it is older than anything that the new
one says.

### Who says what, and when

1. **Once, when something is new.** Whoever puts a newer revision in force tells members that it has a session with, at a random moment within the next second, and at most 16 of
   them. First come those that have asked, then others at random. It leaves out who has shown meanwhile that they have it.
2. **When the controller does not answer.** After 3 seconds a member asks up to 8 others that it has a session with. It asks another one whenever a session with it begins,
   which is every two minutes for a pair that talks. Whoever is asked remembers it, and tells that one first.
3. **When a stranger knocks** and the controller does not answer, it asks 4 members, at most every 10 seconds. The stranger may have been let in.
4. **When it talks to somebody and has asked nobody for 5 minutes,** it opens a session with 2 members at random. Otherwise one that talks only to a machine that was revoked would never
   hear of it.

Nothing of this happens while the controller answers and nothing changes. A machine that talks to nobody has no session with a member, so also without a controller it sends
what it always did.

**Handovers** go the same way. NET_NEWS and NET_ASK say how many handovers their sender knows of. Whoever knows of more sends them.

### Picking between several that offer something

A head proves what is right, and not that the sender has the pieces. So a member can offer a true head, and then send rubbish or nothing. A node cannot see that in
a single piece, only once it has all of them. So it takes all pieces from one member at a time:

- It keeps the newest offer of each member, at most 32, and takes the one with the highest revision. Among equal ones, that whose sender has failed the least.
- A member **fails** if it sends nothing for 4 seconds, if it needs more than 10 seconds and a tenth of a second for each piece of 1024 bytes, or if what it sent is not what the head stands
  for. What came from it goes, and the next offer is taken at once, also one with a lower revision if it is newer than what is in force.
- Whoever has failed rests for 10 seconds, then 20, and so on up to 5 minutes. It starts anew when it delivers something. So a member with a bad line gets another chance soon.
- When the controller answers, it takes over from any member.

Two true heads with one revision are reported, wherever they come from. The one in force stays.

### What a member can make another one do

| by | at most |
|---|---|
| sending heads | 32 signatures checked at once, then one a second. That is the allowance of that member alone, the same as for its handovers, so it does not use up the one for the controller |
| offering a true head and sending rubbish | one fetch, or two if it was asked for what is new only, then the rest above. What it may send has a limit from the number of members: 70 KB in a network of 5, 1.1 MB in one of 1024 |
| offering a true head and sending nothing | 4 seconds in which nobody else is asked |
| sending it as slowly as it may | 17 seconds in a network of 5, and two minutes in one of 1024 |
| asking for pieces | 300 at once, then 30 a second, and all members together 600 and then 100 a second. It is what they have anyway |
| asking for news, or saying it has something newer | an answer of 208 bytes, out of the same allowance |

It cannot make anybody believe a revision that there is not, or go back to an older one.

**The price.** A member that cannot reach the controller may hear of revision 11, which lets somebody in, and not yet of 12, which puts them out again. Until 12 arrives it
talks to them. Before, it would not have heard of 11 either. We take that: the same way brings it 12, and without it nobody could be let in while the controller is out of reach.

A member learns from another one no more than before: all of them have the whole list. It does learn that the other one cannot reach the controller.

### Should a member stop when it hears from nobody?

**No, unless the network wants it.** A machine that is cut off from the controller and from all members with news goes on with the list that it has, for as long as that takes. Usually that is right: a network has to work while
its controller is off. But whoever has just revoked a stolen laptop may want to be sure that every other machine stops talking to it some time.

The controller can at least say which machines those are, since a member says with every question which revision it has. `vein net revoke` names the ones that are not there, and `vein net members` and the page do so
until all have said that they know. That is all that the controller can tell: one that cannot reach it may have heard of it from another member.

So a network can have a **limit**, in hours: `vein net limit NETWORK 7d`, or on its page. Then the controller signs the head of the present revision anew ten times in each limit, with nothing new in it but the date. That says: *revision N was
still the newest at this time*. Members pass it on. One whose last date is older than the limit takes the network down, and looks for news. It comes back as soon as it hears a later date.

- **Why a signature.** That somebody heard from another member proves nothing: that one may be cut off as well. And `issued_at` alone does not help, since nothing is signed while nothing changes.
- **The date needs both signatures** of the head, like everything else. So a member that hears of a later one fetches the lasting signature, and nothing else with it.
- **The limit itself has to be known** (charter field 0x800C). A Vein that skips it would go on where people think that it stops. So one that does not know it loses the network when the limit is set, and the operator hears that before, with the names.
- **The price.** While the controller is off for longer than the limit, the whole network is down, but for the controller itself. Pick days and not hours. The clocks of the members have to be right: one that is ahead by more than the
  limit stops. One that is behind counts from when it heard the last date, and so does everybody when the clock of the controller was ahead. So a wrong clock can make the limit somewhat longer, and never switches it off. The network says so where it is off.
- **What it costs in traffic:** the date comes with the answer that members get every minute anyway, and the signature is 17 KB for each member, ten times in each limit. With seven days that is 25 KB a day. A member that is cut off looks for others in the second half of its time, two every five minutes.

### What a change costs

One change, such as a new name for the network, when all members talk to each other. Each message has 208 bytes of UDP payload. The numbers for 5 and 100 members were
measured in the simulator, those for 1024 follow from the limit of 16. They are from before the lasting signature: that is 17 packets more for each member, from the controller or from
whichever member it fetches from.

| members | the controller sends, for each member | a member tells others, at most | all of them together |
|---|---|---|---|
| 5 | 3 packets, as before | 4 packets, 832 bytes | 11 packets, 2.3 KB |
| 100 | 3 packets, as before | 16 packets, 3.3 KB | 1600 packets, 333 KB |
| 1024 | 3 packets, as before | 16 packets, 3.3 KB | 16,384 packets, 3.4 MB, within a second |

A member hears about as many as it tells. Most talk to a few others only, and then it is that few. To compare: the traffic of the change itself, with the polls and paths of those three
seconds, was 13 KB with 5 members and 909 KB with 100. When the controller is out of reach, a question has 64 bytes, and the pieces come from one other member instead of from the controller:
one packet of 272 bytes for one certificate, and about 210 KB for everything, without that signature, in a network of 1024.

## Replace a controller

There are two ways to replace a controller, for two different accidents:

| | a backup | a [handover](#another-controller-for-a-network) |
|---|---|---|
| for | a controller that broke, or a machine that is to be replaced | a key that was stolen, or a controller without a backup |
| the new one has | the same key, so it *is* the old one | a key of its own |
| it needs | an encrypted backup, and the secret key for it | to be on the network already, and the handover key |
| what comes along | everything: all networks, notes, whom you expected and denied, the log | what members know: settings, members, their names and addresses |
| members | do nothing, and notice nothing | follow by themselves |
| the old key | still counts, so this helps nothing against a thief | counts no more |

### A backup

It is a **tar archive in an [age](https://age-encryption.org/v1) file**, version 1 with an X25519 key. Both formats are common, so other programs open it: `age -d -i backup.key FILE | tar -xf -`.
We invented nothing here, and `std.crypto` has all that it takes: X25519, HKDF and HMAC with SHA-256, and ChaCha20-Poly1305. The code is in `node/networks/age.blood` and `node/networks/backups.blood`.

**The key.** `vein backup init` makes it on another machine and writes `backup.key`. The controller gets the public half only. So it can make backups on a schedule while nobody is there, and yet neither
the controller nor whoever breaks into it can read an old backup. A password would have to lie on the controller for that.

**What is in it:** the identity, the networks that it controls or handed over, those that it is on, hearts and arteries, the log of changes, blocked addresses and the names of machines to wake. Not in it are
`vein.conf`, which describes the machine and not the controller, tokens, and what belongs to the router of the old machine.

**Whoever has a backup and not the key** sees the address of the controller in the name of the file, when it was made and how long it is, which says roughly how many members there are. Nothing else. They cannot
change it without it being noticed. They could make a new one from things of their own, since the key is public. So a backup proves nothing about who made it: restore only backups from a place that
you trust. **Whoever has both** is the controller.

### Two controllers with one key

After a backup was restored, somebody may switch the old one on again. Members take whatever has the higher revision, so each of the two could undo what the other one did, and nobody would know. Therefore:

- A member says with each question which revision it has. If that is higher than the controller's own, the controller asks for proof with NET_ASK, and gets the head. Only its own key can have signed that.
- Then it **stops**: it changes nothing, not even for strangers in an open network, and answers members nothing about the network. That matters, since "you are not on it" would take somebody down whom only the other one
  let in. Members go on with what they have.
- It fetches from that member what the other one signed, and shows its operator what is different.
- The operator says how to go on: **with what the other one signed**, which keeps every change, or **with what this one has**. Either way the next revision is above that of the other one. Notes and expected machines
  that only this one knows stay. **Pre-approved invites end** either way: one that is good once may have let somebody in at the other one already.

If the old one changes something before any member has asked it, its revision is the higher one for a moment. Then the new one stops and says so. So a change can lose, but not without a word.

**A controller from an old copy that hears of nobody** cannot know what is missing. Its status and its page say from when the copy is, until the first member has said that it knows nothing newer.

A member that claims a higher revision and does not show the head is asked five times in each session. After that the controller answers it as it always did.

## Networks that hide their members

A network can **hide** its members from each other. Then each gets the certificates of those that the rules let it talk to, and of nobody else: its **part** of the list. All other networks are as they were, byte for byte.
[The decision](adr/0007-each-member-gets-its-part-of-the-list.md) says why, and what else we thought of. [SPEC.md](SPEC.md#hidden-members) has the format. A new network that is closed hides its members from the start, and
`vein net hide` turns it on or off for any other.

**Who sees whom** follows from the rules. Two members see each other if a rule lets one of them send the other something, whatever that is, and in either direction. A rule that names a range counts for whoever
has an address in it, is the `via` of a route into it, or bridges. A rule that names nobody, such as `accept icmp`, counts for everybody, and so everybody sees everybody. That is easy to overlook, so the
page and `vein net sees` say whom a machine sees, and by which rule.

**There is one signature, as before.** `members_hash` in the head is the root of a tree of hashes with a leaf for each member, and the leaf stands for the list of certificates that this member gets.
With its part a member gets the hashes that lead from its leaf to the root: 32 bytes for each doubling of the network, so 448 bytes with 10,000 members. Random bytes in each leaf keep others from trying out who
is in it.

**A member whose part is the same goes on with it.** Every change makes another root, and the hashes that a member got lead to the root before. So it keeps its part together with the head that it came under, and that
stays good until the controller says otherwise. Asked for news, the controller answers that nothing is new for it.

**Who says which member has an IP address while the controller is off?** The member itself, as on any network. An address from the range of the network that is on nobody it sees is refused, since it may belong to
somebody who is hidden.

**How does a member learn that somebody was revoked?** The controller tells those who saw that one. Other members tell it as well: each certificate has a random number, and the numbers of those that count no
more are on a short list in the charter, which everybody may have and passes on. A number says nothing to whoever never saw that certificate. Those who did not see it get that list
as well, once an hour and each at a moment of its own, if somebody sees them who may still need it.

**A member gives nobody a certificate.** It passes on the charter with its signature, and nothing else. So no change to the program of one member can tell it who else is there. A member that hears of a later charter keeps
it beside its own part, and works with what is left of that: under the new rules and settings, without those whose number is on the list. Both are saved, so a restart brings nobody back.

**One that is cut off asks the others,** and they may not know anything new either, since the controller does not tell them what does not concern them. So they ask it on behalf of the one that cannot, and go on
with that once a minute for a while. That way a server that cannot reach the controller hears within a minute or so that a laptop was stolen, from another laptop that never knew of that one.

**What a list of numbers cannot say.** It cannot grow for ever, and there are moments when the controller does not know which certificates are out there: when the network has just begun to hide its members, or when
the controller was restored from an old backup. For these the charter names the first revision whose parts still count. A member with an older part that hears of this from another one works with nobody until it has reached the
controller. The same goes for one that finds the number of its own certificate on the list, which may have been out for a while, and after a [handover](#another-controller-for-a-network) for all that have heard what the
new controller says and have not reached it.

**A machine that was removed** and comes back with its old disk is the reason for one more thing. Its part may name others who are out by now, and it has missed that. So the controller keeps the number of its last certificate, and puts it on the
list again when it lets the machine in. Until the machine has a new part it then works with nobody.

**Do nodes have to answer the handshakes of strangers?** No. Whoever is not on the list of a member gets no answer from it. So nobody learns where a machine is on the internet that is hidden from them.

**What a change costs** then depends on how many see the member that changed. This is worked out with the real hashes and signatures, and not measured in a network, for 10,000 members of which 100 are servers. The others
may talk to servers only:

| | one list for everybody | a part for each |
|---|---|---|
| what a laptop fetches at first | 1757 KB | 35 KB |
| who has to hear when a laptop changes | 10,000 | 101 |
| what the controller sends for that | 175 MB | 1.8 MB |
| what it sends when a server changes | 175 MB | 179 MB |
| what it sends to the others within the next hour, if a laptop was revoked | nothing more | nothing, if all servers have heard of it. If one is away, 171 MB for one signed head each, however much changes in that hour, and 0.16 MB for each number on the list |

So such a network can have more than 1024 members: 16,384, as long as each of them sees 1024 others on average. [SPEED.md](SPEED.md#thousands-of-members) has what 10,000 cost with the real program.

**What gets worse:**

- While the controller is out of reach, members can pass on the settings, the rules and who was revoked. A new member, or one with new rights, has to wait until the controller can be reached.
- Whoever takes over with a [handover](#another-controller-for-a-network) makes the network out of what it has, so that has to be a member with the whole list. To have it is a right which the operator gives, and which the
  page shows. It is there for a takeover and for nothing else: such a member talks to those that the rules allow, and answers no handshake of anybody else on its list. If there is neither such a member nor a
  [backup](#replace-a-controller), nobody can take over. The page says so, and also when that member has not said yet that it has the list.
- What the one that takes over missed it can only guess at. Whoever's certificate counts no more by the last charter that it knows was revoked or has got other rights. Those are on its list and not in, and the operator lets
  them in again.
- Everybody can still read the rules and the names of the groups.
- New rules and routes can show others to a member although nobody has changed. Then everybody gets all of its part again, and not only what is new in it. After the controller has started again the next change does the same, since it
  does not remember any more what was in the parts before.

**When a network begins to hide its members,** each one has to hear from the controller once. Until then it goes on with the list that it has.

**What could come later:** a member could show another one its own certificate, with the hashes that lead from its leaf to the root. That proves that it belongs under the newest head, says nothing about anybody else, and
needs nothing new in the format. Then new members could meet the others while the controller is off, too.

## What this does not change

- Whoever runs the controller decides who is in. Whoever steals its key can do the same, until the network is handed over.
- Every member sees the names, keys and addresses of all others that it may talk to, and of everybody unless the network [hides its members](#networks-that-hide-their-members).
- A heart learns none of this. It does not see heads, charters or certificates.
