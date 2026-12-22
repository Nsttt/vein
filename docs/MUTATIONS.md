# Can the tests fail?

`tools/mutate.py` breaks `core/` in one small way at a time, runs `blood check`, then all tests of `core/` with
`--release`, and records whether a test noticed. The mutants are chosen by hand and listed in `tools/mutants.py`.

    tools/mutate.py                     # all of them, about two minutes on ten cores
    tools/mutate.py --only E01,S03

It works on copies in a temporary directory, at most four side by side. Each copy must first pass unchanged. A mutant
whose text no longer occurs exactly once in its file stops the run, so the list cannot go stale unnoticed. The exit
status is 0 when the only survivors are the ones marked equivalent.

## Result

| run | tests | mutants | caught | survived | did not compile |
|---|---|---|---|---|---|
| before | 150 | 79 | 38 | 41 | 0 |
| now | 186 | 79 | 78 | 1 | 0 |

The suspicion was right. The modules with their own tests (`l2`, `rules`, `session`, `noise`, `wire`, `netconf`) caught
every mutant except N01. The engine was only tested through the simulator with honest nodes, and missed 32 of 35. The
controller had no tests and missed 5 of 7, and three faults in the simulated internet went unseen.

- `core/engine_tests.blood` plays the hostile or unlucky peer: it hands a node messages from a peer that has a session but
  no right to say them, and looks at time, paths and tables.
- `core/controller_tests.blood` checks admission, addresses, revisions and limits.
- `core/sim_tests.blood` now checks the gateways, loss and duplication by themselves.

The one survivor is equivalent. N01 compares `mac1` with an ordinary comparison. The result is the same and only the
time differs, so it takes a timing measurement or a review to see it, not a test.

## What the new tests turned up in the engine

None of these is fixed here.

1. **Two peers that open a session at the same moment send HELLO to each other without end.** Each ends up using the
   session the other one opened. A HELLO is answered unless `initiator` is set on the current session, and now it is set
   on neither side, so every answer is answered. In the simulator that is one HELLO each way per round trip, 24144
   bytes from one side in ten otherwise idle seconds at 120 ms. On a LAN the round trip is much shorter, and every HELLO costs
   an Ed25519 signature and a verification. Deciding by the session the HELLO *arrived* on, not by the current one,
   stopped it in a trial.
2. **The same pair never rekeys.** `wants_rekey` also needs `initiator`, so the session runs into its 180 s limit and
   frames then wait for a handshake. In 200 simulated seconds nothing was lost, but the slowest frame took 120 ms, not 40.
3. **A probe that goes nowhere counts as an answer.** `note_sent` clears `owed` for hole-punching probes too, which delays
   the keepalive past the 15 s after which the other side starts a needless handshake.
4. **`pending_sent = 0` means "retry now" only once the clock is past about 5.3 s.** Before that, a cookie or an UNREACHABLE
   does not shorten the wait.

To see the first one, let both members of a lab call `send_frame` before the next `run`, wait ten seconds, and compare
`tx_bytes` ten seconds apart. `settled_lab` in `core/engine_tests.blood` avoids it by letting one side speak first.

## Every mutant

E: engine, C: controller, L: switch, R: rules, S: session, N: handshake, W: messages, F: config, M: simulated internet.
"(+n)" means that n more tests fail.

| id | file | mutant | first run | now | caught by |
|---|---|---|---|---|---|
| E01 | engine.blood | accept frames from non-members | survived | caught | a removed member cannot speak from the seat it had (+1) |
| E02 | engine.blood | keep the seats of removed members | survived | caught | a removed member cannot speak from the seat it had |
| E03 | engine.blood | skip the handshake timestamp check | survived | caught | a replayed handshake gets no answer |
| E04 | engine.blood | answer handshakes from strangers | survived | caught | a member ignores handshakes from strangers, and a root answers them |
| E05 | engine.blood | accept a card for another session key | survived | caught | a card must vouch for the key of the session it comes in |
| E06 | engine.blood | let any peer send NET_STATUS | survived | caught | only the controller says who is in a network |
| E07 | engine.blood | let any peer send NET_CHUNK | survived | caught | nobody but the controller can feed a config download |
| E08 | engine.blood | accept a lower revision | survived | caught | an old config cannot replace a newer one |
| E09 | engine.blood | fetch a revision we already have | survived | caught | the revision in force is not fetched again |
| E10 | engine.blood | accept the config of another network by the same controller | survived | caught | a downloaded config must be the one that was announced |
| E11 | engine.blood | skip the config hash | survived | caught | a downloaded config must be the one that was announced |
| E12 | engine.blood | give the member list to anyone who asks | survived | caught | the member list goes to members only |
| E13 | engine.blood | believe UNREACHABLE from any peer | survived | caught | only a root can say a peer is unreachable |
| E14 | engine.blood | ignore UNREACHABLE | survived | caught | a peer that one root cannot reach is tried through the other |
| E15 | engine.blood | accept RELAYED from any peer | survived | caught | only a root may relay, and only to a node that chose it |
| E16 | engine.blood | relay for others without being a root | survived | caught | only a root may relay, and only to a node that chose it |
| E17 | engine.blood | take endpoints from peers that share no network | survived | caught | endpoints are traded only with peers of a shared network |
| E18 | engine.blood | probe multicast and loopback addresses | survived | caught | a peer cannot aim our probes at groups, ourselves or the network itself |
| E19 | engine.blood | probe addresses inside our own network | survived | caught | a peer cannot aim our probes at groups, ourselves or the network itself |
| E20 | engine.blood | never rekey with a member | survived | caught | sessions with members and roots are renewed before they are 145 seconds old |
| E21 | engine.blood | never rekey with a root | survived | caught | sessions with members and roots are renewed before they are 145 seconds old |
| E22 | engine.blood | never send a keepalive | survived | caught | a listener keeps a relayed session alive by answering now and then |
| E23 | engine.blood | never notice a silent peer | survived | caught | a sender notices within twenty seconds that the other side forgot the session |
| E24 | engine.blood | drop what is sent while a handshake runs | caught | caught | only a root can say a peer is unreachable (+8) |
| E25 | engine.blood | never ask for a cookie under load | survived | caught | a loaded node asks for a cookie, and the sender returns with it at once |
| E26 | engine.blood | do not retry at once when a cookie arrives | survived | caught | a loaded node asks for a cookie, and the sender returns with it at once |
| E27 | engine.blood | never expire a direct path | caught | caught | sim.a member that changes networks is reachable again within twenty seconds |
| E28 | engine.blood | send on a direct path that has expired | survived | caught | a root answers a client where it last spoke, for 45 seconds |
| E29 | engine.blood | leave a path for one that is no faster | survived | caught | traffic moves to a path only if it is a fifth faster |
| E30 | engine.blood | a root keeps the first address of a client | survived | caught | a root follows a client that moves |
| E31 | engine.blood | never ask again for a lost config chunk | caught | caught | sim.a network forms and carries frames at 20% loss with reordering and duplicates |
| E32 | engine.blood | send unknown unicast to every member, not to bridges | survived | caught | unknown unicast goes to bridges and broadcast to everyone |
| E33 | engine.blood | forward broadcasts from wire to wire | survived | caught | a broadcast from the wire goes to the TAP and nowhere else |
| E34 | engine.blood | keep sessions with peers of a network we left | survived | caught | leaving a network forgets its members |
| E35 | engine.blood | evict members when the peer table is full | survived | caught | a crowd of strangers cannot push out a member or a root |
| C01 | controller.blood | admit everyone to a closed network | survived | caught | a closed network admits nobody by itself (+2) |
| C02 | controller.blood | assign an address outside the subnet | survived | caught | a chosen address must be a free host of the subnet |
| C03 | controller.blood | assign one address twice | survived | caught | a chosen address must be a free host of the subnet |
| C04 | controller.blood | keep removed members in the signed list | caught | caught | a closed network admits nobody by itself (+3) |
| C05 | controller.blood | give the config to applicants who are not authorized | survived | caught | a closed network admits nobody by itself (+1) |
| C06 | controller.blood | keep any number of applicants | survived | caught | a network keeps at most 2048 applicants |
| C07 | controller.blood | publish a change under the same revision | caught | caught | a broadcast from the wire goes to the TAP and nowhere else (+32) |
| L01 | l2.blood | let members use any source MAC | caught | caught | l2.a switch that forwards from wire to wire is caught (+1) |
| L02 | l2.blood | let a bridge use a member's MAC | caught | caught | l2.members send only from their own MAC |
| L03 | l2.blood | deliver frames meant for someone else | caught | caught | l2.the wire reaches only this node and what it bridges |
| L04 | l2.blood | do not limit broadcasts from the wire | caught | caught | l2.broadcast is limited to 1000 a second after a burst of 2000 |
| L05 | l2.blood | skip the rules on frames from the wire | caught | caught | l2.a dropped frame teaches nothing |
| L06 | l2.blood | never forget a MAC behind a bridge | caught | caught | l2.one bridge cannot fill the table for the others (+1) |
| L07 | l2.blood | answer ARP for our own address | caught | caught | l2.ARP requests for members are answered (+1) |
| R01 | rules.blood | let through packets that hide a field a rule names | caught | caught | l2.IPv6 extension headers are walked (+2) |
| R02 | rules.blood | match syn on SYN+ACK too | caught | caught | l2.matching agrees with a plain reading of the packet (+1) |
| R03 | rules.blood | leave out the last port of a range | caught | caught | l2.IPv6 extension headers are walked (+4) |
| R04 | rules.blood | match an IPv4 range on a mapped IPv6 address | caught | caught | l2.address families do not mix |
| S01 | session.blood | mark a replay counter before the tag is checked | caught | caught | session.a packet with any bit changed is refused and leaves no mark (+2) |
| S02 | session.blood | accept replays | caught | caught | session.a packet with any bit changed is refused and leaves no mark (+2) |
| S03 | session.blood | never expire a session by age | caught | caught | session.a session ends at exactly 180 seconds |
| S04 | session.blood | both sides ask to rekey | caught | caught | session.only the initiator asks for a new handshake at 120 seconds |
| S05 | session.blood | a window one counter too wide | caught | caught | session.no order of arrival gets a counter accepted twice (+2) |
| N01 | noise.blood | compare mac1 in variable time | survived | survived | Equivalent: the result is the same and only the time differs, which these tests do not measure. |
| N02 | noise.blood | skip mac1 on an initiation | caught | caught | noise.any flipped bit in an initiation is refused (+1) |
| N03 | noise.blood | a cookie is good from any port | caught | caught | noise.a cookie is only good from the address it was sent to (+1) |
| N04 | noise.blood | accept a cookie reply twice | caught | caught | noise.a cookie reply must answer the last message, and only once |
| N05 | noise.blood | leave the chaining key in a wiped handshake | caught | caught | noise.a finished handshake cannot be used again (+1) |
| N06 | noise.blood | the cookie secret never changes | caught | caught | noise.cookies expire on both sides after 120 seconds |
| W01 | wire.blood | accept padding that is not zero | caught | caught | every single-byte change is refused or canonical (+2) |
| W02 | wire.blood | accept bytes after the last field | caught | caught | every single-byte change is refused or canonical (+2) |
| W03 | wire.blood | accept more than 16 endpoints | caught | caught | the reader agrees with an offset model near every length limit (+1) |
| F01 | netconf.blood | skip the controller's signature | caught | caught | a config signature cannot come from another context (+2) |
| F02 | netconf.blood | let any controller sign for a network | caught | caught | one fault anywhere in a signed config is enough to refuse it (+1) |
| F03 | netconf.blood | accept two members with one MAC | caught | caught | members whose MACs collide are refused |
| F04 | netconf.blood | accept a member address outside the subnet | caught | caught | a member IP must be a host address inside the subnet |
| F05 | netconf.blood | accept two spellings of one X25519 key | caught | caught | a member cannot be listed twice under two encodings of one X25519 key (+1) |
| M01 | sim.blood | a symmetric NAT maps like a cone | caught | caught | a root follows a client that moves (+3) |
| M02 | sim.blood | a NAT lets in everything | caught | caught | a root follows a client that moves (+3) |
| M03 | sim.blood | a port-restricted NAT filters by address only | caught | caught | sim.gateways filter as RFC 4787 names them (+2) |
| M04 | sim.blood | an address-restricted NAT filters by port too | caught | caught | sim.address-restricted hosts reach every NAT (+2) |
| M05 | sim.blood | an expired NAT mapping still lets packets in | survived | caught | sim.a gateway forgets a mapping after 60 idle seconds |
| M06 | sim.blood | nothing is ever lost | survived | caught | sim.loss and duplication happen as often as asked |
| M07 | sim.blood | a full cone NAT filters by address | survived | caught | sim.gateways filter as RFC 4787 names them |
