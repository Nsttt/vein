# The architecture of Vein

This is the map of Vein: which parts there are, what each of them may do, how they talk to each other, and where they are in this repository. It is for whoever works
on Vein, or wants to know how it is built before they trust it. [How it works](https://vein.nstlopez.com/docs/inside/how-it-works/) says what Vein does, [Limits](https://vein.nstlopez.com/docs/reference/limits/) what it cannot do, [SPEC.md](SPEC.md) has
every byte, [adr/](adr) the decisions that are hard to undo, and [GLOSSARY.md](../GLOSSARY.md) the words. The map is short on purpose: where it leaves out an exception, the
document that it names has it.

## What shapes it

Vein joins machines on different networks into one virtual Ethernet switch. It is made for small teams that run their networks themselves, and four choices follow from that:

- **Nobody is in the middle.** Machines find each other through a heart, and anybody can run one. A common one comes with Vein, and
  [no feature may need it](adr/0003-the-common-heart-is-a-convenience.md).
- **One node signs, and everybody checks.** The controller of a network signs who is on it. Each member checks that itself, and decides alone whose frames it takes. So a
  network goes on while its controller is off, and neither a heart nor another member can let anybody in.
- **Every machine runs the same program,** and a phone has it as a library. Whether a node is a member, a heart or a controller is a matter of its files
  and settings. There is nothing else to install.
- **The protocol knows no system.** It is a library that gets packets and the time, and says what to send. The program, the tests and the browser run the same one.

## The parts

```
     laptop                            server                          container
 ---------------                   ---------------                 ------------------
 app in the tray                                                   browser
     | runs                                                            | HTTP, behind a login
     v                                                                 v
 vein commands                                                     console
     | local API                                                       | local API
     v                                                                 v
 node, a member <--- session --->  node, a heart <--- session ---> node, the controller
     ^
     | interface
     v
 other programs
```

Here the heart introduces the laptop to the other members, and passes on what they send each other until they have a direct path.

| part | what it is | what it may do on its machine |
|---|---|---|
| **Node** | `vein up`, a service of the system: the engine, with sockets, interfaces and a disk around it | as a service on Linux it runs as root, and systemd takes most of that away: it may set up networks and what the kernel does with them, write into its own directories, and still read what belongs to root. On macOS and Windows it has full rights |
| **Commands** | nearly all other words after `vein`. They ask the node over its local API, or work on files, as `vein artery sign` does | what the person who types them may do |
| **Console** | `vein console`, a process of its own: a web server with logins in front of the API of a node | in the container nothing beyond its own directory. There it has one token of the node, for the networks that this node controls |
| **Page** | what the console serves: an app that runs in the browser alone | what the console lets that account do |
| **Apps in the tray** | for macOS, Windows and Linux. They run `vein`, and draw what `vein watch` prints | what their user may do |
| **App for phones** | the node as a library, inside an app that is the VPN of the phone. [Android](ANDROID.md) has it, and [nobody can install the one for iOS yet](IOS.md) | what any app may do |

### What a node can be

| a node is | when | what it does then |
|---|---|---|
| a **member** | a certificate of it counts on a network | its program sets up an interface for that network, and it exchanges frames with the other members |
| a **heart** | its own keys are on a list of hearts that it holds, or it was started with `--serve-heart` | it answers strangers, introduces nodes to each other, and passes on what it cannot read |
| the **controller** of a network | the network was made there, [handed over](CERTIFICATES.md#another-controller-for-a-network) to it, or put back there from a [copy](CERTIFICATES.md#a-copy) | it signs each change of the network |

One node can be all three. That saves a machine, and it has a price: a heart is open to the whole internet, and whoever steals its key then has the networks too.

### When a part is off

| off | what goes on | what has to wait |
|---|---|---|
| **a heart** | pairs with a direct path. The others go to another heart that both have. If none answers, members look for each other [where they last were](https://vein.nstlopez.com/docs/hearts/#when-no-heart-answers) | if it was the only one: new machines, and pairs without a direct path |
| **the controller** | the network, also after a restart. Members tell each other of the last changes. Only one with a [limit](CERTIFICATES.md#should-a-member-stop-when-it-hears-from-nobody) stops when that is over | every new change, such as letting somebody in or putting them out |
| **the console** | everything on the networks, and the commands | the page |
| **the app in the tray** | the networks, since the node is a service | the icon, and the daily question whether there is a newer Vein, for whoever has turned that on |

## The repository

| folder | what it has | what it builds on |
|---|---|---|
| `core/` | the engine, package `vein` | Blood's standard library, and nothing else |
| `core/sim/` | a made-up internet that runs real nodes, for the tests and the demo | the engine |
| `node/` | the program, package `veind` | the engine, and Blood's `tls` for the console alone |
| `web/console/` | the page of the console | the local API |
| `app/` | the apps in the tray and for phones | the program, or the library in `node/phone/` |
| `web/demo/` | the engine as WebAssembly, in one page | the engine and the made-up internet |
| `web/site/` | the public site | its own pages in `web/site/src/content/docs/`, and the engine out of `web/demo/` |
| `packaging/` | packages, installers and the container | the program and the apps |
| `lab/` | small internets that run the real program, checks of one thing alone, and test vectors from other programs | the program |
| `tools/` | tests, fuzzing and releases | all of it |

`core/` uses nothing of `node/`, and `node/` nothing of `app/`. [AGENTS.md](../AGENTS.md) has the folders inside these, and says where a new file goes.

**To start reading,** take `core/types.blood` for the names, then `Node.on_datagram`, `Node.on_frame` and `Node.tick` in `core/engine.blood`, and then `attend` and `act` in
`node/daemon.blood`. Nearly everything else hangs on one of these.

### Files that are made

These are in the repository and nobody edits them. Change what they are made from, and make them again.

| file | made from | with | what notices an old one |
|---|---|---|---|
| `node/console/page_files.blood` | `web/console/` | `tools/page.sh` | `tools/test.sh`, and CI makes it again |
| `node/system/release_keys.blood` | `docs/release-signers` | `tools/release_keys.sh` | `tools/test.sh` |
| `web/demo/index.html` | `core/` and `web/demo/` | `web/demo/build.sh` | nothing. The demo and the site run the engine of the day when it was made |
| `CHANGELOG.md`, and the version in `core/package.blood`, `node/package.blood` and `node/main.blood` | the commits on `main` | `.github/workflows/release-please.yml` | the next release writes them anew |
| `core/sim/vectors_tests.blood`, `node/networks/age_vectors_tests.blood` | the formats as they are written down, without our code | `identity_wire.py` and `age.py` in `lab/vectors/` | the tests that compare our bytes with them |

## The engine

`core/` is one state machine, the `Node`. Nearly everything that moves comes through three functions, and a fourth says how long the engine can rest:

```
Node.on_datagram(from, packet, now, out)      a packet came in
Node.on_frame(net, buffer, len, now, out)     this machine sends a frame into a network
Node.tick(now, out)                           time has passed
Node.next_due(now)                            when that has to happen next
```

`now` has the clocks of the caller. `out` is an `Outbox`, and what the engine wants done lies in there afterwards: packets to send, frames for this machine, and events such
as "this network has a new config". The seed for its random numbers comes from the caller, too. So the same seed, packets and times give the same history, and a
test that has failed can be run again.

**The compiler helps to keep it so.** In Blood a function that reaches the system has to say so in its signature. None in `core/` does, and `core/package.blood` takes from the
package the right to give itself such access. So a call that reads the clock does not compile in there, unless every function above it says so as well.

### Its parts

The engine has one record for each peer, and each part keeps in there what it knows of that peer.

| part | in `core/` | what it looks after | its state in a peer |
|---|---|---|---|
| sessions | `session/` | handshakes and packets as WireGuard has them, the second key exchange, identities and signatures | `Line`, `Exchange` |
| paths | `paths/` | the way to a peer: direct, a second one for when that dies, through a heart, or over TCP | `Path`, `Trace` |
| hearts | `hearts/` | lists of hearts, what a heart does for others, and where it stops | `Post`, `Dues` |
| networks | `network/` | the controller, the signed config and how it travels, strangers, handovers and routes | `Dealings` |
| the switch | `switch/` | where a frame goes, rules, names and multicast | none. Each network has a `Switch` |

All of the engine may read the state of the first four, and the compiler lets only the part itself write it. So the engine looks at what it needs, decides, and then calls a
function of the part that says what has happened. [ADR 6](adr/0006-parts-that-the-compiler-keeps-apart.md) has the reasons. `core/engine.blood` joins the parts, and has what
several of them have to do with.

### A frame on its way

```
 a program on Alice's machine                       a program on Bob's machine
     | frame                                            ^ frame
     v                                                  |
 switch   whom it is for, and the rules             switch   the rules and the addresses again
     |                                                  ^
     v                                                  |
 session  sealed for Bob                            session  opened, and only once
     |                                                  ^
     v                                                  |
 path     direct, or through a heart  ----------->  path
```

1. **The switch** finds the member by the MAC address in the frame. That of a member follows from its key, so nobody has to ask around. The switch answers ARP for the addresses of
   members itself, and also questions about names if the network has no name server of its own. A frame that the rules forbid ends here.
2. **The session** seals the frame. If there is none yet, the frame waits for up to ten seconds while the engine opens one and makes the second key exchange inside it.
3. **The path** is the direct one if there is one. Otherwise the sealed packet goes to a heart, inside the session with that heart. The heart takes its own layer off, and
   finds the address of whom it is for and a packet that it cannot read.
4. **Bob's node** does all of this the other way round. It looks at the rules and the addresses once more, since it cannot know which program Alice runs.

Once a node is warm, sealing, opening and the switch allocate no memory, and tests hold them to that. [SPEC.md](SPEC.md#3-paths) has how a direct path opens, and what happens
when it dies.

### A change of a network

What a controller says comes in pieces: a charter with the settings, a certificate for each member, and a head, which has the hashes of the others and is signed twice.
[CERTIFICATES.md](CERTIFICATES.md) has the reasons. Letting a machine in goes like this:

1. An admin clicks *Allow* on the page. The console knows who that is and what they may do, and passes the request on to the node with its own token.
2. The node changes the network, and the engine signs the next revision. Every change that members can see ends in the same function, `Hosted.publish`.
3. If somebody who is on the network already would lose something, because their Vein is too old for the change, the node refuses it and says who that is. The admin can insist. Then the
   node writes the network to the disk. If that fails, the change is taken back.
4. Only now the members hear of it. Each gets the new head and fetches the pieces that it does not have: from the controller, or from another member if the controller does
   not answer. On a network that [hides its members](CERTIFICATES.md#networks-that-hide-their-members) a change goes only to those whom it concerns. Each has its own part of the list, and
   hears of new members from the controller alone. The whole list goes to nobody but those that the operator lets take the network over one day.
5. A member checks both signatures and all hashes, and then all of it counts at once. Its program saves it, and has the interface set up with the addresses, routes and names
   that this machine lets the network set. If it cannot save it, it says so in the log and goes on with it all the same.

## The program around it

`node/daemon.blood` is a loop. `attend` waits for what comes next and gives it to the engine, and `act` does what the engine wants done:

```
 packets, frames, requests,                           1. save the networks that this node controls
 signals and the clock       --->  engine  --->  out  2. send packets
     ^                                                3. give frames to the system
     |                                                4. follow the events: save, log, set up interfaces
     |                                                       |
     +---------------------- and again ----------------------+
```

**The order in `act` matters.** It saves the networks that this node controls first, and sends after that. Otherwise a crash could take back a revision that members have already, and
they would ignore the next one. When the disk is full, a change that somebody asked for is as a rule taken back, and no member hears of it. One that the engine makes by itself, such
as an end date that has come, goes out all the same. The node then tries to save it again every few seconds, and `vein status` says so.

**One thread does all of it,** and waits for nothing but the disk. So the engine needs no locks, and a node uses one processor for its packets. What can take longer is done elsewhere:

| what can take long | how it is done |
|---|---|
| making interfaces, addresses and routes | by a second thread, the fitter, one job after the other: `node/system/fitter.blood` |
| looking up the name of a heart | by a second copy of the program, since the resolver of the system blocks |
| having the router open a port | one small step in each tick: `node/router/mapper.blood` |
| programs that ask the local API and then read slowly | each has a deadline, and there are 32 places |

**On the disk** is what has to survive a restart: the keys, the networks that the node is on or controls, its hearts, and what the machine lets each network do.
[Settings and files](https://vein.nstlopez.com/docs/reference/settings/#files) has the list. Each file is written beside its name, flushed and renamed, so a crash leaves the old one or the new one. Sessions, paths and what
members report are in memory alone. Of what happens between nodes little is kept: where members were last reached, to find them when no heart answers, and on a controller when and where each of
them was last heard from, and a log of who changed what.

**What differs between systems** is mostly in `node/system/`, in files that end in `_linux`, `_mac` or `_windows`: the interface, the service, addresses and routes. The engine knows
nothing of it. On a phone `node/phone/` takes the place of the fitter, and has the app make the one interface that an app may have.

## The ways in

Whoever wants something from a node asks its local API. That is HTTP on 127.0.0.1, and a token says what they may do. There is a second door for other machines and containers,
`node/api/gate.blood`. It is shut until `vein.conf` names an address for it and who may knock there, and it takes a token as well. [The local API](https://vein.nstlopez.com/docs/reference/api/) has all of it.

| token | what it opens | who has it |
|---|---|---|
| full | everything | administrators |
| of the controller | the networks that this node controls, but not naming a handover key or the key for copies. Also how the node is, its peers with their addresses, and putting a copy back on a node that has no networks yet | the console, and programs that manage networks |
| of users | joining and leaving networks, what each of them may do on this machine, arteries that users have added, and waking machines that an administrator has saved | whom an administrator lets use the app |

- **The apps in the tray** never see a token. They run `vein`, as a person would. `vein watch` prints a line of JSON whenever something changes, with whole sentences in it. So
  the words for people are in the program once, and not in each app.
- **The console** stands between browsers and the node. So the node never talks to a browser and never sees a password. But what the console passes on was written by a browser, and the
  node checks it like any other request. Any program can take the port of a node that is off, so the console has the node prove that it knows the token before it sends that. In the
  container it runs beside the node, as another user and without rights.
- **The page** is an app with TanStack Start and React. It has no server of its own: the build leaves a few files, which become part of the program. The page asks every two
  seconds, and draws what has changed.
- **On phones** an app cannot run another program. So the node is a library there, with one function that takes an end of a pair of sockets. What the app and the node want from
  each other goes over that, as lines of JSON.

## Who believes whom

Each line here is a border, and whoever is on the other side may lie. [THREATS.md](THREATS.md) has what they could try, and the test that shows what comes of it.

| what comes | from | what has to hold before it counts |
|---|---|---|
| handshakes | the internet | a member answers only keys that it knows. Hearts and controllers answer anybody, with limits for each address |
| frames | a member | it does not claim to come from an address of another member, and the rules allow it |
| a config | the controller, or a member that passes it on | both signatures of its head, the hash of each piece, and a later revision than the last one of this controller, or the very same config again with a later date. A node that has none yet takes the first from the controller alone. Then the settings of this machine decide which addresses, routes and names it takes |
| a list of hearts | a heart, and the aorta also from a member | it is later than the one here, and signed with the key that this one names |
| news of a path | a heart | the path runs through that heart, or a handshake has just gone there |
| a request to the node | a program | its token. Without one the node does nothing but prove that it is the node, at `/proof` |
| a request to the console | a browser | the page and the login are open to everybody who gets there. All else takes somebody who is signed in, with an account that may do it. What changes something has to come from a page of this console |
| files | the state directory | nobody without full rights could have written there: `node/system/guard.blood` |

## Rules that hold everywhere

- **No bytes from others may stop a node.** Blood ends a program that reads past the end of something. So whatever reads bytes from others checks the lengths before it looks at
  anything, and has a test that throws random input at it.
- **One kind of key is not enough.** Frames, and all that is said about networks, wait until two kinds of keys protect them: one of today's, and one that a quantum computer is not known to
  break. Configs, lists of hearts and handovers are signed with both, and both have to hold. What opens a path has only the kind of today. So have some things around the nodes, such as copies
  of a controller, the HTTPS of the console and the apt repository: [THREATS.md](THREATS.md#somebody-with-a-quantum-computer) names them.
- **Whatever others can fill has an end.** Peers, requests, connections and reports all have a limit, and it is settled who makes room. [SPEC.md](SPEC.md#3-paths) has the list.
- **A new path of the API is open to more people than one thinks.** `node/api/api.blood` goes by the first word of a path alone. So one below `/controller/` is open to the token of the controller at
  once, and with that to the console, and one below `/network/` to the token of users. In the console viewers may send every GET, but for copies: `node/console/console_desk.blood`. Only
  for admins of single networks there is a list of whole paths, and all else is refused: `node/console/console_rights.blood`. What is not for all of these has to look at who asks, as naming a
  handover key does.
- **Nobody goes on with half of the rules.** A node that finds something in a config that it must know, and does not, turns the network off or leaves that one member alone.
- **Versions.** Until 1.0.0 a new one may leave all older ones behind. From then on each understands [the one before it](adr/0004-one-version-back.md).

## When you change something

Some things belong together and are far apart. The compiler or a test finds a few of these, and nothing finds the others.

| when you change | look here, too |
|---|---|
| a timer in `Node.tick` | `core/due.blood`, which says when the next one is due. The tests stop if it was forgotten |
| a message, or a field of one | the tables in [SPEC.md](SPEC.md#2-sessions), and `lab/vectors/identity_wire.py`, which writes the same bytes without our code |
| a field of a config | the tables in [SPEC.md](SPEC.md#the-pieces). If a node must know it, `core/network/known.blood` and its word for people in `node/networks/known.blood` as well: [CERTIFICATES.md](CERTIFICATES.md#adding-a-field) |
| a format, so that older nodes cannot follow | both versions in `core/types.blood`, and the common hearts before the next release: [RELEASING.md](RELEASING.md#before-the-first-one) |
| what an operator can set for a member | `Given` in `core/network/replace.blood`, or it is lost when the member gets another key |
| what reads bytes from others | a row in [THREATS.md](THREATS.md#everything-that-reads-bytes-from-others), and a test with the tag `random` |
| what is in the state directory | the lists in `node/state.blood` and [Settings and files](https://vein.nstlopez.com/docs/reference/settings/#files), and `COPIED` in `node/networks/copies.blood` if a controller cannot go on without it |
| the local API | [The local API](https://vein.nstlopez.com/docs/reference/api/), and [who may ask for a new path](#rules-that-hold-everywhere) |
| the page | `tools/page.sh`, and `is_view` in `node/console/page.blood` if a view has a new address |
| the way of a packet | `tools/compare.sh` before and after, which says whether it got slower |
| a word | [GLOSSARY.md](../GLOSSARY.md), in the same commit |

## What this costs

- **One controller for each network.** While it is off nobody can be let in or put out, but for guests whose time is over. And a network without a copy or a handover key can be lost with it.
  [ADR 1](adr/0001-one-controller-for-each-network.md) says why there are not several.
- **One thread for packets.** More processors do not make a node faster. Most of its time goes to the system and to encryption: [SPEED.md](SPEED.md#where-the-time-goes).
- **One process for packets and interfaces.** What reads the packets of strangers may also set up the machine's networks, and on macOS and Windows it has full rights. So a hole there would
  be a hole in the machine, and on Linux a smaller one. That is why the console is a process of its own, and why `vein newer` asks for news of a release and the node does not.
- **Hearts see who talks to whom,** when and how much, and not what. [What a heart learns](https://vein.nstlopez.com/docs/hearts/what-a-heart-learns/) has all of it.
- **Two algorithms are our own code,** ML-KEM and SLH-DSA, since Blood has neither yet. Nobody outside has reviewed them. If one has a hole, the half of today still protects as it does elsewhere.

## From a commit to a package

`tools/test.sh` runs the tests of the engine and the program, and the labs in `lab/cases/` run the real program in small internets of Linux network namespaces.
[TESTING.md](TESTING.md) has the rest. For each change to the code GitHub builds every package, installs most of them, and runs nearly all of these tests: `.github/workflows/build.yml`.

The commits decide the next version. A pull request that grows with them puts it together, and its merge makes a tag and a draft with the packages. A person signs that with a key that
GitHub never has, and publishes it. The first release, 0.1.0, went out without a signature. The packages for Linux and Windows come out the same, byte for byte, when somebody builds the
same commit again. [RELEASING.md](RELEASING.md) has every step.
