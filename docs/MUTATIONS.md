# Can the tests fail?

`tools/mutate.py` breaks `core/` or `node/` in one small way at a time, runs `blood check`, then tests of that
directory with `--release`, and records whether one noticed. The mutants are chosen by hand and listed in `tools/mutants.py`.

First come the nearest tests: those that call something in the file that was changed. Only if none of them notices, all tests of the directory run. So a mutant that
survives has survived all of them. Until December 2026 all of them ran for each mutant.

    tools/mutate.py                     # all of them
    tools/mutate.py --only E01,S03
    tools/mutate.py --check             # only whether each still finds its place in the code, as tools/test.sh does

It works on copies in a temporary directory, at most four side by side. The unchanged code must first pass the tests that these mutants
will meet. A mutant
whose text no longer occurs exactly once in its file stops the run, so the list cannot go stale unnoticed. The exit
status is 0 when the only survivors are the ones marked equivalent.

A mutant can also make a test hang, and then it is caught when time runs out. But a busy machine lets time run out as well. So where nothing but time was against
a mutant, it gets another run at the end, alone, and only that one counts.

## Result

| run | tests | mutants | caught | survived | did not compile |
|---|---|---|---|---|---|
| before | 150 | 79 | 38 | 41 | 0 |
| with the new tests | 186 | 79 | 78 | 1 | 0 |
| after the engine was hardened | 251 | 86 | 83 | 3 | 0 |
| with aortas and arteries | 283 | 121 | 110 | 11 | 0 |
| with the checks against other users, web pages and hostile networks | 416 | 153 | 150 | 3 | 0 |
| with TCP, the control page and the queue for Windows | 480 | 169 | 166 | 3 | 0 |

The suspicion was right. The modules with their own tests (`l2`, `rules`, `session`, `noise`, `wire`, `netconf`) caught
every mutant except N01. The engine was only tested through the simulator with honest nodes, and missed 32 of 35. The
controller had no tests and missed 5 of 7, and three faults in the simulated internet went unseen.

- `core/engine_tests.blood` plays the hostile or unlucky peer: it hands a node messages from a peer that has a session but
  no right to say them, and looks at time, paths and tables.
- `core/network/controller_tests.blood` checks admission, addresses, revisions and limits.
- `core/sim/sim_tests.blood` now checks the gateways, loss and duplication by themselves.

Three mutants survive, and no test can or should see them. N01 compares `mac1` with an ordinary comparison: only the
time differs, so it takes a measurement or a review. E13 and E20 each remove one of two safeguards that do the same
job, and the table says which one is left.

The run with aortas and arteries was made while 39 tests with pinned vectors failed because of the change of name, and did
not count those. Eight mutants of `l2` and `netconf` survived it for that reason only. They are caught again.

The run before the last added 32 mutants: 6 for routes, 2 for changes that a controller makes too fast, and the first 24 for `node/`.
E66 survived at first, because the controller repeats its announcement. The test now takes that away, and E65 and E66 were
run again with it. What only an operating system can show is not in here: the labs, `packaging/linux/test.sh`, and by hand
on Windows and macOS.

The run after that added 16: K01 to K11 for TCP, A08 and A09 for the control page, and Q01 to Q03 for the queue behind the
Windows driver. Q02 survived at first, so there is a new test that keeps the pieces of one packet together.

The API for other UIs added 10: C08 to C12 for people who are expected or denied, and A10 to A14 for the two tokens and the second
listener. Only these, and the three whose text had changed (E40, A03, A09), were run then. All are caught.

The token of users and invites added 12: U01 to U12. A08 went away with the page that every node had, and its name is now one for
invites. Only these, and those whose text had changed (A01, A02, A03, A09, A10, A12, A15, A21, A22), were run then. All are caught.
The table above is from before that.

K12 to K16 are for how soon a node uses TCP. Only these, and K04 and K06 beside them, were run then. All are caught.

D01 to D20 are for paths that die, without D07. That one kept the second path of an idle pair alive, and no test could notice: the path in use
expires 15 s after the last look at it, which stops the other as well. D05, D06 and D10 survived at first and have tests of
their own now. E27 to E29 were run again, since their text had moved. All are caught.

I01 to I15 are for more than one way out. I02, I04, I06 and I07 survived at first and have tests of their own now. E51 and E57 were run again, since
their text had moved. All are caught.

VP01 to VP08 are for a VPN that takes all traffic. All are caught.

OH01 to OH10 are for a node's own hearts, IV01 to IV03 for invites without an artery, HM01 to HM09 for a heart with many clients, HL01 to HL05 for what a heart learns, and
AL01 to AL09 for a node that no heart answers. OH10 survived at first, and a test counts the sessions now. OH11 came later, for a machine that was at its
heart in vain a moment ago. E38, E41, E47, E53 and E54 were run again, since their text had moved. All are
caught.

DU01 to DU50 each take one line out of what a node says about its next tick. Only these, and Y06, whose text had changed, were run then.
Nine survive, since another line covers the same moment, and the table says which. They stay in the code so that it follows the ticks one
by one.

Config version 3 added 42: CV01 to CV42 for heads, charters, certificates and what has changed. Only these, and the twelve whose text had changed
(E06, E08 to E12, E40, E66, E70, F01, F02, L07), were run then. All are caught. Two survived at first. Each took away the first of two checks that did the same, so
now there is one. CV43 to CV49 came with the merge, for a network that is off without a heart, for room in the cache of transfers, and for a controller that
still has version 2. Only these, and E06, AL04, CV01, CV24, CV34, CV36 and CV37 beside them, were run then.
All are caught. CV48 survived at first, and the test goes on until the controller refuses us now.

ED01 to ED50 are for who may do what in a network, and until when: the log of changes, network admins, pre-approved invites, owners and expiry dates. Only these, and A08, DU10
and CV49, whose text had changed, were run then. ED29 and ED41 survived at first and have tests now. ED39 survives, since another line covers the same moment. ED44 to ED50
came with handovers and new keys, which have to keep an expiry date. ED45 survived at first and has a test now.

C09 had survived since open networks let people in by a way of their own: its test went only there. It tries the operator's way too now, and J22 is
the same fault in the other way. Only these two were run then, and both are caught.

Rules for groups of machines added 39: KN01 to KN09 for what members know, AN01 to AN15 for answers in a network that closes, and GN01 to GN15 for groups. Only
these, and CV02, CV04, L05 and R01, whose text had changed, were run then. All are caught. GN04 survived at first: the switch was tested for whom a frame may
go to, and not the engine that sends it.

B09, GR10, GR18, KN06, LR05, PS23, V07, WK07 and Y06 broke what was there for older machines, and went with it. KN10 is about tickets since then. OV01 and OV02 are for
what a machine that speaks another version must not get or hold up. Both are caught.

When the engine got parts, 138 mutants got a new text, and 31 of them another file. Each was tried against the test that had caught it before, or against the tests of the file that
it changes, and what slipped through there against all of them. Those that were caught before still are, and those that survive are the ones that did before. D28, D29 and
PQ56 are new: what must stay when we share no network with a peer any more, and what must go with a peer whose answer nobody has used yet. All three are caught.

The 67 HD mutants are for networks that hide their members, and LM01 to LM42 for those with thousands of them. LM08, LM09, LM13, LM14, LM32 and LM40 survived at first and have tests now. C06, DU08, E40,
E67, HD06, HD30, HM03, HM04, HO16, J04, J12, J22 and OF07 were run again, since their text had moved. All are caught.

A full run took seven minutes on ten cores once. With Blood 0.0.24 a single mutant takes two to four minutes, four of them at a time, since each has nearly everything compiled anew. So
name the ones that you want with `--only`. The slow tests run only for mutants the others miss, and the others only for those that the nearest tests miss.

FZ01 to FZ10 each take away a check that bytes from others would get past. FZ03 was caught, but not by the random input that it is about, and FZ06 survived. Both
tests have better input now. All are caught. FZ08 is the expiry date of a config that stopped whoever took the network over: [THREATS.md](THREATS.md#whoever-runs-a-controller).
FZ09 and FZ10 are numbers in files that only the node itself writes.

## What the new tests turned up in the engine

All of these are fixed now.

1. Two peers that opened a session at the same moment sent HELLO to each other without end.
2. The same pair never rekeyed, and ran into the 180 s limit of its session.
3. A probe that went nowhere counted as an answer. That delayed the keepalive, and the other side started a needless
   handshake. The test for mutant E22 found it a second time, after a first repair had missed it.
4. In the first five seconds of the clock, a cookie or an UNREACHABLE did not shorten the wait for a retry.

## Every mutant

E: engine, C: controller, L: switch, R: rules, S: session, N: handshake, W: messages, F: config, P: vessels, M: simulated internet, T: routes,
G: files and programs of other users, A: the local API and text, H: what a network may take,
K: TCP connections, Q: the queue behind the Windows driver.
"(+n)" means that n more tests fail, of all in the directory. For a mutant that was tried since the nearest tests come first, it is n more of those.

| id | file | mutant | first run | now | caught by |
|---|---|---|---|---|---|
| C01 | controller.blood | admit everyone to a closed network | survived | caught | a closed network admits nobody by itself (+5) |
| C02 | controller.blood | assign an address outside the subnet | survived | caught | a chosen address must be a free host of the subnet |
| C03 | controller.blood | assign one address twice | survived | caught | a chosen address must be a free host of the subnet |
| C04 | controller.blood | keep removed members in the signed list | caught | caught | a closed network admits nobody by itself (+4) |
| C05 | controller.blood | give the config to applicants who are not authorized | survived | caught | a change the config format refuses leaves the network as it was (+3) |
| C06 | controller.blood | keep any number of applicants | survived | caught | a network keeps at most 2048 applicants, and a newcomer replaces the one that waited longest (+1) |
| C07 | controller.blood | publish a change under the same revision | caught | caught | a removed applicant is forgotten, and its address is free (+3) |
| E01 | engine.blood | accept frames from non-members | survived | caught | a removed member cannot speak from the seat it had (+2) |
| E02 | engine.blood | keep the seats of removed members | survived | caught | a removed member cannot speak from the seat it had (+1) |
| E03 | line.blood | skip the handshake timestamp check | survived | caught | a replayed handshake gets no answer (+1) |
| E04 | engine.blood | answer handshakes from strangers | survived | caught | a member ignores handshakes from strangers, and a heart answers them (+1) |
| E05 | engine.blood | accept a card for another session key | survived | caught | a card must vouch for the key of the session it comes in |
| E06 | engine.blood | let any peer send NET_STATUS | survived | caught | only the controller says who is in a network |
| E07 | engine.blood | let any peer send what we fetch from the controller | survived | caught | nobody but the controller can feed a config download |
| E08 | engine.blood | put a lower revision in force | survived | caught | a config that needs a newer Vein takes the network down, and no restart brings the older one back (+2) |
| E09 | engine.blood | fetch the revision in force again | survived | caught | a head with another date and nothing else that is new is nothing to fetch |
| E10 | engine.blood | let any peer send NET_HEAD | survived | caught | nobody but the controller can feed a config download |
| E11 | netconf.blood | skip the hash of the certificates | survived | caught | a charter or a rule that says more than we know is not taken for less (+3) |
| E12 | engine.blood | give the member list to anyone who asks | survived | caught | the member list goes to members only |
| E13 | engine.blood | believe UNREACHABLE from any peer | survived | survived | The check of the path refuses it too: no path runs through a peer that is not a heart. |
| E14 | engine.blood | ignore UNREACHABLE | survived | caught | a heart cannot stop a node from using its other hearts (+1) |
| E15 | engine.blood | accept RELAYED from any peer | survived | caught | only a heart may relay, and only to a node that chose it |
| E16 | engine.blood | relay for others without being a heart | survived | caught | only a heart may relay, and only to a node that chose it |
| E17 | engine.blood | take endpoints from peers that share no network | survived | caught | endpoints are traded only with peers of a shared network |
| E18 | engine.blood | probe multicast and loopback addresses | survived | caught | a peer cannot aim our probes at groups, ourselves or the network itself |
| E19 | engine.blood | probe addresses inside our own network | survived | caught | a peer cannot aim our probes at groups, ourselves or the network itself (+1) |
| E20 | engine.blood | never rekey with a member | survived | survived | The timer renews the same session within a tenth of a second. |
| E21 | engine.blood | never rekey with a heart | survived | caught | sessions with members and hearts are renewed before they are 145 seconds old |
| E22 | engine.blood | never send a keepalive | survived | caught | a peer that only listens keeps the session alive |
| E23 | engine.blood | never notice a silent peer | survived | caught | sim.a wall clock that went backwards does not lock a node out (+2) |
| E24 | line.blood | drop what is sent while a handshake runs | caught | caught | only a heart can say a peer is unreachable (+13) |
| E25 | engine.blood | never ask for a cookie under load | survived | caught | a cookie works at once on a machine that has just started (+2) |
| E26 | line.blood | do not retry at once when a cookie arrives | survived | caught | a cookie is used at the endpoint that asked for it (+2) |
| E27 | path.blood | never expire a direct path | caught | caught | a heart answers a client where it last spoke, for 45 seconds |
| E28 | engine.blood | send on a direct path that has expired | survived | caught | a heart answers a client where it last spoke, for 45 seconds |
| E29 | paths.blood | leave a path for one that is no faster | survived | caught | traffic moves to a path only if it is a fifth faster |
| E30 | engine.blood | a heart keeps the first address of a client | survived | caught | a heart follows a client that moves (+4) |
| E31 | engine.blood | never ask again for a lost config chunk | caught | caught | sim.a network forms and carries frames at 20% loss with reordering and duplicates |
| E32 | engine.blood | send unknown unicast to every member, not to bridges | survived | caught | unknown unicast goes to bridges and broadcast to everyone |
| E33 | engine.blood | forward broadcasts from wire to wire | survived | caught | a broadcast from the wire goes to the TAP and nowhere else |
| E34 | engine.blood | keep sessions with peers of a network we left | survived | caught | leaving a network forgets its members |
| E35 | engine.blood | evict members when the peer table is full | survived | caught | a crowd of strangers cannot push out a member or a heart (+3) |
| E36 | engine.blood | open the NAT with probes that travel all the way | - | caught | sim.a Linux gateway without a firewall is punched from a home router (+1) |
| E37 | engine.blood | probe for real at once, without waiting for the peer to open its NAT | - | caught | sim.a Linux gateway without a firewall is punched from a home router (+1) |
| E38 | engine.blood | believe a heart about paths that do not run through it | - | caught | a heart cannot stop a node from using its other hearts (+1) |
| E39 | engine.blood | put no limit on probes to guessed endpoints | - | caught | a list of endpoints does not turn a member into a flood |
| E40 | engine.blood | answer config requests without limit | - | caught | asking for a config from a false address does not flood that address |
| E41 | engine.blood | take a new version of a vessel from a heart that is not in it | - | caught | a heart that is not in an artery cannot change it, however well it is signed |
| E42 | engine.blood | take the first copy of an artery from any of its hearts, not just the seed | - | caught | a heart cannot pass off another node as the seed (+1) |
| E43 | engine.blood | take the first copy of an artery from anyone, if the seed is in it | - | caught | the first copy of an artery counts only from the seed, and only when the seed is in it |
| E44 | engine.blood | believe a vessel with a false signature | - | caught | a heart that sends bad signatures is soon not worth checking (+2) |
| E45 | engine.blood | take an older vessel, or one signed by another key | - | caught | only the promised key changes an artery, whoever sends it |
| E46 | engine.blood | answer VESSELS without limit | - | caught | a flood of VESSELS is answered 300 times, and only by a heart |
| E47 | engine.blood | tell anyone about our arteries, without being a heart | - | caught | a flood of VESSELS is answered 300 times, and only by a heart |
| E48 | engine.blood | serve as a heart when a vessel pairs our session key with another signing key | - | caught | a node is a heart while a vessel lists its own key, and no longer |
| E49 | engine.blood | keep strangers when we are a heart no more | - | caught | a node is a heart while a vessel lists its own key, and no longer |
| E50 | engine.blood | keep a heart that no vessel lists any more | - | caught | a heart that two vessels share stays until the last of them lets go (+3) |
| E51 | engine.blood | never try the second endpoint of a heart | - | caught | a cookie is used at the endpoint that asked for it (+3) |
| E52 | engine.blood | forget which endpoint of a heart answered | - | caught | a heart is not looked for inside our own network (+2) |
| E53 | engine.blood | relay through the farthest heart | - | caught | sim.a node that knows only the aorta grafts an artery by id and seed, and outlives the aorta (+2) |
| E54 | engine.blood | never go back to a nearer heart | - | caught | sim.the nearest heart is used, and used again when it returns |
| E55 | engine.blood | ask a heart to forward what is meant for itself | - | caught | random vessels come and go, and the tables stay whole (+1) |
| E56 | engine.blood | ask for newer vessels only when a session opens | - | caught | sim.an artery gets a new heart and everyone picks it up without being told (+1) |
| E57 | engine.blood | look for a heart inside our own network | - | caught | a heart is not looked for inside our own network |
| E58 | engine.blood | keep cards only while we are a heart | - | caught | a node is a heart while a vessel lists its own key, and no longer |
| E59 | engine.blood | take a cookie to the next endpoint of the heart | - | caught | a cookie is used at the endpoint that asked for it |
| E60 | engine.blood | take whoever has the X25519 key of a listed heart for that heart | - | caught | a vessel cannot rename a heart |
| E61 | engine.blood | check every signature a heart sends | - | caught | a heart that sends bad signatures is soon not worth checking |
| E62 | engine.blood | never notice that a seed has restarted | - | caught | sim.a seed that serves another artery is asked again after it restarts |
| E63 | engine.blood | let another aorta replace the one we have | - | caught | there is one aorta, and at most fifteen arteries |
| E64 | engine.blood | keep paths found before a peer became a heart, or was one | - | caught | random vessels come and go, and the tables stay whole |
| P01 | vessel.blood | open a vessel without checking its signature | - | caught | a vessel survives no truncation, extension or changed byte |
| P02 | vessel.blood | replace a vessel by the same version | - | caught | a vessel is replaced only by a later version that the promised key signed (+1) |
| P03 | vessel.blood | let any key sign the next version | - | caught | a vessel is replaced only by a later version that the promised key signed (+2) |
| P04 | vessel.blood | replace a vessel without checking the signature | - | caught | a vessel is replaced only by a later version that the promised key signed |
| P05 | vessel.blood | replace a vessel by one of another name | - | caught | a vessel is replaced only by a later version that the promised key signed (+1) |
| P06 | vessel.blood | accept one heart twice | - | caught | a signed vessel with one thing wrong is refused, by the reader and by the signer |
| P07 | vessel.blood | accept one endpoint twice | - | caught | a signed vessel with one thing wrong is refused, by the reader and by the signer |
| P08 | vessel.blood | accept hearts at multicast addresses | - | caught | a signed vessel with one thing wrong is refused, by the reader and by the signer (+1) |
| P09 | vessel.blood | accept bytes after the last heart | - | caught | a vessel survives no truncation, extension or changed byte (+1) |
| P10 | vessel.blood | accept version 0, which means none | - | caught | a signed vessel with one thing wrong is refused, by the reader and by the signer |
| L01 | l2.blood | let members use any source MAC | caught | caught | l2.a switch that forwards from wire to wire is caught (+2) |
| L02 | l2.blood | let a bridge use a member's MAC | caught | caught | l2.members send only from their own MAC |
| L03 | l2.blood | deliver frames meant for someone else | caught | caught | l2.the wire reaches only this node and what it bridges |
| L04 | l2.blood | do not limit broadcasts from the wire | caught | caught | l2.broadcast is limited to 1000 a second after a burst of 2000 |
| L05 | l2.blood | skip the rules on frames from the wire | caught | caught | l2.a dropped frame teaches nothing |
| L06 | l2.blood | never forget a MAC behind a bridge | caught | caught | l2.one bridge cannot fill the table for the others (+1) |
| L07 | l2.blood | answer ARP for our own address | caught | caught | l2.ARP requests for members are answered (+1) |
| L90 | l2.blood | let a member speak for another member's address | - | caught | l2.a member cannot answer for another member's address (+4) |
| F01 | netconf.blood | skip the controller's signature | caught | caught | a config signature cannot come from another context (+3) |
| F02 | netconf.blood | let any controller sign for a network | caught | caught | only the controller named in the network id can sign |
| F03 | netconf.blood | accept two members with one MAC | caught | caught | a change the config format refuses leaves the network as it was (+2) |
| F04 | netconf.blood | accept a member address outside the subnet | caught | caught | a member IP must be a host address inside the subnet |
| F05 | netconf.blood | accept two spellings of one X25519 key | caught | caught | a member cannot be listed twice under two encodings of one X25519 key (+1) |
| N01 | noise.blood | compare mac1 in variable time | survived | survived | Equivalent: the result is the same and only the time differs, which these tests do not measure. |
| N02 | noise.blood | skip mac1 on an initiation | caught | caught | noise.any flipped bit in an initiation is refused (+1) |
| N03 | noise.blood | a cookie is good from any port | caught | caught | noise.a cookie is only good from the address it was sent to (+1) |
| N04 | noise.blood | accept a cookie reply twice | caught | caught | noise.a cookie reply must answer the last message, and only once |
| N05 | noise.blood | leave the chaining key in a wiped handshake | caught | caught | noise.a finished handshake cannot be used again (+1) |
| N06 | noise.blood | the cookie secret never changes | caught | caught | noise.cookies expire on both sides after 120 seconds |
| R01 | rules.blood | let through packets that hide a field a rule names | caught | caught | l2.IPv6 extension headers are walked (+2) |
| R02 | rules.blood | match syn on SYN+ACK too | caught | caught | l2.matching agrees with a plain reading of the packet (+1) |
| R03 | rules.blood | leave out the last port of a range | caught | caught | l2.IPv6 extension headers are walked (+4) |
| R04 | rules.blood | match an IPv4 range on a mapped IPv6 address | caught | caught | l2.address families do not mix |
| S01 | session.blood | mark a replay counter before the tag is checked | caught | caught | session.a packet with any bit changed is refused and leaves no mark (+2) |
| S02 | session.blood | accept replays | caught | caught | everything ever sent, played back from elsewhere, changes nothing (+3) |
| S03 | session.blood | never expire a session by age | caught | caught | session.a session ends at exactly 180 seconds |
| S04 | session.blood | both sides ask to rekey | caught | caught | session.only the initiator asks for a new handshake at 120 seconds |
| S05 | session.blood | a window one counter too wide | caught | caught | session.no order of arrival gets a counter accepted twice (+2) |
| M01 | sim.blood | a symmetric NAT maps like a cone | caught | caught | sim.a Linux gateway without a firewall relays to a symmetric NAT (+10) |
| M02 | sim.blood | a NAT lets in everything | caught | caught | sim.a member that changes networks is direct again soon after its old path dies (+10) |
| M03 | sim.blood | a port-restricted NAT filters by address only | caught | caught | sim.gateways filter as RFC 4787 names them (+2) |
| M04 | sim.blood | an address-restricted NAT filters by port too | caught | caught | sim.address-restricted hosts reach every NAT (+2) |
| M05 | sim.blood | an expired NAT mapping still lets packets in | survived | caught | sim.a gateway forgets a mapping after 60 idle seconds |
| M06 | sim.blood | nothing is ever lost | survived | caught | sim.loss and duplication happen as often as asked |
| M07 | sim.blood | a full cone NAT filters by address | survived | caught | sim.gateways filter as RFC 4787 names them |
| M90 | sim.blood | a stray packet claims nothing on a Linux gateway | - | caught | sim.on a Linux gateway without a firewall, whoever comes first holds the port for thirty seconds |
| W01 | wire.blood | accept padding that is not zero | caught | caught | every single-byte change is refused or canonical (+2) |
| W02 | wire.blood | accept bytes after the last field | caught | caught | every single-byte change is refused or canonical (+2) |
| W04 | wire.blood | accept a vessel of a type that does not exist | - | caught | the reader agrees with an offset model near every length limit (+1) |
| W03 | wire.blood | accept more than 16 endpoints | caught | caught | the reader agrees with an offset model near every length limit (+1) |
| E65 | engine.blood | take every change a controller makes, however fast | - | caught | a controller that never stops changing its network does not keep a member busy |
| E66 | engine.blood | count a change we put off as the last one | - | caught | a member that puts a change off knows that it is not up to date |
| T01 | routes.blood | let a network have the gateways and hearts | - | caught | a network cannot take over the machine's own network (+2) |
| T02 | routes.blood | let a network have a piece of the machine's LAN | - | caught | a network cannot take over the machine's own network (+1) |
| T03 | routes.blood | route the machine's name servers into a network | - | caught | a network answers no names it was not asked to |
| T04 | routes.blood | take a subnet with the machine's name server in it | - | caught | a network answers no names it was not asked to |
| T05 | routes.blood | take a default route that nobody allowed | - | caught | a default route comes as two halves (+5) |
| T06 | routes.blood | take loopback and link-local ranges | - | caught | IPv4 inside an IPv6 range is refused (+4) |
| G01 | guard.blood | trust a program that belongs to somebody else | - | caught | what others may write by mode |
| G02 | guard.blood | trust the sticky bit on a file | - | caught | what others may write by mode |
| G03 | guard.blood | forget that a group may write | - | caught | what others may write by mode |
| G04 | guard.blood | look at the program and not at the directories above it | - | caught | a node whose UDP is lost gets a session over TCP and keeps it (+1) |
| G05 | guard_windows.blood | trust a directory that somebody else made | - | caught | a state directory is ours only if nobody else made it or can open it |
| G06 | guard_windows.blood | take a missing access list for a closed one | - | caught | a state directory is ours only if nobody else made it or can open it |
| G07 | guard_windows.blood | ignore rights we do not know | - | caught | rights are read as numbers and as letters, and unknown ones count as all |
| G08 | guard_windows.blood | ignore who may open the files made in a directory | - | caught | a state directory is ours only if nobody else made it or can open it (+1) |
| G09 | guard_windows.blood | ignore entries with a condition | - | caught | a state directory is ours only if nobody else made it or can open it |
| G10 | state.blood | believe an identity in a directory that everybody can write in | - | caught | a state directory that others could write in is not trusted |
| G11 | tap_linux.blood | run what the user's PATH calls ip | - | caught | tools of the system are found without the PATH and the settings of whoever started us |
| A01 | http.blood | answer a page whose name was made to point here | - | caught | admit wants the token, a local Host and no foreign Origin (+1) |
| A02 | http.blood | answer a web page on this machine | - | caught | admit wants the token, a local Host and no foreign Origin (+1) |
| A03 | http.blood | let in everybody when there is no token | - | caught | admit wants the token, a local Host and no foreign Origin |
| A04 | http.blood | take the last of two headers with one name | - | caught | read_head refuses what is unusual |
| A05 | http.blood | ignore Transfer-Encoding | - | caught | read_head refuses what is unusual |
| A06 | http.blood | take a lone line feed inside a header | - | caught | read_head refuses what is unusual |
| A07 | text.blood | take a domain that looks like an option | - | caught | check_domain takes domains and nothing a tool could take for something else |
| H01 | lan.blood | take a route through one of our networks for the LAN | - | caught | Linux: the subnets, gateways and name servers that are not ours |
| H02 | lan.blood | count every place without a gateway as a subnet of ours | - | caught | Linux: the subnets, gateways and name servers that are not ours (+1) |
| H03 | lan.blood | miss IPv6 subnets when DHCPv6 gave the address | - | caught | Linux: the subnets, gateways and name servers that are not ours |
| H04 | lan.blood | forget the gateways | - | caught | Linux: the subnets, gateways and name servers that are not ours |
| H05 | settings.blood | protect the guess instead of the subnet | - | caught | a subnet the system tells replaces the guess |
| H06 | settings.blood | protect nothing around an address whose subnet is unknown | - | caught | a network cannot take the machine's router, its LAN or a heart (+1) |
| K01 | streams.blood | follow a client to UDP as soon as it tries it | - | caught | sim.a listener gets everything while UDP only gets out, and while it returns |
| K02 | post.blood | tell peers nothing when UDP works again | - | caught | sim.both ends on TCP reach each other, and find each other when UDP is allowed |
| K03 | streams.blood | keep a connection on which the heart is silent | - | caught | sim.a heart that restarts is found again over TCP |
| K04 | streams.blood | stay on UDP when it fails again | - | caught | sim.a relapse right after UDP returned costs four seconds |
| K05 | streams.blood | take an answer over TCP for one over UDP | - | caught | sim.UDP that comes and goes costs little (+9) |
| K06 | streams.blood | connect although one heart answers over UDP | - | caught | sim.a listener gets everything while UDP only gets out, and while it returns (+4) |
| K07 | engine.blood | let a datagram claim to come from a connection | - | caught | sim.nobody outside can name a connection |
| K08 | engine.blood | probe a made-up endpoint a peer names | - | caught | a stream keeps the address that limits are counted by (+1) |
| K09 | engine.blood | count all connections as one address | - | caught | a stream keeps the address that limits are counted by |
| K10 | engine.blood | send to an interface the user wants left alone | - | caught | sim.an interface the user wants left alone carries nothing either way |
| K11 | engine.blood | listen to an interface the user wants left alone | - | caught | sim.an interface the user wants left alone carries nothing either way |
| A08 | invite.blood | take an invite that was cut off | - | caught | an answer with the page allows nothing from outside, and proves the token without saying it |
| A09 | http.blood | let any host name ask | - | caught | admit wants the token, a local Host and no foreign Origin |
| Q01 | fair_queue.blood | drop from the first lane instead of the fattest | - | caught | a warm queue allocates nothing (+1) |
| Q02 | fair_queue.blood | put fragments in lanes by bytes that are not ports | - | caught | the pieces of one packet stay together, whatever they carry where ports would be |
| Q03 | fair_queue.blood | forget the lane of the ports | - | caught | a few small frames do not wait behind many large ones of another conversation (+5) |
| C08 | controller.blood | give away the address kept for someone who is expected | - | caught | someone who was let in before asking is a member at once (+1) |
| C09 | controller.blood | let in a MAC that belongs to someone who is expected | - | caught | nobody gets in under the MAC of someone we expect |
| C10 | controller.blood | let newcomers push out one that is denied | - | caught | one that is denied is told so, keeps its place and does not wait |
| C11 | controller.blood | expect more than a network can hold | - | caught | whom we expect has limits, and one that breaks them changes nothing |
| C12 | controller.blood | forget whom we expect when the config cannot be signed | - | caught | nobody gets in under the MAC of someone we expect |
| A10 | http.blood | let web pages ask at the listener for other machines | - | caught | other machines may use any name, and no web page may ask there |
| A11 | http.blood | take one of two tokens that differ | - | caught | a token comes in either header, and two that differ are refused |
| A12 | api.blood | let the controller token change this machine | - | caught | PUT is POST, and the versions and rights are said |
| A13 | gate.blood | answer every machine that connects | - | caught | the gate waits for its address, and answers no one it does not know |
| A14 | api.blood | forget to save that a member was deleted | - | caught | a machine nobody wants to hear of does not wait, and letting it in clears that |
| A15 | proof.blood | leave the port out of the proof for programs | - | caught | a proof is an HMAC over the port and the nonce, and there is one for each token (+1) |
| A16 | proof.blood | sign whatever somebody sends as a nonce | - | caught | only a nonce of the right form is signed |
| A17 | proof.blood | take the node at another port for the one that was asked | - | caught | check_proof believes whoever knows the token, at the port that was asked (+1) |
| A18 | console_link.blood | believe a proof for ever | - | caught | a proof counts for one second, one place and one token |
| A19 | console_link.blood | give the token to a node that proves nothing | - | caught | proof_trouble says why somebody is not the node |
| A20 | console_link.blood | keep a proof for an address that failed | - | caught | a proof counts for one second, one place and one token |
| C13 | controller.blood | look at one address after the other for a free one | - | caught | a large subnet with routes inside does not make the search long |
| C14 | controller.blood | give out the address of a gateway | - | caught | nobody is given an address that a route or DNS counts on (+2) |
| C15 | controller.blood | take the subnet itself for a route | - | caught | the subnet itself is no route, and a wider one keeps nobody out |
| C16 | controller.blood | let a route take the IPv6 address of someone who is expected | - | caught | no route takes the IPv6 address of someone we expect |
| C17 | controller.blood | expect someone whose IPv6 address a route has | - | caught | no route takes the IPv6 address of someone we expect |
| E67 | engine.blood | tell members of a network that is gone only once | - | caught | a network that is deleted goes down everywhere at once, also on its controller |
| E68 | engine.blood | forget a member before it hears that its network is gone | - | caught | a network that is deleted goes down everywhere at once, also on its controller |
| E69 | engine.blood | stay on our own network when it is gone | - | caught | our own network that is gone does not come back from its file |
| E70 | engine.blood | load our own network again when it is gone | - | caught | our own network that is gone does not come back from its file |
| E71 | engine.blood | ask for a place on our own network only once | - | caught | a controller that was taken off its own list can come back |
| A21 | places.blood | let clients that do not read take every place | - | caught | guests leave eight places to the owner |
| A22 | places.blood | take clients on other machines with the full token for the owner | - | caught | guests leave eight places to the owner (+1) |
| A23 | places.blood | let a guest push out another one that reads | - | caught | whoever has no token makes room first, and the longest wait goes before the others |
| A24 | api.blood | keep the settings of a network that could not be joined | - | caught | joining and leaving change nothing when they cannot be saved |
| A25 | api.blood | forget the settings of a network that could not be left | - | caught | joining and leaving change nothing when they cannot be saved |
| A26 | api.blood | take null for a dns that stays | - | caught | forms that send every field can clear a name and the name servers |
| A27 | api.blood | leave ourselves out when we were forgotten | - | caught | a controller that forgot itself can be let in again |
| A28 | api.blood | count only changes that are signed | - | caught | every change is counted, also one that is not signed |
| A29 | state.blood | refuse to start over what was fine when it was saved | - | caught | one that is expected and cannot get in is among the problems (+1) |
| A30 | text.blood | take a name that nobody can see | - | caught | a machine is let in before it asks (+3) |
| A31 | text.blood | take characters without width in a name | - | caught | a name has something to see and nothing hidden in it |
| J01 | joins.blood | sign a revision for each stranger | - | caught | a hundred joins in ten seconds are a handful of revisions, and everybody gets in (+1) |
| J02 | joins.blood | let one address take every place | - | caught | strangers from one address hold a quarter of the places, and others still get in (+4) |
| J03 | joins.blood | do not count IPv6 by /64 | - | caught | IPv6 counts by /64 and by /56, over UDP and TCP |
| J04 | joins.blood | forget that a small subnet has fewer places | - | caught | nobody uses up the addresses of a small subnet either |
| J05 | joins.blood | take the machine that runs the network for a stranger | - | caught | the machine that runs the network keeps its place, and a stranger that is gone is one to its heart again |
| J06 | joins.blood | drop a stranger whose address is a gateway | - | caught | a stranger that is not heard of loses its place, and whom the operator touched does not |
| J07 | joins.blood | drop strangers from a private network | - | caught | nobody goes from a private network, or when the operator wants them to stay |
| J08 | joins.blood | count time in which the hearts are silent | - | caught | time counts only while we hear somebody, and it is saved once an hour |
| J09 | joins.blood | count time in which nobody was heard | - | caught | a controller that hears nobody waits for ever |
| J10 | joins.blood | believe a place from any heart | - | caught | an older heart does not say, and then all behind it count together |
| J11 | joins.blood | take the place from what a packet says | - | caught | nobody takes places in the name of another address |
| J12 | joins.blood | leave out who could spoil the config for all | - | caught | one who cannot be signed for is refused alone |
| J13 | joins.blood | keep relaying without limit for a stranger that is gone | - | caught | the machine that runs the network keeps its place, and a stranger that is gone is one to its heart again |
| J14 | controller.blood | drop a stranger that the operator has named | - | caught | a stranger that is not heard of loses its place, and whom the operator touched does not (+1) |
| J15 | engine.blood | tell everybody where a client is | - | caught | a heart says where a client is only to the one it writes to |
| J16 | state.blood | take somebody for a member who is in no config yet | - | caught | strangers, when they were heard and where they came from survive a restart |
| J22 | joins.blood | let in a stranger under the MAC of someone who is expected | - | caught | nobody gets in under the MAC of someone we expect |
| DN01 | names.blood | find the first of two members with one name | - | caught | a name that two members have finds neither, and an address always finds its node |
| DN02 | names.blood | give an IPv4 address to a machine that is not in the range | - | caught | a name leads to no IPv4 address while the machine is not in the range of the network |
| DN03 | names.blood | follow a label past its longest | - | caught | a label longer than DNS allows, or a pointer in its place, is no name |
| DN04 | names.blood | answer an answer | - | caught | questions about names never leave the machine, and nobody else is answered |
| DN05 | names.blood | answer for every domain | - | caught | a node answers its own machine about the names of a network |
| DN06 | l2.blood | send a question about names to the bridges | - | caught | questions about names never leave the machine, and nobody else is answered |
| DN07 | l2.blood | let members answer for the name server | - | caught | no member speaks for the name server, not even a bridge |
| DN08 | l2.blood | answer questions about names for others | - | caught | questions about names never leave the machine, and nobody else is answered |
| DN09 | controller.blood | let in a second member with the same name | - | caught | while nodes answer for names, no two members get the same one |
| DN10 | controller.blood | give a member the name of another one | - | caught | while nodes answer for names, no two members get the same one |
| DN11 | controller.blood | expect somebody with the name of a member | - | caught | while nodes answer for names, no two members get the same one |
| DU01 | due.blood | forget that our addresses changed | - | caught | sim.a machine changes its IPv6 address, and the peer finds the new one (+1) |
| DU02 | due.blood | forget an artery that is gone | - | caught | random vessels come and go, and the tables stay whole |
| DU03 | due.blood | forget probes that are out | - | caught | a heart follows a client that moves (+93) |
| DU04 | due.blood | forget whom we look for | - | caught | random vessels come and go, and the tables stay whole (+5) |
| DU05 | due.blood | forget announcements | - | caught | one that was let in before it asked joins a closed network by itself, and one that is denied is told (+4) |
| DU06 | due.blood | forget to say how others see us | - | caught | random vessels come and go, and the tables stay whole (+12) |
| DU07 | due.blood | forget to ask a heart again where a stranger is | - | caught | sim.a node that rests does the same at the same moments as one that does not (+1) |
| DU08 | due.blood | forget the strangers of our networks | - | caught | a broadcast from the wire goes to the TAP and nowhere else (+152) |
| DU09 | due.blood | forget reports | - | caught | sim.a node that rests does the same at the same moments as one that does not |
| DU10 | due.blood | forget to ask controllers | - | caught | a broadcast from the wire goes to the TAP and nowhere else (+144) |
| DU11 | due.blood | forget a handshake under way | - | caught | a member that was away hears that its network is gone when it asks again (+9) |
| DU12 | due.blood | forget messages that wait | - | caught | a peer that one heart cannot reach is tried through the other (+7) |
| DU13 | due.blood | forget a connection | - | survived | the caller runs every tick while it has a connection, and a heart with one is probed every second |
| DU14 | due.blood | forget that UDP is blocked | - | survived | a peer has fallen back only while it has a connection |
| DU15 | due.blood | forget a seed | - | caught | a seed is found by its key and place without any heart (+8) |
| DU16 | due.blood | forget a heart that owes an answer | - | survived | a heart that owes an answer has a handshake or a probe under way |
| DU17 | due.blood | keep a session that is over | - | caught | a bridge that is off is said to be away (+33) |
| DU18 | due.blood | forget a heart without a session | - | caught | a heart that is not in an artery cannot change it, however well it is signed (+5) |
| DU19 | due.blood | keep a stranger for ever | - | caught | a heart forgets a client five minutes after it last heard of it (+4) |
| DU20 | due.blood | forget a peer that never answered our HELLO | - | caught | sim.UDP that is away for three seconds, or loses every tenth packet, is not taken for blocked (+5) |
| DU21 | due.blood | forget to renew a session | - | caught | a member that was away hears that its network is gone when it asks again (+27) |
| DU22 | due.blood | renew only the sessions we began | - | caught | random vessels come and go, and the tables stay whole (+1) |
| DU23 | due.blood | forget frames without an answer | - | caught | sim.a node that rests does the same at the same moments as one that does not |
| DU24 | due.blood | forget requests without an answer | - | caught | sim.UDP that is away for three seconds, or loses every tenth packet, is not taken for blocked (+3) |
| DU25 | due.blood | forget keepalives | - | caught | a peer that only listens keeps the session alive (+2) |
| DU26 | due.blood | forget to tell a heart our vessels at once | - | survived | whatever has a heart hear our vessels again has it probed again too |
| DU27 | due.blood | forget to probe a heart at once | - | survived | what sets this back sets back the others too, and otherwise 0 is long ago, except in the first 20 seconds of a machine |
| DU28 | due.blood | forget to ask for newer vessels | - | caught | sim.a node that rests does the same at the same moments as one that does not (+4) |
| DU29 | due.blood | forget to probe a heart | - | caught | a broadcast from the wire goes to the TAP and nowhere else (+112) |
| DU30 | due.blood | forget that a silent heart is dead | - | survived | a silent heart is probed every second long before that, and a probe that is out is due |
| DU31 | due.blood | forget the other place of a heart at first | - | survived | what sets this back has the heart probed again too |
| DU32 | due.blood | forget the other place of a heart | - | caught | a controller remembers when and where it last heard a member ask (+96) |
| DU33 | due.blood | forget to punch | - | caught | sim.a node that rests does the same at the same moments as one that does not (+3) |
| DU34 | due.blood | forget a path in doubt | - | survived | a path in doubt has a probe out |
| DU35 | due.blood | forget a path that is dead | - | survived | the time at which it ended has passed, so it is due all the same |
| DU36 | due.blood | forget that a path ends | - | caught | sim.IPv4 stops, and everything over IPv6 goes on (+7) |
| DU37 | due.blood | forget to probe a path | - | caught | a change is told once, to at most 16 members, and a network in which nothing changes says nothing of this (+154) |
| DU38 | due.blood | forget the hourly save | - | caught | sim.a node that rests does the same at the same moments as one that does not |
| DU39 | due.blood | forget strangers that wait for a revision | - | caught | a broadcast from the wire goes to the TAP and nowhere else (+126) |
| DU40 | due.blood | forget a network that wants to be asked for | - | caught | sim.nor does the time since the machine was switched on make a difference |
| DU41 | due.blood | forget a config that is arriving | - | caught | sim.a node that rests does the same at the same moments as one that does not (+1) |
| DU42 | due.blood | forget to ask ourselves | - | caught | sim.nor does the time since the machine was switched on make a difference |
| DU43 | due.blood | forget that frames had no answer yet | - | caught | a sender notices within twenty seconds that the other side forgot the session (+24) |
| DU44 | due.blood | forget the second path | - | caught | sim.a LAN is found again although the path that worked last went over a card whose internet is gone (+20) |
| DU45 | due.blood | forget a machine that is to be woken | - | caught | sim.a machine that was to be woken is forgotten in time, also by a node that has nothing else to do |
| DU46 | due.blood | forget the other ways out | - | caught | sim.a card for emergencies carries nothing until everything else is dead, and rests again after (+6) |
| DU47 | due.blood | forget that a heart had to pass something on | - | caught | a broadcast from the wire goes to the TAP and nowhere else (+149) |
| DU48 | due.blood | forget to call the members when no heart answers | - | caught | a seed is found by its key and place without any heart (+1) |
| DU49 | due.blood | forget to forget places | - | caught | a broadcast from the wire goes to the TAP and nowhere else (+173) |
| DU50 | due.blood | forget to move to our own heart | - | caught | sim.a pair with nothing else to do moves to its own heart at the same moment |
| DU51 | due.blood | forget to tell again which groups we listen to | - | caught | sim.a node that rests does the same at the same moments as one that does not |
| DU52 | due.blood | forget the memory for pieces | - | caught | sim.a node that rests does the same at the same moments as one that does not (+1) |
| B01 | parts.blood | keep the pieces of any number of peers | - | caught | any number of peers that send only half of each frame fill three megabytes and stop nobody |
| B02 | parts.blood | let a piece wait for ever | - | caught | two pieces that do not belong together make no frame |
| B03 | parts.blood | put pieces of two sessions together | - | caught | two pieces that do not belong together make no frame |
| B04 | parts.blood | put pieces of frames of two sizes together | - | caught | two pieces that do not belong together make no frame |
| B05 | parts.blood | let a late piece push out one of a later frame | - | caught | the pieces of sixteen frames may come mixed up, and a late one pushes out none of a later frame |
| B06 | parts.blood | never give the memory back | - | caught | a member that sends half of every frame does not hold up the frames of others (+1) |
| B07 | parts.blood | take the place of the peer that sent last | - | caught | any number of peers that send only half of each frame fill three megabytes and stop nobody |
| B08 | engine.blood | keep pieces from who is not a member | - | caught | pieces from who is not a member are not kept |
| B10 | engine.blood | send waiting pieces to a member that was revoked | - | caught | a long frame waits for a session as others do, but not for one that is revoked meanwhile |
| B11 | wire.blood | take a piece of any length | - | caught | a piece has exactly its half of the frame (+2) |
| B12 | engine.blood | say nothing of frames that were too long | - | caught | a member with an older Vein gets no pieces, the others do, and the sender knows |
| B13 | settings.blood | leave the interface of a bridge at the MTU of the network | - | caught | the interface of a machine that bridges takes the frames of a LAN, and that of others has the MTU of the network |
| B14 | engine.blood | do not miss an answer to a long frame | - | caught | a pair that only sends long frames leaves a dead path as fast as one that sends short ones |
| B15 | engine.blood | do not take a long frame for a sign of life of its path | - | caught | a pair that only sends long frames leaves a dead path as fast as one that sends short ones |
| B16 | engine.blood | keep the pieces of a peer that is forgotten | - | caught | pieces find each other also in a session far down a large table, and go with the peer |
| GR01 | engine.blood | send multicast to everybody | - | caught | 64 groups are named, and with one more a member gets everything (+11) |
| GR02 | engine.blood | send a bridge only what it asks for | - | caught | a bridge gets everything, whatever it says |
| GR03 | engine.blood | believe for ever what a member said | - | caught | a member counts as listening again when it has no session in which it could say so (+2) |
| GR04 | groups.blood | send nothing to a member that never said | - | caught | 64 groups are named, and with one more a member gets everything (+11) |
| GR05 | groups.blood | let old news undo what is new | - | caught | old news that comes late does not undo what is new |
| GR06 | groups.blood | tell each thing once, heard or not | - | caught | news that gets lost is told again, and news that was heard is not |
| GR07 | groups.blood | go on telling what was heard | - | caught | a member counts as listening again when it has no session in which it could say so (+3) |
| GR08 | groups.blood | take back a group at once | - | caught | a program that joins and leaves without end causes one message and not one each time (+1) |
| GR09 | groups.blood | leave out the groups above the most that a message holds | - | caught | 64 groups are named, and with one more a member gets everything (+1) |
| GR11 | engine.blood | mix up what members said when the list changes | - | caught | what members said goes with them when the list of members changes |
| GR12 | engine.blood | do not count copies | - | caught | each copy counts in the limit, also those of a frame for a machine that nobody knows |
| GR13 | l2.blood | let copies pass without a limit | - | caught | each copy counts in the limit, also those of a frame for a machine that nobody knows (+1) |
| GR14 | wire.blood | take addresses of machines for groups | - | caught | groups are at most 64, in rising order, and nothing but groups |
| GR15 | listening.blood | leave out frames for who watches an interface on Linux | - | caught | the groups of an interface on Linux are read from the table of the kernel |
| GR16 | listening.blood | say the groups of all interfaces of macOS | - | caught | the groups of an interface on macOS are read from the table of the kernel (+1) |
| GR17 | listening.blood | leave out frames for who watches an adapter of Windows | - | caught | the groups of an adapter on Windows are six bytes each, unless it takes everything |
| GR19 | engine.blood | tell others of a group only at the next tick | - | caught | whoever joins a group gets the very next frame, and whoever leaves it all of a minute more |
| GR20 | listening.blood | take every frame of IPv6 for a report | - | caught | a report of our own system that it joined a group is known by its kind alone |
| GR21 | engine.blood | let an answer in a group miss whoever has just asked there | - | caught | whoever asks in a group is answered there before it could say that it has joined |
| GR22 | groups.blood | take whoever once asked in a group for a listener for ever | - | caught | whoever asks in a group is answered there before it could say that it has joined |
| GR23 | groups.blood | forget the group that was asked in last | - | caught | the last four groups that a member has asked in count, and one that is asked in again stays |
| CV01 | netconf.blood | skip the hash of the charter | - | caught | a downloaded config must be the one that was announced (+3) |
| CV02 | netconf.blood | ignore a field of the charter that must be known | - | caught | a charter or a rule that says more than we know is not taken for less (+1) |
| CV03 | netconf.blood | take a member whose certificate has a field that must be known | - | caught | a config that needs a newer Vein takes the network down, and no restart brings the older one back (+3) |
| CV04 | netconf.blood | ignore an unknown condition of a rule | - | caught | a charter or a rule that says more than we know is not taken for less (+3) |
| CV05 | netconf.blood | take a certificate whose address is not that of its keys | - | caught | a head does not save truncated, extended or misread pieces (+3) |
| CV06 | netconf.blood | take the pieces of another network | - | caught | a head does not save truncated, extended or misread pieces (+3) |
| CV07 | netconf.blood | take entries in any order | - | caught | one fault anywhere in the pieces of a config is enough to refuse it |
| CV08 | engine.blood | wait for the pieces of a config as if nobody had to answer | - | caught | a member that asks for pieces notices within seconds that nobody answers |
| CV09 | netconf.blood | forget the addresses of members we cannot read | - | caught | a member with a certificate that we do not understand is kept apart, with its addresses |
| CV10 | netconf.blood | give every piece a new date | - | caught | a new name for one of 1000 members costs each of them less than 1 KB (+3) |
| CV11 | netconf.blood | keep an old piece that says something else | - | caught | a chosen address must be a free host of the subnet (+8) |
| CV12 | ledger.blood | forget that the charter changed | - | caught | after any changes, whoever fetches what is new ends where whoever fetches everything does (+2) |
| CV13 | ledger.blood | claim to know what came before when we do not | - | caught | a controller remembers the last 1024 changes, and whole revisions of them (+1) |
| CV14 | ledger.blood | drop half a revision from what is remembered | - | caught | a controller remembers the last 1024 changes, and whole revisions of them |
| CV15 | ledger.blood | send the changes of one revision less | - | caught | a transfer goes on when the controller forgets what led to it (+3) |
| CV16 | ledger.blood | keep every transfer | - | caught | a controller remembers the last 1024 changes, and whole revisions of them (+2) |
| CV17 | ledger.blood | serve a present config under any revision | - | caught | a revision that is gone is not handed out, and one that somebody is halfway through is (+1) |
| CV18 | engine.blood | let a head count that we have not asked for after a refusal | - | caught | a refusal in the middle of a fetch stays a refusal, until the controller answers a new question (+1) |
| CV19 | engine.blood | take another config under the revision in force | - | caught | after a refusal the same revision may come back, and another one under its number may not |
| CV20 | engine.blood | take another config under the revision we are fetching | - | caught | two configs under one revision: the first stays, and the node says so once |
| CV21 | engine.blood | let an older head replace a fetch | - | caught | an older head changes nothing, neither what is in force nor what is on its way |
| CV22 | engine.blood | drop a fetch for every newer head | - | caught | what is still arriving is finished before a newer head counts, and what has stopped makes room |
| CV23 | engine.blood | report a torn config every time | - | caught | two configs under one revision: the first stays, and the node says so once |
| CV24 | engine.blood | stay on a network whose settings we do not understand | - | caught | a config that needs a newer Vein takes the network down, and no restart brings the older one back |
| CV25 | engine.blood | do not save a config that is too new for us | - | caught | a config that needs a newer Vein takes the network down, and no restart brings the older one back |
| CV26 | engine.blood | go on when our own certificate says more than we know | - | caught | a config that needs a newer Vein takes the network down, and no restart brings the older one back |
| CV27 | engine.blood | give up when the pieces do not fit | - | caught | a member whose config is not what the controller thinks gets everything in the end |
| CV28 | engine.blood | let any peer send NET_PART | - | caught | nobody but the controller can feed a config download |
| CV29 | l2.blood | send frames to a member that we cannot read | - | caught | a member that we do not understand is left alone, and nobody else gets its addresses |
| CV30 | l2.blood | answer ARP for a member that we cannot read | - | caught | a member that we do not understand is left alone, and nobody else gets its addresses |
| CV31 | l2.blood | let others use the IPv4 address of a member that we cannot read | - | caught | nobody can speak for the IPv4 or IPv6 address of a member that we do not understand |
| CV33 | engine.blood | forget what a member saved from version 2 | - | caught | a member goes on with what it saved from version 2, until the controller has something newer |
| CV34 | ledger.blood | let a member push out what others are halfway through | - | caught | no member can push out what another one is halfway through (+1) |
| CV35 | ledger.blood | take pieces for the right ones whatever somebody has | - | caught | a broadcast from the wire goes to the TAP and nowhere else (+68) |
| CV36 | engine.blood | let approvals wait for the next question | - | caught | a handover cannot give a peer another signing key than the one in its own card (+88) |
| CV37 | ledger.blood | take what several members fetch for the property of the first | - | caught | what several members fetch does not go because the one who asked first asks for more |
| CV38 | ledger.blood | leave a member stuck that wanted what is new and gets everything | - | caught | a controller that restarts in the middle of a fetch, and has less to send then, does not leave the member stuck |
| CV39 | engine.blood | check every head that a controller sends | - | caught | a controller cannot keep a member busy with heads to check |
| CV40 | engine.blood | trust the size in a chunk that does not fit | - | caught | a chunk that does not fit does not spoil the fetch, and one that spoils it does not do so for good |
| CV41 | engine.blood | go on for ever with a fetch that a wrong chunk has spoilt | - | caught | a chunk that does not fit does not spoil the fetch, and one that spoils it does not do so for good |
| CV42 | netconf.blood | judge the values of a charter that needs a newer Vein | - | caught | whatever else is wrong or new in a charter, one that needs a newer Vein says so (+5) |
| CV43 | engine.blood | forget where the controller is that has the config we can read | - | caught | a network that is off until Vein is updated comes back without a heart, also after a restart |
| CV44 | alone.blood | do not save where the controller is that has the config we can read | - | caught | a network that is off until Vein is updated comes back without a heart, also after a restart |
| CV45 | alone.blood | do not take back where the controller is that has the config we can read | - | caught | a network that is off until Vein is updated comes back without a heart, also after a restart |
| CV46 | ledger.blood | do not count the transfer that wants room | - | caught | whoever asks for one more makes room for it, and not another one who fetches as much |
| CV47 | engine.blood | take it for no answer when the controller says that nothing is new | - | caught | a controller that still has version 2 is asked once a minute, and not all the time |
| CV48 | engine.blood | remember a controller that has revoked us | survived | caught | a network that is off until Vein is updated comes back without a heart, also after a restart |
| CV49 | engine.blood | wait for a heart to say who the controller is that has the config we can read | - | caught | a network that is off until Vein is updated comes back without a heart, also after a restart |
| LR01 | links.blood | report although the network does not ask | - | caught | nobody says anything unless the config asks, and one that refuses says nothing then either |
| LR02 | links.blood | report although the owner refuses | - | caught | a pair sends no more because of it: one packet a minute goes to the controller, and none to each other (+2) |
| LR03 | links.blood | name those we talked to long ago | - | caught | a pair sends no more because of it: one packet a minute goes to the controller, and none to each other (+1) |
| LR04 | links.blood | send all reports at the same moment | survived | caught | a member of a large network waits for its turn, also when the controller was away |
| LR06 | links.blood | hear one that is not a member, or a network that does not ask | - | caught | a member speaks only for itself, about members, once about each, and only so often |
| LR07 | links.blood | take a report as often as one comes | - | caught | a member speaks only for itself, about members, once about each, and only so often |
| LR08 | links.blood | keep each report beside the one before | - | caught | a member speaks only for itself, about members, once about each, and only so often (+6) |
| LR09 | links.blood | keep what is said about somebody who is no member | - | caught | a member speaks only for itself, about members, once about each, and only so often |
| LR10 | links.blood | count somebody twice who is named twice | - | caught | a member speaks only for itself, about members, once about each, and only so often |
| LR11 | links.blood | believe an old report for ever | - | caught | the two ends may disagree, an old answer goes, and so does one of whoever is revoked |
| LR12 | controller.blood | keep what somebody said who is revoked | - | caught | the two ends may disagree, an old answer goes, and so does one of whoever is revoked |
| LR13 | links.blood | keep what was said when the network does not ask any more | - | caught | a member speaks only for itself, about members, once about each, and only so often (+1) |
| LR14 | links.blood | read more links than one report may have | - | caught | every reason comes out as it went in, and what a later version may say is read for what we know |
| LR15 | links.blood | believe that more was lost than was sent | - | caught | every reason comes out as it went in, and what a later version may say is read for what we know |
| LR16 | engine.blood | count the quick questions after a lost one too | - | caught | what is lost on a direct path shows, and a short trouble does not count many times |
| LR17 | path.blood | never count a question as lost | - | caught | what is lost on a direct path shows, and a short trouble does not count many times |
| LR18 | links.blood | name those that do not answer first | - | caught | when they do not all fit, those that need a heart are named, and those that do not answer are left out |
| LR19 | netconf.blood | turn the network off for whoever does not know that it asks | - | caught | a pair sends no more because of it: one packet a minute goes to the controller, and none to each other (+9) |
| LR20 | conf.blood | tell whom we talk to though nothing may be reported | - | caught | controllers hear nothing unasked if the owner says so, or may have said so |
| LR21 | reach.blood | call it an answer of both when they differ | - | caught | pairs with a trouble come first, and where the two ends differ it shows what each says |
| LR22 | reach.blood | complain that a machine which is off does not answer | - | caught | pairs with a trouble come first, and where the two ends differ it shows what each says |
| LR23 | engine.blood | name whoever we talk to on another network | - | caught | what two members do on another network of theirs stays there |
| LR24 | due.blood | sleep through the time to report how others are reached | - | caught | a pair sends no more because of it: one packet a minute goes to the controller, and none to each other (+4) |
| RW01 | udp.blood | send rows to a Linux that damages them | - | caught | versions of Linux that damage rows get none |
| RW02 | udp.blood | take 7.1.4 for a good one | - | caught | versions of Linux that damage rows get none |
| RW03 | udp.blood | send rows to a system that nobody knows | - | caught | versions of Linux that damage rows get none |
| RW04 | conf.blood | send rows although the file says no | - | caught | the file decides about rows of datagrams, and without it the version of Linux |
| ED01 | console_desk.blood | do not tell the node who is signed in | - | caught | a network admin changes the networks assigned to them, and hears nothing of others (+2) |
| ED02 | changes.blood | take a header for a name, whatever is in it | - | caught | the header that says who asks is one of three things, or refused |
| ED03 | changes.blood | let who changes one network a lot push out the changes of others | - | caught | the log is limited, and who changes one network a lot pushes out nothing about others |
| ED04 | changes.blood | show the changes of other networks | - | caught | the log is limited, and who changes one network a lot pushes out nothing about others |
| ED05 | changes.blood | show what a deleted network with the same ID had | - | caught | an ID that is given out again starts with an empty log |
| ED06 | console_desk.blood | show the log of users to viewers | - | caught | a network admin changes the networks assigned to them, and hears nothing of others (+1) |
| ED07 | console_rights.blood | let an admin of one network ask about all | - | caught | an admin of one network asks about that one, and everything else is refused (+1) |
| ED08 | console_rights.blood | let an admin of one network delete it | - | caught | an admin of one network asks about that one, and everything else is refused (+1) |
| ED09 | console_rights.blood | open what a later node adds below a network | - | caught | an admin of one network asks about that one, and everything else is refused |
| ED10 | console_rights.blood | show the names of all networks to the admin of one | - | caught | a network admin changes the networks assigned to them, and hears nothing of others (+1) |
| ED11 | console_desk.blood | show the whole status to a network admin | - | caught | a network admin changes the networks assigned to them, and hears nothing of others |
| ED12 | console_desk.blood | let a session go on after the expiry date | - | caught | after an expiry date nobody gets in, and a session ends at that moment |
| ED13 | console_desk.blood | let somebody in after the expiry date | - | caught | after an expiry date nobody gets in, and a session ends at that moment |
| ED14 | console_desk.blood | let users choose their own networks and expiry date | - | caught | a network admin changes the networks assigned to them, and hears nothing of others |
| ED15 | console_users.blood | let the last admin have an expiry date | - | caught | after an expiry date nobody gets in, and a session ends at that moment |
| ED16 | console_users.blood | give the networks back with the role | - | caught | a network admin changes the networks assigned to them, and hears nothing of others |
| ED17 | api.blood | give out the ID of a deleted network again | - | caught | the ID of a deleted network is not given out again, also after a restart |
| ED18 | tickets.blood | let a ticket for one machine work twice | - | caught | a machine with a ticket is in by itself, and of two that come at the same moment only one (+2) |
| ED19 | tickets.blood | let a ticket undo that the operator revoked a machine | - | caught | a ticket undoes no decision of the operator, and none is lost on who does not need it (+1) |
| ED20 | tickets.blood | take a ticket after its end | - | caught | a ticket for an hour lets in all who come until then, and nobody after |
| ED21 | tickets.blood | take a ticket of another network | - | caught | a ticket for an hour lets in all who come until then, and nobody after (+1) |
| ED22 | tickets.blood | show the ticket to whoever is asked | - | caught | a ticket is for the controller of its network, and nobody else is shown it |
| ED23 | tickets.blood | let one peer guess without end | - | caught | who guesses gets five tries, and then one in ten seconds, and keeps nobody else out |
| ED24 | tickets.blood | spend the ticket of a machine that finds no address | - | caught | a ticket undoes no decision of the operator, and none is lost on who does not need it |
| ED25 | tickets.blood | burn the ticket of a machine that is in already | - | caught | a ticket undoes no decision of the operator, and none is lost on who does not need it |
| ED26 | invite.blood | write the secret of a used invite down | - | caught | an invite with a ticket says that it is a secret, and is read back |
| ED27 | tickets.blood | keep a ticket that is of no use any more | - | caught | a machine with a ticket is in by itself, and of two that come at the same moment only one (+3) |
| ED28 | tickets.blood | believe anybody who says that the ticket is gone | - | caught | a ticket is for the controller of its network, and nobody else is shown it |
| ED29 | controller.blood | forget the owner of a machine that was let in ahead | - | caught | someone who was let in before asking is a member at once |
| ED30 | controller.blood | let a newcomer push out one that has only an owner | - | caught | one that is denied is told so, keeps its place and does not wait |
| ED31 | ends.blood | revoke a member a second after its end | - | caught | a date has to be ahead, and one that cannot be signed changes nothing (+2) |
| ED32 | ends.blood | go by the own clock while the controller answers | - | caught | a wrong clock revokes nobody while the controller answers |
| ED33 | ends.blood | stop with a member at its end, whatever the clock is worth | - | caught | without the controller all stop with a member an hour after its end, and it stops with them |
| ED34 | ends.blood | give away the addresses of a member whose time is over | - | caught | without the controller all stop with a member an hour after its end, and it stops with them |
| ED35 | controller.blood | let somebody in again whose end has come | - | caught | nobody comes back by itself after its end, by an open network or with an invite (+1) |
| ED36 | controller.blood | let in one that is expected after its end | - | caught | a machine that is only expected can have an end too, and never comes in after it |
| ED37 | controller.blood | forget the end of a machine that was let in ahead | - | caught | a machine that is only expected can have an end too, and never comes in after it |
| ED38 | controller.blood | let an open network take in one that waited with an end | - | caught | nobody comes back by itself after its end, by an open network or with an invite |
| ED39 | due.blood | sleep past the end of a member | - | survived | a member whose controller does not answer never rests: a question or a handshake is under way |
| ED40 | netconf.blood | take an expiry date of nothing | - | caught | an expiry date is written as another program writes it, and one of another form or of nothing is refused |
| ED41 | engine.blood | stay off when the controller answers again | - | caught | a member whose time was over finds its controller again without a heart, also after a restart |
| ED42 | state.blood | forget expiry dates over a restart | - | caught | a member gets an expiry date, which the log names, and is out when it comes |
| ED43 | known.blood | tell nobody that older members lose sight of one with an expiry date | - | caught | members with a Vein from before expiry dates lose the one who has it, and that is said before (+2) |
| ED44 | spare.blood | lose the expiry dates with a handover | - | caught | a new controller signs all that the config said, whatever a charter or a certificate can say (+1) |
| ED45 | spare.blood | let in again whose time is over with a handover | - | caught | a new controller signs all that the config said, whatever a charter or a certificate can say |
| ED46 | handover.blood | refuse to take over once the time of a member has come | - | caught | whoever takes over a network has its expiry dates, and those whose time came meanwhile are out with their address |
| ED47 | ends.blood | take what the old controller signed for a config of the new one | - | caught | an expiry date counts also while the new controller has not said anything yet |
| ED48 | replace.blood | give a new key more time than the old one had | - | caught | a new key gives nobody more time than the old one had |
| ED49 | replace.blood | forget the expiry date with a new key | - | caught | a machine that asks gets all that the old key had, and the old one is out, in one revision |
| ED50 | replace.blood | forget the expiry date of the old key | - | caught | a machine that has not asked yet is in as soon as it does, and the old one is out before that (+1) |
| OV01 | passing.blood | tell and ask members that speak another version | - | caught | a member that speaks another version is not among those that are told or asked |
| OV02 | reports.blood | stay awake for a controller that speaks another version | - | caught | whoever has a route to report rests while its controller speaks another version |
