# Vein

Vein joins machines on different networks into one virtual Ethernet switch. These are its words, for the docs, the code, the page and the apps. One word means one
thing here, and one thing has one word. A term in bold inside a definition has an entry of its own.

## Machines

**Node**:
A machine with Vein.
_Avoid_: device, host

**Address**:
The name of a **node**: 16 letters and digits that follow from its keys. The other kind is always an *IP address*.
_Avoid_: node ID

**Card**:
The public keys of a **node**, signed by itself. The hardware that leads to a network is always a *network card*.

**Peer**:
Another **node** that this one has to do with: a **heart**, a **controller**, a **member** or a **stranger**.

**Stranger**:
A **node** that nobody here has **approved**. **Hearts** serve strangers, and an **open** network lets them in until its **operator** decides.

**Lasting key**:
A key that a quantum computer is not known to break. It stands beside one of today's kind, and then both have to hold.
_Avoid_: post-quantum key

## Hearts

**Heart**:
A **node** that others can reach from the internet, which introduces them to each other and passes on what it cannot read.
_Avoid_: relay, root server

**Vessel**:
A signed list of **hearts**: an **artery** or an **aorta**. This is a word for the protocol and the code. In what people read it is a *list of hearts*.

**Artery**:
A signed list of **hearts** that somebody makes, and that is added to a **node**.
_Avoid_: moon

**Aorta**:
The one signed list of **hearts** that a **node** starts with, whoever has signed it.
_Avoid_: planet, default list

**Common aorta**:
The **aorta** that comes with Vein.

**Common heart**:
A **heart** on the **common aorta**. It is a convenience, and nothing in Vein works only with it.
_Avoid_: public heart, default heart, official heart

**Graft**, **sever**:
To add an **artery** to a **node**, and to take it away again. These are the commands, and the **console** says *Add artery* and *Remove artery*.
_Avoid_: orbit, deorbit

## Networks

**Network**:
One virtual Ethernet switch, with all of its **members**. What lies underneath is the *internet* or a *LAN*.

**Member**:
A **node** that is on a **network**, because the **head** that counts vouches for a **certificate** of it.

**Guest**:
A **member** whose access has an expiry date. A program or an account with fewer rights is never called a guest.

**Bridge**:
A **member** that may speak for machines behind it, and so brings a whole LAN onto the **network**.

**Gateway**:
A **member** that a route leads through, to a whole LAN or to the internet.
_Avoid_: exit node, subnet router

**Group**:
**Members** that a rule names together. The other kind is always a *multicast group*.
_Avoid_: tag, role

**Open**, **private**:
Who gets into a **network**: everybody who asks, or only whom its **operator** **approves**. What people read says *approval required* for a private one.
_Avoid_: public, closed

**Pending**:
A machine that has asked to join a **private** network, and has been neither **approved** nor **denied** yet.
_Avoid_: waiting, unauthorized

**Approve**, **deny**:
To let a machine onto a **network**, and to turn one down that has asked. The API and the code call one that is approved `authorized`.
_Avoid_: allow, let in, ignore

**Revoke**, **restore**:
To take away the access of a **member**, whose name and IP address are kept, and to give it back. **Pre-approved invites** are revoked too.
_Avoid_: put out, ban

**Remove**:
To take a machine off a **network**, with all that the **controller** knows of it.
_Avoid_: forget

**Closed**:
What passes in a **network**: only what a rule allows. It says nothing about who gets in, so a **network** can be **open** and closed.

**Hide**, **see**:
A **network** can hide its **members** from each other. Then two of them see each other only if the rules let one of them send the other something. Of a **member** that it does not see, a **node** learns nothing,
not even that it is there.
_Avoid_: private, isolated, know of

**Invite**:
One line that a machine joins a **network** with. It says which **artery** to add, or which **aorta** the machine has to have already. Without a **ticket** it is no
secret and no permission.

**Pre-approved invite**:
An **invite** with a **ticket**. Whoever has it gets in, so it is a secret, and goes only to whom it is for. It starts with `vein1-secret/`.
_Avoid_: secret invite

**Ticket**:
What lets a machine into a **network** without approval, once or for a time.
_Avoid_: token, code

**Offline limit**:
How long the **members** of a **network** go on without news from its **controller**, where the **operator** has set that. After that the network is off on them until they hear something.
_Avoid_: out of touch

## Who decides

**Controller**:
The one **node** that signs the settings, the rules and the **members** of a **network**.
_Avoid_: server, coordinator

**Charter**:
What the **controller** says about a whole **network**: its settings, rules, routes and name servers.

**Certificate**:
What the **controller** says about one **member**: its keys, its IP address and its rights. It counts only under a **head**.

**Head**:
What the **controller** signs each time that something changes: which **charter** and which **certificates** count from now on.

**Config**:
A **head**, with the **charter** and all the **certificates** that it stands for.
_Avoid_: member list, for all of it

**Part**, **whole list**:
What a **member** gets of the **certificates** on a **network** that **hides** its **members**: its own and those of the **members** that it sees. The **controller** has the whole list, and so has a **member** that the
**operator** lets take over one day.
_Avoid_: view, slice

**Handover**:
A signed statement that a **network** has another **controller** from now on, with a key of its own. It helps when a key was stolen, and also when it was lost.
_Avoid_: migration

**Handover key**:
The key that signs the next **handover** of a **network**. It is made beforehand, and kept away from the **controller**.
_Avoid_: recovery key

**Backup**:
All that a **controller** has, with its key, encrypted. Whoever restores it is that **controller**, so it helps when one broke, and not when its key was stolen.
_Avoid_: copy, spare

## People

**Operator**:
Who runs a **network**, and decides what its **controller** signs.
_Avoid_: owner

**Administrator**:
Who has full rights on a machine, such as root.
_Avoid_: owner

**Admin**:
An account of the **console** that may change everything there: all **networks**, and the accounts of others.
_Avoid_: administrator, for an account

**Network admin**:
An account of the **console** that may change single **networks**, and sees no others. The API and the file with the accounts call that role `networks`.
_Avoid_: admin of single networks

**Viewer**:
An account of the **console** that may only look.

**Owner**:
Who answers for the machine of a **member**, as the **operator** has noted it. It gives no rights.

**Console**:
The web page to manage **networks**, with its logins. It runs in a container of one's own, beside a **node**, and no **network** needs it to go on.
_Avoid_: dashboard, panel

## Connections

**Session**:
The encrypted connection between two **nodes**, with keys that are new every two minutes.
_Avoid_: tunnel

**Bare**, **sealed**:
A **session** without a second key exchange behind it, and one with it. Only a sealed one is safe from a quantum computer, so frames wait for that.

**Path**:
The way that packets take to a **peer**: *direct*, or *relayed* through a **heart**.

**Second path**:
Another **path** to the same **peer**, kept ready for the moment when the one in use dies.
_Avoid_: spare, backup path

**Lane**:
A way out of this machine over one certain network card.
