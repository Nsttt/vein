# What Vein protects against

Who might want to do harm, what they can do, what they cannot, and which test shows it. "No test" says that there is none. All tests are
by the authors of the program: they show that we thought of something, and not that we thought of everything. What somebody *can* do is
no promise. It has a test only where one is named, mostly for the limit that it has.

[SPEC.md](SPEC.md) has the protocol, [Hearts and arteries](https://vein.nstlopez.com/docs/hearts/) hearts, and [The container and its page](https://vein.nstlopez.com/docs/network/console/) the page and its container.

## A stranger on the internet

Knows the address of a heart, a controller or a member, and no key.

| cannot | shown by |
|---|---|
| Read or change traffic, or learn who is in a network from it | `lab/cases/secrecy.sh`, `core/session/session_tests.blood`: "a packet with any bit changed is refused and leaves no mark" |
| Join a network that takes approval, or send its members a frame | `core/network/controller_tests.blood`: "a closed network admits nobody by itself", `core/engine_tests.blood`: "frames are taken from members only, even from the heart and the controller" |
| Stop a node with a packet they make up | `core/sim/sim_tests.blood`: "random and mutated datagrams never crash a node", `core/sim/attack_tests.blood`: "nothing a member, a heart or a stranger can say in a session stops a node", and [the others below](#everything-that-reads-bytes-from-others) |
| Do anything with packets that were recorded earlier | `core/sim/attack_tests.blood`: "everything ever sent, played back from elsewhere, changes nothing" |
| From one address, push the clients of a heart out of it, or keep others out of a network by asking first | `core/sim/attack_tests.blood`: "a crowd of strangers does not push out a heart's clients", "strangers cannot keep everyone else out of a network by asking first" |
| Make a controller write to its disk without end by changing what they say about themselves, or fill its memory with it | `core/sim/attack_tests.blood`: "a stranger that changes its name with each request causes no writes and gets no more room", `lab/cases/cli.sh` |
| Have a controller write, send or keep more by reporting something, or report in the name of another member | `core/network/reports_tests.blood` |
| Fill the memory of a controller with what it says it knows, or lose anybody else a network with that | `core/network/known_tests.blood` |
| Upset the terminal or the page with a name that has control characters, or marks that turn text around | `node/text_tests.blood`, `node/command_tests.blood`, `web/console/test/page_test.mjs` |
| Guess a pre-approved invite, or use one twice, also with two machines at the same moment | `core/network/tickets_tests.blood`, `lab/cases/tickets.sh` |
| Use up a heart from one address, whatever the number of keys, or keep others from their key exchanges by filling it with long packets | `core/hearts/tolls_tests.blood`, `core/sim/sim_tests.blood`, `lab/cases/tolls.sh` |
| Go on once an administrator of the heart has blocked their address | `core/hearts/blocked_tests.blood`, `lab/cases/tolls.sh`, `lab/cases/tcp.sh` |
| Fill an open network from one address, whatever the number of keys, or keep its members busy with that | `core/network/joins_tests.blood`, `lab/cases/crowd.sh` |
| Keep a controller busy by asking about a network again and again: one that is no member is heard 20 times at once and then twice a second | `core/network/joins_tests.blood`: "a stranger who asks all the time is heard now and then, and a member as often as it likes" |
| Keep the operator of an open network from a change by coming in all the time, above all from revoking somebody | `core/network/hiding_tests.blood`: "strangers who come to a crowded network keep the operator from nothing" |
| Fill an open network from many addresses within a day, where its operator has it [turn on approval in a rush](SPEC.md#strangers-in-an-open-network) | `core/network/rush_tests.blood`, `lab/cases/crowd.sh` |
| Have a node flood somebody else | `core/sim/attack_tests.blood`: "a list of endpoints does not turn a member into a flood", "asking for a config from a false address does not flood that address" |
| Keep a heart or a controller busy with key exchanges: each session has to be opened first, and gets four answers at once and then one a second | `core/session/exchange_tests.blood`: "a stranger at a heart gets four answers at once and then one a second, and none to a bad key" |

They **can**:

- see that a machine runs Vein: it answers a handshake if it is a heart or a controller, and packets have the shape of WireGuard's. A member answers no
  stranger: `core/engine_tests.blood`, "a member ignores handshakes from strangers, and a heart answers them";
- fill the line of a machine with traffic, as anywhere on the internet;
- with many addresses, use up what a heart passes on for strangers, or take all its places, 4096 or what `maxClients` says, so that others have to go. Members of the
  heart's own networks are not touched by that (`core/hearts/tolls_tests.blood`). `vein status` on the heart shows both, and `vein block` turns single addresses and ranges away;
- ask to join a network whose ID they know. In an open network they are members at once. One IPv4 address or IPv6
  /56 gets a quarter of the places, so with five of them they can fill it. The
  places are free again when they have been silent for as long as the operator says. The page and `vein net members` say how many were
  turned away and that a share is full. The operator can have the network turn on approval when strangers take half of the
  free places within a day. That is off unless they turn it on: `vein net rush`. `core/network/joins_tests.blood`, `core/network/rush_tests.blood` and
  `node/api/api_tests.blood` test all of this;
- where that is on, set it off with enough addresses. Then all new machines wait until the operator has looked, also honest ones. Members and
  those who are expected do not notice. Whoever takes a little less than half of the free places each day does not set it off, and the
  last eight places may go without it: `core/network/rush_tests.blood`;
- say that their machine is called anything, such as the name of yours. The page and `vein net members` show that as what the machine
  says, beside the address, which nobody can make up. Compare that one before you click *Approve*;
- come in with a **pre-approved invite** that they got hold of, in a chat or in the history of a shell. It is good once or for a short time, the log says that somebody came with it, and *Revoke* ends it;
- learn whether two machines are at the same place, if both write to them through one heart. The heart gives them a number for the
  place of each, the same number for the same place, and nothing else (`core/network/joins_tests.blood`). Over a direct path they would see the address itself.

## Somebody who records traffic

| cannot | shown by |
|---|---|
| Read it, or find names or addresses of members in it | `lab/cases/secrecy.sh` |
| Read frames in it on the day that a quantum computer breaks X25519, since each session also has a key of the [second key exchange](SPEC.md#the-second-key-exchange), ML-KEM-768. The same holds for what is said about networks, for lists of hearts, and for who asks a heart for whom | `lab/cases/quantum.sh`, where X25519 hides nothing any more, `core/session/exchange_tests.blood` |
| Read old traffic with a key stolen later. Keys change every two minutes and old ones are wiped, also those of the second exchange. One that only control messages used, as with a heart, is kept for up to an hour | `core/session/noise_tests.blood` and `core/session/session_tests.blood` for the change of keys, and that a session that is over holds none. No test searches the memory of a running node for them |

They **can** see which machines on the internet talk to each other, when, and how much. And **they can keep all of it until there is a
quantum computer that breaks X25519.** Then they learn, also with the second exchange:

- which nodes talked to each other: the keys in a handshake are hidden by X25519 alone;
- what opens a path: the addresses that a machine has on the internet and on its LAN, and which hearts it uses.

## Somebody with a quantum computer

They can compute the X25519 and Ed25519 keys of everybody whose public keys they have seen. Each machine, controller, list of hearts and handover key has a second key beside those, ML-KEM-768 or
SLH-DSA, which such a computer is not known to break.

| cannot | shown by |
|---|---|
| Pose as a member, a controller or a heart, to get a frame or to give one | `core/session/exchange_tests.blood`: "somebody with the X25519 and Ed25519 keys of a member gets no frame and gives none, and the real one is not kept out later", the same for a heart and for a thief with a card of their own, `lab/cases/quantum.sh` |
| Change a network: its settings, its members, or how long it holds | `core/network/netconf_tests.blood`: "a config needs both signatures of the head, each by the keys of the controller", `core/network/limit_tests.blood` |
| Take a network over, or change a list of hearts | `core/network/handover_tests.blood`, `core/hearts/vessel_tests.blood`: no changed byte of either signature counts |
| Pass off another release as ours, once `docs/release-signers` has a [quantum-safe key](RELEASING.md#before-the-first-one) | `node/system/newer_tests.blood`, `tools/release_test.sh` |

They **can** keep a machine from talking, for as long as they do it: with its X25519 key they open sessions that lead nowhere, and those end the ones that are there. They **can** forge a head that makes
members fetch, or a controller look whether somebody else has its key, and both then find that the other signature is false (`core/network/spare_tests.blood`).

**What is not protected against them:** [encrypted backups](CERTIFICATES.md#replace-a-controller) of a controller, whose format has only X25519: whoever gets one can open it on that day, and has the controller. The
connection of a browser to the console, which is TLS as the browser has it. The apt repository, whose signatures are OpenPGP with Ed25519. The scripts that
install Vein, `install.sh` and `install.ps1`, which check a release with `ssh-keygen` and so by its Ed25519 signature alone. And an address has 80 bits, which was chosen against the computers of
today: finding another set of keys with the same one takes about 2^80 tries, and a quantum computer needs fewer, though nobody knows how to build one that could do that many one after the other.

**Our ML-KEM and our SLH-DSA are our own code, and nobody outside has reviewed them.** The ML-KEM passes the test vectors of NIST, and both agree with OpenSSL. If one has a hole, X25519 and
Ed25519 protect as they do elsewhere: an attacker has to break both kinds.

## A member of your network

| cannot | shown by |
|---|---|
| Pose as another member, with its MAC, IPv4 or IPv6 address | `lab/cases/hostile.sh`, `core/switch/l2_tests.blood`, `core/switch/l2_guard_tests.blood` |
| Get around the rules: they are checked where a packet arrives, too | `lab/cases/rules.sh`, `lab/cases/hostile.sh` |
| Open a connection in a network that closes by saying that it is an answer, or change the ports of a packet with a later piece of it | `core/switch/answers_tests.blood`, `lab/cases/rules.sh` |
| Fill the memory for answers so that others lose their connections | `core/switch/answers_tests.blood`: "whoever fills the memory pushes out only their own" |
| Get the rights of a group by taking an address of somebody who is in it, also through a bridge | `core/switch/rules_groups_tests.blood`, `lab/cases/rules.sh` |
| Become the IPv6 router of the others | `lab/cases/hostile.sh` |
| Answer when another machine looks up a member by name, see that it does, or take over a name | `core/switch/names_tests.blood`, `lab/cases/names.sh`, `node/api/api_tests.blood`: "members of a new network have names in DNS, and no two the same one" |
| Lead a node's packets into its own tunnel, by naming an address in there as its own | `core/sim/sim_tests.blood`: "no tunnel runs through itself, whenever its range comes into use or goes out of it", `lab/cases/range.sh` |
| Give you a false list of hearts. They may hand you a newer aorta, and only the signature counts | `core/hearts/heart_tests.blood`: "members hand each other the aorta, only with the signature that has to be on it, and nothing about arteries" |
| Add or remove members | `core/engine_tests.blood`: "only the controller says who is in a network" |
| Make up a change of the network, bring back an older one, or have somebody turned away, by [passing it on](CERTIFICATES.md#members-pass-it-on) | `core/network/passing_tests.blood` |
| Keep a change from others that somebody else can deliver, by offering it and sending rubbish, nothing, or one piece at a time: that costs them 17 seconds in a network of 5, and two minutes in one of 1024 | `core/network/passing_tests.blood` |
| Have others fetch or check without end by offering changes, or have one give out pieces without end by asking for them | `core/network/passing_tests.blood` |
| Have your machine wake others on your LAN, unless you allow it for that network, and then only so often | `core/switch/wake_tests.blood`, `lab/cases/wake.sh` |
| Keep multicast from others, or have others get more of it: each speaks only for itself | `core/switch/groups_tests.blood` |
| Fill the memory of another node with halves of long frames, or hold up the long frames of others | `core/switch/parts_tests.blood` |
| Say how two others reach each other, make its controller hold more than one report with 64 names, or keep it busy with reports | `core/network/links_tests.blood` |
| Get frames once they are revoked | `lab/cases/revoke.sh`, `core/sim/attack_tests.blood` |
| Learn that a machine is there which they may not talk to, or its name, keys, IP addresses, or where it is, if the network [hides its members](CERTIFICATES.md#networks-that-hide-their-members): not from the controller, not from another member, and not from their own disk | `lab/cases/hidden.sh`, `core/network/news_tests.blood`: "a laptop knows the servers, and nothing at all of the other laptops", "a member gives nobody a certificate, also when it has the whole list, and the controller gets what there is" |
| There, leave somebody out of the list of another member, put somebody in, or pass off their own part as that of another one | `core/network/hidden_tests.blood`: "a part with somebody missing, added or changed does not fit, and nor does one with another proof", `core/network/news_tests.blood`: "a member that hands out its own part in place of the news is refused, and one that changes the news as well" |
| Stay after their expiry date, or change it: it is in what the controller signs. Whoever keeps them from the controller too gains an hour | `core/network/ends_tests.blood`, `lab/cases/ends.sh` |

They **can** say that they pass on what a route leads through them, and not do it, and say anything about how they reach others themselves. The page then shows what they say. They can also say that they have
another version of Vein than they do, and so hide that theirs is old. One of them alone cannot make the others look old: `node/networks/behind_tests.blood`.

They **can** see the name, keys and addresses of all other members, also the addresses that their machines have on the internet and on
their LANs, over IPv4 and IPv6 and over each network card ([How it works](https://vein.nstlopez.com/docs/inside/how-it-works/) has the list), and reach every port of theirs that neither a rule nor a firewall
closes. If the network hides its members, that is so only for those that a rule lets them talk to, or that may talk to them. There they can still read the rules, with the names of the groups and every IP address in
them, see when something changes and how many certificates have ended lately, and guess from their own IP address about how many members there are, since the controller gives out the lowest that is free. Several who work together see what each of them sees. A machine that the operator lets take over the network one day has the
whole list on its disk. They can also see which multicast groups each of the others listens to, which tells a little about its programs.
**A network without rules lets everything pass.** In one that closes, ARP and neighbour discovery still pass between all members, so two that work together can
send each other a little that way. And whoever is asked something can say what it wants to the port that asked, for as long as that goes on. A member that was given the right to bridge can speak for any
address that no member has, and for no other: `core/switch/l2_tests.blood`. Through a bridge every member can wake the machines behind it, unless a rule or the network stops broadcasts:
that is what a bridge is for. A member that is cut off from the controller hears from another member that somebody was revoked. One that is cut off from all of them as well
does not, until it reaches one again,
and then it does: `core/sim/liveness_tests.blood`, "a member that was away while the network changed catches up". The controller names those that have not said yet that they know (`core/network/revoked_tests.blood`), but a member can say that it knows and go on. Only an expiry date works without that, by the clock of each member. A network can have a [limit](CERTIFICATES.md#should-a-member-stop-when-it-hears-from-nobody) for that, after which such a machine stops: `core/network/limit_tests.blood`. That goes by the clock of the machine, so whoever can
set that back can put it off. When the controller signed with a clock that was ahead, the machine counts from when it heard that, also over a restart. A member can also keep to itself what it has heard, and it learns which others cannot reach the controller, since those ask it.

## Whoever runs a heart

| cannot | shown by |
|---|---|
| Read or change what it passes on, and so also which multicast groups its clients listen to | `lab/cases/secrecy.sh`, which also searches its memory, `core/switch/groups_tests.blood` |
| Read a pre-approved invite, while a machine shows it to the controller | `core/network/tickets_tests.blood` |
| Add anybody to a network | `core/network/netconf_tests.blood`: a config counts only with the signature of the controller |
| Cut a pair that has a direct path, or keep a node from its other hearts | `core/sim/attack_tests.blood`: "a heart cannot cut a path that does not run through it", "a heart cannot stop a node from using its other hearts" |
| Learn from the program's log or disk who its clients were. Nothing is written about those that it only serves as a heart | `lab/cases/quiet.sh`, `core/hearts/heart_tests.blood` |
| Learn which network a machine is on, what it is called, where it is in its LAN, or which other arteries it uses | `core/hearts/heart_tests.blood`: "a heart learns keys, addresses, whom somebody looks for and how much passes, and nothing else" |
| Get a packet from a machine that has `ownHeartsOnly` on, if the heart is only in the aorta | `lab/cases/own.sh`, `node/hearts/vessels_tests.blood`, `node/conf_tests.blood` |

They **can** see the address of every client, both the IPv4 and the IPv6 one if client and heart have both, and one for each network card that leads out (none but that of a VPN while one takes all traffic), which nodes talk to each other, when and how much, and write that down. They can drop or
delay what they pass on. To the controller of an open network they can say wrong places for their clients, so that one stranger gets more
than its share there. [What a heart learns](https://vein.nstlopez.com/docs/hearts/what-a-heart-learns/) has all that they learn, and what the program keeps of it.

## Whoever runs a controller

A controller decides who is a member, which addresses they have, and which rules and routes. So **it can let in a machine of its own**,
which then talks to you like any other. Join only networks whose controller you trust.

| cannot | shown by |
|---|---|
| Read what two members say to each other without being there | `lab/cases/secrecy.sh` for the packets. That it has no key for them follows from the handshake |
| Take your internet traffic, your public addresses or your name lookups, unless you allow it | `core/network/routes_tests.blood`, `node/net/lan_tests.blood`, `lab/cases/exit.sh` |
| Take your LAN, your router or your name server at all | the same. [SPEC.md](SPEC.md#what-a-controller-can-do-to-a-members-routing) has the list |
| Run commands on your machine through names, domains or addresses | `core/network/netconf_tests.blood`: "DNS settings are a plain domain and one to four servers", `node/text_tests.blood`, `node/system/system_mac_tests.blood`, `node/system/system_linux_tests.blood` |
| Keep a member busy with endless changes | `core/sim/attack_tests.blood`: "a controller that never stops changing its network does not keep a member busy", `core/network/heads_tests.blood` |
| Learn from a member whom it talks to, without all members seeing that the network asks for it, or against `"reportLinks": false` or `"reports": false` in its `vein.conf` | `core/network/links_tests.blood`, `node/conf_tests.blood`, `lab/cases/symmetric.sh` |
| Learn from that what two members do on another network of theirs | `core/network/links_tests.blood` |

A controller **can** learn whether the system of a member forwards packets, for IPv4 and IPv6: it only has to set a route through that
member. The member tells it without asking, unless `"reports": false` is in its `vein.conf` (`lab/cases/exit.sh`). A member that no route leads through says
nothing: `core/network/reports_tests.blood`.

A controller **can** ask its members whom they talk to, and how they reach them: that is off unless its operator turns it on. Then it learns every minute which
members have exchanged frames, but not what was in them, nor how much it was. Only a member that talks to more than 64 others shows which of them it has more traffic with. Whoever can sign in to its page sees that too. `vein networks` says on each member that the network asks, and
whether this machine answers. It does, unless `vein.conf` says no. A member that refuses can still be named by the ones it talks to.
`core/network/links_tests.blood` tests this.

Whoever **steals its key** can do all of that to every member. If the network has a [handover key](CERTIFICATES.md#another-controller-for-a-network), its
operator ends that by giving it another controller:

| whoever has the key of the old controller cannot | shown by |
|---|---|
| Change anything for a member that has followed, also with the highest revision there is, or after a restart | `core/network/handover_tests.blood`, `lab/cases/handover.sh` |
| Name a handover key of their own to members that know the operator's, or hand the network over themselves | `core/network/handover_tests.blood` |
| Stop a handover by making up others: a node checks a bounded number from each peer | `core/network/handover_tests.blood` |
| Stop the node that takes the network over, with what they signed before | `core/network/ends_tests.blood`: "an expiry date beyond all clocks does no harm to whoever takes the network over", `node/networks/handover_tests.blood`, `node/random_tests.blood`: "whatever a controller signs, a member shows it, takes the network over with it, and starts again" |

The new controller takes the members over from the last config, and that may be from the thief. An expiry date in it can be any number. One beyond all clocks used to
stop the new controller as soon as somebody looked at its members, and again after each start. Now it counts as the end of the year 2200. No member could do that
without the key of the controller.

They **can**, until a member has heard of the handover, tell it whatever they want. They can revoke everybody else, and then it does not answer the new
controller. Somebody has to leave the network there and join again with a new invite. A machine that joins with an old invite, or has never heard of the
handover key, believes the old controller too. So hand over soon after a theft, revoke the old controller if it was a member, and give out no old invites.

**Without a handover key the only way out is a new network.** No network has one by itself, and the page says so.

Whoever has the **token of the controller**, or is an admin of its console, can change every network, but only for as long as they have that:

| they cannot | shown by |
|---|---|
| Name a handover key, and with that take the network for good after somebody has thrown them out. Only an administrator of the machine names it, also on a network that has none | `node/networks/handover_tests.blood`: "only an administrator of the machine names a handover key…", `tools/console_test.mjs` |
| Make their machine the controller of a network, unless the owner of the handover key has signed that for this machine | `node/networks/handover_tests.blood`: "with the token of the controller nobody takes over more than the owner of the handover key has signed" |
| Get the key of the controller out | [Whoever gets a backup of a controller](#whoever-gets-a-backup-of-a-controller) |

A signed handover that was not used stays good for the machine that it names, until the network is handed over in another way. It is no secret, and whoever has it and a token of that machine can use it. So sign one only when
that machine is to take over.

Whoever steals **the handover key** can take the network, and nobody can take it back. The operator cannot name another one either. It is needed for minutes in years, so
keep it on no machine that is on. A member that sees two handovers with one number says so in `problems`.

## Whoever gets a backup of a controller

| cannot | shown by |
|---|---|
| Read any of it without the secret key, also not from the controller itself, which has the public one only | `node/networks/backups_tests.blood`, `lab/cases/spare.sh` |
| Change it without it being noticed | `node/networks/age_tests.blood`: "no changed, cut or longer backup opens, or stops a node" |
| Have a node write anywhere but into its own state, with an archive that they made | `node/networks/backups_tests.blood`: "somebody else's archive is not restored, whatever is in it" |
| Have backups made that they can read, with the token of the controller or as an admin of the console: only an administrator of the machine names the key | `node/networks/backups_tests.blood`: "only an administrator of the machine names the key for backups…", `tools/console_test.mjs` |
| Put a machine onto a network with a made-up backup and the token of the controller, or replace one that is on a network | `node/networks/backups_tests.blood`: "with the token of the controller a backup brings no network that the machine is on…" |
| Get one through the page as a network admin, or as somebody who may only look | `node/console/console_rights_tests.blood`, `node/console/console_desk_tests.blood` |

They **can** see the address of the controller in its name, when it was made, and how long it is. They can also make a new backup of another controller for the same key, since that is public, and hand it to you. Whoever restores it
then runs that one. So take backups only from a place that you trust.

**Whoever has the secret key as well** can be the controller, and nothing but a [handover](CERTIFICATES.md#another-controller-for-a-network) ends that. When a backup is restored over the page, that key goes through the browser and the console.

An admin, or a program with the token of the controller, can restore a backup on a node that controls no network and is on none. That node then has the identity, the hearts and the key for backups that are in it, and its own are kept beside it. One
that controls a network refuses. So whoever gets into the console of a **new** controller can make it one whose key they know, and every network that is made there later is theirs too. Set the password of the console before others can reach it,
and compare the address of the controller with the one that you know.

They **can** also ask for a backup at any time, and say how often one is made. Seven are kept, so they can push out the older ones within seconds. Take backups elsewhere, and keep some from before.

Two controllers with one key cannot undo each other's changes without a word: `core/network/spare_tests.blood`, `lab/cases/spare.sh`. A member can have a controller ask it for proof five times in each session, and stop it only with something that this
controller's key has signed.

## Whoever signs a list of hearts

They can put other hearts on the list, make your node a heart if you use their artery, and make single addresses hard to reach. They
cannot read traffic, no more than any heart can: `lab/cases/secrecy.sh`. Nobody else can change the list: `core/hearts/vessel_tests.blood`.
[SPEC.md](SPEC.md#vessels) says more.

Each version is signed with a key of its own, and names the next one. So whoever steals the key of a version that is out, in `artery.json`, can sign nothing that a node takes:
`core/hearts/versions_tests.blood`, `node/hearts/artery_file_tests.blood`. Whoever steals `artery-next.json` can sign the next version, and with that keeps the list for good. Then only a new artery helps.
[Hearts and arteries](https://vein.nstlopez.com/docs/hearts/#two-keys) says how to keep the two.

## Whoever gets the disk of your machine

The state directory can be read by the system and by administrators only (`node/state_tests.blood`, `node/system/guard_tests.blood`). In it are:

- the key of the machine, with which one can be that machine;
- the networks it is on, with the names, keys and addresses in the network of all members, or of those that it sees if the network hides them;
- **where it last reached other members directly:** `places.json` has the public or LAN IP address of up to 256 of them, and when that was. The machine needs this to find them when no heart
  answers. A member that is revoked goes from it within seconds, and so do all of a network that you leave;
- on a controller, its networks, with where each member was last heard from, and who changed what in them. Whoever can write there, or has a token, can write anything
  into that log. It helps people who trust each other, and it proves nothing;
- hashes of the pre-approved invites that are still good. Nobody gets in with those: `node/networks/tickets_tests.blood`, `lab/cases/tickets.sh`. The machine that joins with such an invite has it on its own disk until it is in;
- on a controller that makes backups, those too, encrypted. The key that opens them is not there;
- on a heart, [nothing about its clients](https://vein.nstlopez.com/docs/hearts/what-a-heart-learns/#what-it-keeps-and-for-how-long).

`node/hearts/remembered_tests.blood` and `lab/cases/alone.sh` test the third, and `lab/cases/quiet.sh` the last. Nothing is encrypted there, so encrypt the disk of a laptop.

## Whoever has your phone

The app for Android keeps the same things in a directory that no other app can read. It is in none of the backups of Android, and does not go to a new phone
with the rest, so each phone has a key of its own. Android encrypts it until the phone is unlocked for the first time after a start. Vein adds no encryption
and asks for no code.

So whoever finds a locked phone needs a hole in Android to get at the key. Whoever can unlock it **can** use your networks, until you put it out: see
[The app for Android](https://vein.nstlopez.com/docs/machine/android/#a-phone-that-is-lost). Another app on the phone **can** send to your networks as any program on a computer can. It cannot
make the phone join a network: a link or a shared text only fills in the invite, and somebody has to tap *Join*. No test covers this chapter.

The screens of the app are made with React Native, and while one is open its code runs in the same process as the node. So whoever could change one of its packages **could** read the keys.
The build takes each package only with the checksum that is noted in this repository.

## A program or a user on your machine

| cannot | shown by |
|---|---|
| Read the keys of the node or use its API without a token | `node/state_tests.blood`, `node/api/http_tests.blood`, `lab/cases/cli.sh`, on Windows `packaging/windows/test.ps1` |
| Get the token by taking the port of a node that is off | `node/api/proof_tests.blood`, `tools/user_test.mjs`, `tools/console_test.mjs` |
| Prepare the directory of the node before it is installed | `node/system/guard_tests.blood` |
| Do more than join, leave and set networks, add arteries, and wake machines that an administrator saved, when one allowed them to use the app | `node/api/api_tests.blood`: "a user joins, leaves and grafts, and does nothing else", `tools/user_test.mjs` |
| Wake another machine than those, or one of those through another member | `node/net/wake_tests.blood`: "a user wakes what an administrator has saved, that way and no other", `tools/user_test.mjs` |
| Harm others with what they write into the file that holds their token | `node/api/app_users_tests.blood`: "what a user writes into their own file harms nobody else" |

Whoever may use the app **can** join a network that changes where the traffic of the whole machine goes. An administrator can do
everything.

## A web page, or somebody on the way to the console

| cannot | shown by |
|---|---|
| Use the console or the API through your browser from another site | `node/console/console_gate_tests.blood`, `node/console/console_desk_tests.blood`, `tools/console_test.mjs` |
| Write somebody else's name into the log of changes: the console says who is signed in, and passes on no header of a browser | `node/console/console_desk_tests.blood`, `tools/console_test.mjs` |
| As a network admin, see or change another network, or come back after the expiry date | `node/console/console_rights_tests.blood`, `node/console/console_desk_tests.blood`, `tools/console_test.mjs` |
| Guess a password quickly, or lock you out by trying | `node/console/console_sessions_tests.blood` |
| Put a script into the page through the name of a machine | `web/console/test/page_test.mjs`: "a hostile name from another machine stays text" |

A network admin **can** do in their networks what any controller can, such as giving it the range of another network, or a route that members take. The limits are kept by the console: whoever has the token of the
node, or can run `vein` there, has all networks.

An admin **can** change every network. They cannot stay the controller after you have thrown them out:
`node/networks/backups_tests.blood`, `node/networks/handover_tests.blood`, `tools/console_test.mjs`. For that they would have to name the key for [backups](#whoever-gets-a-backup-of-a-controller) or the
[handover key](#whoever-runs-a-controller), and the console passes on neither.

Without HTTPS, whoever is on the way to the console can read your password. So it answers to its own machine only until you
change that: `node/console/console_conf_tests.blood`, "plain HTTP leaves this machine only when somebody says so". Its own HTTPS is young: on the open internet, put a web server in front.

## Two machines with one key

Whoever copies a disk or a container volume, or steals a key, makes two machines of one. The controller of a network says so in `problems` and on the page, usually within
half a minute. So does a member that both of them talk to. It names both places.

| nobody can | shown by |
|---|---|
| Have it said of a node whose key they have not: not a stranger, not a member, and not a heart that repeats packets or holds them back | `core/network/twice_tests.blood` |
| Have it said by restarting a machine, or by moving it | `core/network/twice_tests.blood`, `lab/cases/twins.sh` |
| Have a node throw away its key, or do anything else, by saying it | nothing in the program does |

- Whoever has a key can have it said of that key, also with one machine. It costs others one line in `problems`, where at most four are named, and a line in the log every ten minutes.
- **The places may be wrong or missing.** An address is where a packet came from, and whoever sits on the way can change that. For a machine that comes through a heart it is what the machine
  itself tells the members of its networks. A controller that is neither a heart nor on the network is told nothing, and says only that it comes through a heart.
- A heart that lets nothing through can keep it from being noticed. So can a thief who uses the key only while its owner is off.
- A heart does not look at this for strangers, so whoever runs one learns nothing new.

## What it leaves open in your router

A node has the router send it a port, and takes that back when it stops. Some routers keep such an opening forever, so it is still there
after a crash, or when a laptop was carried away. It then leads to whoever gets that address next. The node writes such openings down,
and removes them when it is back at that router: `lab/cases/map.sh`. Until then `vein status` names them (`node/router/openings_tests.blood`). If the machine never comes back, or
the router lets nobody remove them, only you can, in the settings of the router. `"portMapping": false` in `vein.conf` opens nothing.

## Somebody who changes what you download

They may sit between you and the release, or have taken over the repository. They have none of the two keys that sign releases.

| cannot | shown by |
|---|---|
| Give you another file, if you [check it](RELEASING.md#how-people-check-it) with a `release-signers` that you did not get from them | `tools/release_test.sh` |
| Give you another file through `install.sh` or `install.ps1` of our site, a list that is older than 90 days, or a release before the one that the site offers. Those know the keys, so this holds unless they have the site too. Whoever can push to the repository can get that, since [Cloudflare builds the site from it](RELEASING.md#the-site) | `packaging/get/test.sh`, `packaging/get/test.ps1` |
| Pass off an old release as a new one: the list of files has the version, and is signed as one piece | `tools/release_test.sh` |
| Have us sign a file that our own builds did not make | `tools/release_test.sh` |
| Make a node call an old version the newest, once it has seen a newer list, or take a list that we have not signed | `node/system/newer_tests.blood`, `tools/newer_test.mjs` |
| Get another package, or an older one after a newer one, onto a machine that uses the apt repository. An old repository is refused after 90 days | `packaging/linux/apt_test.sh` |
| Learn more from `vein newer` than that a machine asked, and its IP address | `tools/newer_test.mjs`: every header of the request |
| Get into the node through that question: the node asks nobody, and reads only a list of at most 16 KiB with a good signature | `node/system/newer_tests.blood` |

They **can** keep a new release from you, and show you the last one before it. The list says when it was signed, and we sign it again at least
every two months. So one that is older than three months means that something is wrong.

Whoever **steals a key** can sign anything, and everybody who has not heard of it believes them: [RELEASING.md](RELEASING.md#when-the-key-is-lost-or-stolen)
says what happens then.

## What nothing here protects against

- A hole in Blood, its standard library or its cryptography, none of which has been audited.
- Somebody who has the key of a machine. They are that machine. While both are on, the controller and other members notice it: see below. While the true one is off, nobody can. Give the machine a new key: remove `identity` from its state
  directory and restart it. Then *Replace the key* on the page, or `vein net replace`, puts the old key out and gives the new one its place, in one step
  (`core/network/replace_tests.blood`, `lab/cases/revoke.sh`). Do it on the controller of each network that it is on. If it is a heart, sign a new list without the old key.
- An image of the container from the registry that somebody tampered with: [nobody signs it](RELEASING.md#the-image-of-the-container).
- A build that somebody tampered with, unless you check the signature of the release, with a key that you did not get from the same place, or
  build it yourself. For Linux and Windows your build has the same bytes as ours if ours was honest: [RELEASING.md](RELEASING.md#building-a-release-again).
- Programs on a member that trust everybody who reaches them.

## Everything that reads bytes from others

A trap is how Blood stops a program that reads past the end of something or counts too far. One that others can cause turns a node off,
so nothing here may lead to one. The tests in the last column change good input a little, since pure noise is refused at the first byte. They
have the tag `random`. `tools/test.sh` runs each with the same eight seeds, and `tools/fuzz.sh` with new ones. With the eight, many of them also count
how much got past the first check, and fail when it is too little.

**Whoever adds something that reads bytes from others adds a row here, and a test with the tag `random`.**

| reads | from, and after which check | random and damaged input |
|---|---|---|
| datagrams, handshakes and cookies | anybody | `core/sim/sim_tests.blood`: "random and mutated datagrams never crash a node", `core/session/noise_tests.blood`: "arbitrary bytes are refused and never trap" |
| packets of a session | anybody who knows its number. What is in them is read only when the seal is right | `core/session/session_tests.blood`: "arbitrary bytes never open and never trap" |
| the messages inside, with the fields of a greeting, what a machine says about itself, what it knows, its reports, its groups, halves of long frames, requests to wake a machine, tickets, and what came of one | whoever has a session, so anybody at a heart or a controller | `core/sim/attack_tests.blood`: "nothing a member, a heart or a stranger can say in a session stops a node", `core/wire_tests.blood`: "good messages with a few bytes changed are refused or canonical" and one with random bytes, `core/sim/untrusted_tests.blood`: "the reader agrees with an offset model near every length limit", `core/network/known_tests.blood`: "no bytes make the reader of what somebody knows trap" |
| frames | members, and programs here | `core/switch/l2_tests.blood`: "random frames never trap" |
| frames in a network that closes, which remembers what may be answered | members, and programs here | `core/switch/answers_tests.blood`: "a network that closes stays whole through any frames, rules and members, one after the other", "no frame makes the memory trap", "the memory answers like a plain list, as long as there is room" |
| questions about names | programs here | `core/switch/names_tests.blood`: "no question makes a node trap or answer with more than the longest answer" |
| handovers of a network | anybody with a session, before any signature is checked. The tests sign with the right key and with wrong ones | `core/network/handover_tests.blood`: "whatever handovers come, a node follows only those that the key of the owner leads to", "no bent handover makes a node trap or follow" |
| questions and answers of members about the config of a network, in NET_ASK and NET_NEWS, and the pieces that they pass on | whoever has a session. What is in them counts only from a member, and a head only with the signature of the controller. The tests send heads that it signed and heads that it did not | `core/network/passing_tests.blood`: "random and damaged questions, news and pieces change nothing but what they may", and those for all messages above |
| the pieces of a config, with the groups of members in the charter, in certificates and in rules | the controller. A hash in a head that it signed has to fit them. The tests sign what they damaged | `core/network/heads_tests.blood`: "random and damaged pieces of a config are refused or mean exactly their bytes", `core/network/netconf_tests.blood`: "random pieces are refused or canonical". What a node then does with it: `node/random_tests.blood`: "whatever a controller signs, a member shows it, takes the network over with it, and starts again" |
| the part of a member in a network that hides them, with what proves that it is its part, and the charter that members pass on there | the controller, and whoever has a session. All of it has to lead to a hash in a head that the controller signed | `core/network/hidden_tests.blood`, `core/network/news_tests.blood`, and the random configs of `core/network/netconf_tests.blood`, of which some hide their members |
| lists of hearts | hearts and members, with the signature that the last one asks for. The tests sign what they damaged | `core/hearts/vessel_tests.blood`: "random and damaged vessels are refused or mean exactly their bytes", "random vessels come and go, and the tables stay whole" |
| messages in pieces | whoever has a session, so anybody at a heart or a controller | `core/session/long_tests.blood` |
| lasting signatures of configs, lists of hearts, handovers and releases | whoever may send those | `core/session/slhdsa_tests.blood`: "any bytes may come as a signature" |
| keys and ciphertexts of the second key exchange, in KEY, OFFER and ANSWER | whoever has a session, so anybody at a heart or a controller, also before the session has a key of that exchange | `core/session/mlkem_tests.blood`: "random and damaged keys and ciphertexts are refused or give a secret, and never trap", `core/session/exchange_tests.blood`: "whatever offers, answers and greetings come, nobody traps, and a pair still ends with one key" |
| connections of a heart | anybody | `node/net/tcp_tests.blood`: "split_frames finds the packets that a naive reader finds, wherever the bytes are cut". What is in the packets goes the way of datagrams. `lab/cases/tcp.sh` sends rubbish |
| answers of the router: PCP, NAT-PMP, SSDP, HTTP and XML | the LAN | `node/router/mapper_tests.blood`: "no answer of a router makes a reader trap, however it is bent", and a router that lies in `lab/cases/map.sh` |
| openings that a router tells of, before one is removed | the LAN | `node/random_tests.blood`: "whatever a router says of an opening, only what leads where ours did is taken for ours". `lab/cases/map.sh` has openings of others, a port that changed hands and another router with the same address |
| addresses of a name | whoever answers DNS. The system reads the packets, in a process of ours that only prints what it found | that text: `node/random_tests.blood`: "no text that people pass on makes its reader trap, and an invite means the same when it is written again" |
| the head of a request, to the API or the console | programs here, those you allow, and whoever reaches the console | `node/random_tests.blood`: "whatever a head says, nothing that looks at it traps, and nobody gets in without a token" |
| the path and the body of a request to the API, with rules, routes, names, groups, invites, handovers, backups and the list of the newest release | whoever has a token, or an account at the console | `node/random_tests.blood`: "no request makes a node trap, and whatever it took, it starts again with that", `core/switch/rules_tests.blood`: "any text parses or is refused, and never traps" |
| a backup of a controller, which is an age file | whoever hands you one | `node/networks/age_tests.blood`: "no changed, cut or longer backup opens, or stops a node" |
| the tar archive in it, and the files in that | whoever knows the public key that backups are for, since they can make one. The test seals what it damaged | `node/networks/backups_tests.blood`: "a tar archive holds what went in, and nothing that is bent gets out of one", `node/random_tests.blood`: "whatever is in a backup, a node refuses it or starts with it" |
| the rest of a request to the console | whoever reaches it: a login takes a body from anybody, everything else a session | `node/random_tests.blood`: "no request makes the console trap, and each user gets only as far as their role", and real connections in `tools/console_test.mjs` |
| TLS of the console | whoever reaches it, before anything else | `node/random_tests.blood`: "no bytes make the HTTPS of the console trap, before its handshake is over or after", "a certificate or a key that is damaged is refused or works, and never traps" |
| answers of a node, to the console and to `vein` | whatever has the port of a node that is off. It has to prove that it knows the token before it gets that | `node/random_tests.blood`: "no answer in the place of a node makes a program trap, and none proves what it does not know" |
| the file with the token of a user | that user, who can write anything into it | `node/random_tests.blood`: "no file makes a program trap that reads it, whoever wrote it" |
| all other files of a node and of a console | administrators only. They are here because people edit them, and disks fail | the same, "a saved network that is damaged is refused or read, and never traps", "a damaged artery.json is signed or refused, and never traps", "whatever stands in the file of older versions, a node keeps only true ones" |
| the list of the newest release and its signature | whoever is on the way to it. `vein newer` gets it without rights, and the node reads it only when a key that it knows has signed it. The test signs what it damaged | `node/system/newer_tests.blood`: "random bytes are no list, no signature and no key, and trap nothing" |
| invites, with a ticket or a controller in them, seeds, the lines with which a network is handed over, and addresses that people type or paste | whoever sent them | `node/random_tests.blood`: "no text that people pass on makes its reader trap, and an invite means the same when it is written again" |
| routes, addresses, name servers and groups | the system. Some of it comes from the LAN, by DHCP | `node/random_tests.blood`: "no table of the system makes its reader trap" |

Before each release `tools/fuzz.sh` runs for an hour in all, on six machines, and shares that among all of these tests. The page and the apps in the tray read only what a node
says, with the JSON reader of their system. For names in there see `web/console/test/page_test.mjs`.
