# What Vein protects against

Who might want to do harm, what they can do, what they cannot, and which test shows it. "No test" says that there is none. All tests are
by the authors of the program: they show that we thought of something, and not that we thought of everything.

[SPEC.md](SPEC.md) has the protocol, [ARTERIES.md](ARTERIES.md) hearts, and [CONSOLE.md](CONSOLE.md) the page and its container.

## A stranger on the internet

Knows the address of a heart, a controller or a member, and no key.

| cannot | shown by |
|---|---|
| Read or change traffic, or learn who is in a network from it | `lab/cases/secrecy.sh` |
| Join a network that takes approval, or send its members a frame | `core/network/controller_tests.blood`, `core/sim/attack_tests.blood` |
| Stop a node with a packet they make up | the random tests in `core/`, `tools/fuzz.sh` |
| Do anything with packets that were recorded earlier | `core/sim/attack_tests.blood`: "everything ever sent, played back from elsewhere, changes nothing" |
| Push the clients of a heart out of it, or keep others out of a network by asking first | `core/sim/attack_tests.blood` |
| Make a controller write to its disk without end by changing what they say about themselves, or fill its memory with it | `core/sim/attack_tests.blood`: "a stranger that changes its name with each request causes no writes and gets no more room", `lab/cases/cli.sh` |
| Have a controller write, send or keep more by reporting something, or report in the name of another member | `core/network/reports_tests.blood` |
| Fill the memory of a controller with what it says it knows, or lose anybody else a network with that | `core/network/known_tests.blood` |
| Upset the terminal or the page with a name that has control characters, or marks that turn text around | `node/text_tests.blood`, `node/command_tests.blood`, `web/console/test/page_test.mjs` |
| Guess an invite that lets in, or use one twice, also with two machines at the same moment | `core/network/tickets_tests.blood`, `lab/cases/tickets.sh` |
| Use up a heart from one address, whatever the number of keys, or keep others from their key exchanges by filling it with long packets | `core/hearts/tolls_tests.blood`, `core/sim/sim_tests.blood`, `lab/cases/tolls.sh` |
| Go on once the owner of the heart has blocked their address | `core/hearts/blocked_tests.blood`, `lab/cases/tolls.sh`, `lab/cases/tcp.sh` |
| Fill an open network from one address, whatever the number of keys, or keep its members busy with that | `core/network/joins_tests.blood`, `lab/cases/crowd.sh` |
| Fill an open network from many addresses within a day, where its operator has it [ask for approval in a rush](SPEC.md#strangers-in-an-open-network) | `core/network/rush_tests.blood`, `lab/cases/crowd.sh` |
| Have a node flood somebody else | `core/sim/attack_tests.blood` |
| Keep a heart or a controller busy with key exchanges: each session has to be opened first, and gets four answers at once and then one a second | `core/session/exchange_tests.blood` |

They **can**:

- see that a machine runs Vein: it answers a handshake if it is a heart or a controller, and packets have the shape of WireGuard's;
- fill the line of a machine with traffic, as anywhere on the internet;
- with many addresses, use up what a heart passes on for strangers, or take all its places, 4096 or what `maxClients` says, so that others have to go. Members of the
  heart's own networks are not touched by that. `vein status` on the heart shows both, and `vein block` turns single addresses and ranges away;
- ask to join a network whose ID they know. In an open network they are members at once. One IPv4 address or IPv6
  /56 gets a quarter of the places, so with five of them they can fill it. The
  places are free again when they have been silent for as long as the operator says. The page and `vein net members` say how many were
  turned away and that a share is full. The operator can have the network ask for approval by itself when strangers take half of the
  free places within a day. That is off unless they turn it on: `vein net rush`;
- where that is on, set it off with enough addresses. Then all newcomers wait until the operator has looked, also honest ones. Members and
  those who are expected do not notice. Whoever takes a little less than half of the free places each day does not set it off, and the
  last eight places may go without it;
- say that their machine is called anything, such as the name of yours. The page and `vein net members` show that as what the machine
  says, beside the address, which nobody can make up. Compare that one before you click *Allow*;
- come in with a **secret invite** that they got hold of, in a chat or in the history of a shell. It is good once or for a short time, the log says that somebody came with it, and *Take back* ends it;
- learn whether two machines are at the same place, if both write to them through one heart. The heart gives them a number for the
  place of each, the same number for the same place. Over a direct path they would see the address itself.

## Somebody who records traffic

| cannot | shown by |
|---|---|
| Read it, or find names or addresses of members in it | `lab/cases/secrecy.sh` |
| Read frames in it on the day that a quantum computer breaks X25519, if both sides have a Vein with the [second key exchange](SPEC.md#the-second-key-exchange), ML-KEM-768. The same holds for what is said about networks, and for who asks a heart for whom | `lab/cases/quantum.sh`, where X25519 hides nothing any more, `core/session/exchange_tests.blood` |
| Read old traffic with a key stolen later. Keys change every two minutes and old ones are wiped, also those of the second exchange. One that only control messages used, as with a heart, is kept for up to an hour | `core/session/noise_tests.blood` and `core/session/session_tests.blood` for the change of keys, and that a session that is over holds none. No test searches the memory of a running node for them |

They **can** see which machines on the internet talk to each other, when, and how much. And **they can keep all of it until there is a
quantum computer that breaks X25519.** Then they learn, also with the second exchange:

- which nodes talked to each other: the keys in a handshake are hidden by X25519 alone;
- what opens a path: the addresses that a machine has on the internet and on its LAN, and which hearts it uses;
- everything that was said to a machine with an older Vein. `vein peers` and the page say to whom that applies, and `vein net quantum NETWORK on`
  stops it: then no frame goes to such a machine (`core/session/exchange_tests.blood`, `lab/cases/quantum.sh`).

**The second exchange is for traffic that is recorded today, and not for who is there.** Nodes, controllers and lists of hearts still sign with
Ed25519. On the day that somebody has such a computer they can pose as any node whose keys they have seen, or as a controller.

**Our ML-KEM is our own code, and nobody outside has reviewed it.** It passes the test vectors of NIST and agrees with OpenSSL. If it has a hole, X25519
still protects the session as before: an attacker has to break both.

## A member of your network

| cannot | shown by |
|---|---|
| Pose as another member, with its MAC, IPv4 or IPv6 address | `lab/cases/hostile.sh`, `core/switch/l2_tests.blood` |
| Get around the rules: they are checked where a packet arrives, too | `lab/cases/rules.sh`, `lab/cases/hostile.sh` |
| Open a connection in a network that closes by saying that it is an answer, or change the ports of a packet with a later piece of it | `core/switch/answers_tests.blood`, `lab/cases/rules.sh` |
| Fill the memory for answers so that others lose their connections | `core/switch/answers_tests.blood`: "whoever fills the memory pushes out only their own" |
| Get the rights of a group by taking an address of somebody who is in it, also through a bridge | `core/switch/rules_groups_tests.blood`, `lab/cases/rules.sh` |
| Become the IPv6 router of the others | `lab/cases/hostile.sh` |
| Answer when another machine looks up a member by name, see that it does, or take over a name | `core/switch/names_tests.blood`, `lab/cases/names.sh`, `node/api/api_tests.blood`: "members of a new network have names in DNS, and no two the same one" |
| Lead a node's packets into its own tunnel, by naming an address in there as its own | `core/sim/sim_tests.blood`: "no tunnel runs through itself, whenever its range comes into use or goes out of it", `lab/cases/range.sh` |
| Give you a false list of hearts. They may hand you a newer aorta, and only the signature counts | `core/hearts/heart_tests.blood` |
| Add or remove members | `core/engine_tests.blood`: "only the controller says who is in a network" |
| Have your machine wake others on your LAN, unless you allow it for that network, and then only so often | `core/switch/wake_tests.blood`, `lab/cases/wake.sh` |
| Keep multicast from others, or have others get more of it: each speaks only for itself | `core/switch/groups_tests.blood` |
| Fill the memory of another node with halves of long frames, or hold up the long frames of others | `core/switch/parts_tests.blood` |
| Say how two others reach each other, make its controller hold more than one report with 64 names, or keep it busy with reports | `core/network/links_tests.blood` |
| Get frames once they are put out | `lab/cases/revoke.sh`, `core/sim/attack_tests.blood` |
| Stay after their end date, or change it: it is in what the controller signs. Whoever keeps them from the controller too gains an hour | `core/network/ends_tests.blood`, `lab/cases/ends.sh` |

They **can** say that they pass on what a route leads through them, and not do it, and say anything about how they reach others themselves. The page then shows what they say. They can also say that they have
another version of Vein than they do, and so hide that theirs is old. One of them alone cannot make the others look old: `node/networks/behind_tests.blood`.

They **can** see the name, keys and addresses of all other members, also the addresses that their machines have on the internet and on
their LANs, over IPv4 and IPv6 and over each network card ([HOW_IT_WORKS.md](HOW_IT_WORKS.md) has the list), and reach every port of theirs that neither a rule nor a firewall
closes. They can also see which multicast groups each of the others listens to, which tells a little about its programs.
**A network without rules lets everything pass.** In one that closes, ARP and neighbour discovery still pass between all members, so two that work together can
send each other a little that way. And whoever is asked something can say what it wants to the port that asked, for as long as that goes on. A member that was given the right to bridge can speak for any
address that no member has. Through a bridge every member can wake the machines behind it, unless a rule or the network stops broadcasts:
that is what a bridge is for. A member that is cut off from the controller does not hear that another was put out until it reaches it again. Only an end date works without it, by the clock of each member.

## Whoever runs a heart

| cannot | shown by |
|---|---|
| Read or change what it passes on, and so also which multicast groups its clients listen to | `lab/cases/secrecy.sh`, which also searches its memory, `core/switch/groups_tests.blood` |
| Read an invite that lets in, while a machine shows it to the controller | `core/network/tickets_tests.blood` |
| Add anybody to a network | `core/network/netconf_tests.blood`: a config counts only with the signature of the controller |
| Cut a pair that has a direct path, or keep a node from its other hearts | `core/sim/attack_tests.blood` |
| Learn from the program's log or disk who its clients were. Nothing is written about those that it only serves as a heart | `lab/cases/quiet.sh`, `core/hearts/heart_tests.blood` |
| Learn which network a machine is on, what it is called, where it is in its LAN, or which other arteries it uses | `core/hearts/heart_tests.blood`: "a heart learns keys, addresses, whom somebody looks for and how much passes, and nothing else" |
| Get a packet from a machine that has `ownHeartsOnly` on, if the heart is only in the aorta | `lab/cases/own.sh`, `node/hearts/vessels_tests.blood`, `node/conf_tests.blood` |

They **can** see the address of every client, both the IPv4 and the IPv6 one if client and heart have both, and one for each network card that leads out (none but that of a VPN while one takes all traffic), which nodes talk to each other, when and how much, and write that down. They can drop or
delay what they pass on. To the controller of an open network they can say wrong places for their clients, so that one stranger gets more
than its share there. [HEARTS.md](HEARTS.md) has all that they learn, and what the program keeps of it.

## Whoever runs a controller

A controller decides who is a member, which addresses they have, and which rules and routes. So **it can let in a machine of its own**,
which then talks to you like any other. Join only networks whose controller you trust.

| cannot | shown by |
|---|---|
| Read what two members say to each other without being there | `lab/cases/secrecy.sh` for the packets. That it has no key for them follows from the handshake |
| Take your internet traffic, your public addresses or your name lookups, unless you allow it | `core/network/routes_tests.blood`, `node/net/lan_tests.blood`, `lab/cases/exit.sh` |
| Take your LAN, your router or your name server at all | the same. [SPEC.md](SPEC.md#what-a-controller-can-do-to-a-members-routing) has the list |
| Run commands on your machine through names, domains or addresses | `core/network/netconf_tests.blood`, `core/sim/untrusted_tests.blood` |
| Keep a member busy with endless changes | `core/sim/attack_tests.blood` |
| Learn from a member whom it talks to, without all members seeing that the network asks for it, or against `"reportLinks": false` or `"reports": false` in its `vein.conf` | `core/network/links_tests.blood`, `node/conf_tests.blood`, `lab/cases/symmetric.sh` |
| Learn from that what two members do on another network of theirs | `core/network/links_tests.blood` |

A controller **can** learn whether the system of a member forwards packets, for IPv4 and IPv6: it only has to set a route through that
member. The member tells it without asking, unless `"reports": false` is in its `vein.conf`. A member that no route leads through says
nothing: `core/network/reports_tests.blood`.

A controller **can** ask its members whom they talk to, and how they reach them: that is off unless its operator turns it on. Then it learns every minute which
members have exchanged frames, but not what was in them, nor how much it was. Only a member that talks to more than 64 others shows which of them it has more traffic with. Whoever can sign in to its page sees that too. `vein networks` says on each member that the network asks, and
whether this machine answers. It does, unless `vein.conf` says no. A member that refuses can still be named by the ones it talks to.

Whoever **steals its key** can do all of that to every member. If the network has a [handover key](CERTIFICATES.md#another-controller-for-a-network), its
owner ends that by giving it another controller:

| whoever has the key of the old controller cannot | shown by |
|---|---|
| Change anything for a member that has followed, also with the highest revision there is, or after a restart | `core/network/handover_tests.blood`, `lab/cases/handover.sh` |
| Name a handover key of their own to members that know the owner's, or hand the network over themselves | `core/network/handover_tests.blood` |
| Stop a handover by making up others: a node checks a bounded number from each peer | `core/network/handover_tests.blood` |

They **can**, until a member has heard of the handover, tell it whatever they want. They can put out everybody else, and then it does not answer the new
controller. Its owner has to leave the network there and join again with a new invite. A machine that joins with an old invite, or has never heard of the
handover key, believes the old controller too. So hand over soon after a theft, put the old controller out if it was a member, and give out no old invites.

**Without a handover key the only way out is a new network.** No network has one by itself, and the page says so.

Whoever steals **the handover key** can take the network, and nobody can take it back. Its owner cannot name another one either. It is needed for minutes in years, so
keep it on no machine that is on. A member that sees two handovers with one number says so in `problems`.

## Whoever signs a list of hearts

They can put other hearts on the list, make your node a heart if you use their artery, and make single addresses hard to reach. They
cannot read traffic. [SPEC.md](SPEC.md#vessels) says more, and `core/hearts/vessel_tests.blood` tests it.

Each version is signed with a key of its own, and names the next one. So whoever steals the key of a version that is out, in `artery.json`, can sign nothing that a node takes:
`core/hearts/versions_tests.blood`, `node/hearts/artery_file_tests.blood`. Whoever steals `artery-next.json` can sign the next version, and with that keeps the list for good. Then only a new artery helps.
[ARTERIES.md](ARTERIES.md#two-keys) says how to keep the two. An artery or aorta from before this has one key for all versions, until its owner makes a new one.

## Whoever gets the disk of your machine

The state directory can be read by the system and by administrators only. In it are:

- the key of the machine, with which one can be that machine;
- the networks it is on, with the names, keys and addresses in the network of all members;
- **where it last reached other members directly:** `places.json` has the public or LAN IP address of up to 256 of them, and when that was. The machine needs this to find them when no heart
  answers. A member that is put out goes from it within seconds, and so do all of a network that you leave;
- on a controller, its networks, with where each member was last heard from, and who changed what in them. Whoever can write there, or has a token, can write anything
  into that log. It helps people who trust each other, and it proves nothing;
- hashes of the invites that let in and are still good. Nobody gets in with those: `node/networks/tickets_tests.blood`, `lab/cases/tickets.sh`. The machine that joins with such an invite has it on its own disk until it is in;
- on a heart, [nothing about its clients](HEARTS.md#what-it-keeps-and-for-how-long).

`node/hearts/remembered_tests.blood` and `lab/cases/alone.sh` test the third, and `lab/cases/quiet.sh` the last. Nothing is encrypted there, so encrypt the disk of a laptop.

## A program or a user on your machine

| cannot | shown by |
|---|---|
| Read the keys of the node or use its API without a token | `node/state_tests.blood`, `lab/cases/cli.sh`, on Windows `packaging/windows/test.ps1` |
| Get the token by taking the port of a node that is off | `node/api/proof_tests.blood`, `tools/user_test.mjs`, `tools/console_test.mjs` |
| Prepare the directory of the node before it is installed | `node/system/guard_tests.blood` |
| Do more than join, leave and set networks, when an administrator allowed them to use the app | `node/api/api_tests.blood`, `tools/user_test.mjs` |

Whoever may use the app **can** join a network that changes where the traffic of the whole machine goes. An administrator can do
everything.

## A web page, or somebody on the way to the console

| cannot | shown by |
|---|---|
| Use the console or the API through your browser from another site | `node/console/console_gate_tests.blood`, `node/console/console_desk_tests.blood`, `tools/console_test.mjs` |
| Write somebody else's name into the log of changes: the console says who is signed in, and passes on no header of a browser | `node/console/console_desk_tests.blood`, `tools/console_test.mjs` |
| As an admin of single networks, see or change another network, or come back after the end date | `node/console/console_rights_tests.blood`, `node/console/console_desk_tests.blood`, `tools/console_test.mjs` |
| Guess a password quickly, or lock you out by trying | `node/console/console_sessions_tests.blood` |
| Put a script into the page through the name of a machine | `web/console/test/page_test.mjs`: "a hostile name from another machine stays text" |

An admin of a single network **can** do in it what any controller can, such as giving it the range of another network, or a route that members take. The limits are kept by the console: whoever has the token of the
node, or can run `vein` there, has all networks.

Without HTTPS, whoever is on the way to the console can read your password. So it answers to its own machine only until you
change that. Its own HTTPS is young: on the open internet, put a web server in front.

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
and removes them when it is back at that router: `lab/cases/map.sh`. Until then `vein status` names them. If the machine never comes back, or
the router lets nobody remove them, only you can, in the settings of the router. `"portMapping": false` in `vein.conf` opens nothing.

## Somebody who changes what you download

They may sit between you and the release, or have taken over the repository. They have none of the two keys that sign releases.

| cannot | shown by |
|---|---|
| Give you another file, if you [check it](RELEASING.md#how-people-check-it) with a `release-signers` that you did not get from them | `tools/release_test.sh` |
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

| reads | from | random input |
|---|---|---|
| handshakes and sessions | anybody | `core/session/noise_tests.blood`, `core/session/session_tests.blood`, `tools/fuzz.sh` |
| the messages inside | whoever has a session, so anybody at a heart | `core/wire_tests.blood`, `core/sim/untrusted_tests.blood`, `tools/fuzz.sh` |
| frames | members | `core/switch/l2_tests.blood` |
| handovers of a network | anybody with a session | `core/wire_tests.blood`, `core/network/handover_tests.blood`: "no bent handover makes a node trap or follow" |
| keys and ciphertexts of the second exchange | whoever has a session, so anybody at a heart | changed bits and wrong lengths in `core/session/mlkem_tests.blood`, and in a session `core/session/exchange_tests.blood`, `core/sim/untrusted_tests.blood` |
| signed configs, the pieces they are made of, and lists of hearts | controllers, hearts | `core/network/netconf_tests.blood`, `core/network/heads_tests.blood`, `core/sim/untrusted_tests.blood`, `core/hearts/vessel_tests.blood`, `tools/fuzz.sh` |
| questions about names | programs here | `core/switch/names_tests.blood`: "no question makes a node trap or answer with more than the longest answer" |
| the groups that members listen to | members | `core/sim/untrusted_tests.blood`, `core/wire_tests.blood` |
| connections of a heart | anybody | rubbish and packets cut anywhere in `node/net/tcp_tests.blood`, and `lab/cases/tcp.sh` |
| answers of the router: PCP, NAT-PMP, SSDP and XML | the LAN | `node/router/mapper_tests.blood`: "no answer of a router makes a reader trap, however it is bent", and a router that lies in `lab/cases/map.sh` |
| openings that a router tells of, before one is removed | the LAN | single cases in `node/router/openings_tests.blood`, and in `lab/cases/map.sh` openings of others, a port that changed hands and another router with the same address |
| requests to the API | programs here, and those you allow | `node/api/http_tests.blood`: "no cut or changed byte of a head traps", and single cases in `lab/cases/cli.sh` |
| the list of the newest release and its signature | whoever is on the way to it, through `vein newer` | `node/system/newer_tests.blood`: "random bytes are no list, no signature and no key, and trap nothing" |
| requests to the console, and TLS | whoever reaches it | single cases in `tools/console_test.mjs` |

Before each release `tools/fuzz.sh` runs for half an hour.
