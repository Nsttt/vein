"""The mutants `mutate.py` tries. `old` must occur exactly once in the file.

`equivalent` says why no test can or should see the change. The script fails if a test sees it anyway.
"""

from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
# Where each file is. In `core/` and in `node/` no two have the same name, so a mutant names its file without the folder in between.
PLACES = {f"{top}/{p.name}": str(p.relative_to(ROOT)) for top in ("core", "node") for p in (ROOT / top).rglob("*.blood")}
MUTANTS = []


def mutant(id, file, what, old, new, equivalent=None):
    m = {"id": id, "file": PLACES[f"{file}.blood" if "/" in file else f"core/{file}.blood"], "what": what, "old": old, "new": new}
    if equivalent:
        m["equivalent"] = equivalent
    MUTANTS.append(m)


# ---- names ----

mutant('DN01', 'names', 'find the first of two members with one name',
       'if shared { .None } else', 'if false { .None } else')
mutant('DN02', 'names', 'give an IPv4 address to a machine that is not in the range',
       'if v4 && c.members[member].v4 != 0', 'if c.members[member].v4 != 0')
mutant('DN03', 'names', 'follow a label past its longest',
       'if size > MAX_LABEL || at + 1 + size >= message.len', 'if at + 1 + size >= message.len')
mutant('DN04', 'names', 'answer an answer',
       ' || query[2] & 0x80 != 0 { return false }', ' { return false }')
mutant('DN05', 'names', 'answer for every domain',
       'if (!inside && q.name != b.domain) || (q.class', 'if (q.class')
mutant('DN06', 'l2', 'send a question about names to the bridges',
       '    if is_for_server(s, frame) { return if answer_name(s, c, me, frame, mut reply) { .Answer } else { .Drop(.NoRoute) } }\n',
       '    if is_for_server(s, frame) && answer_name(s, c, me, frame, mut reply) { return .Answer }\n')
mutant('DN07', 'l2', 'let members answer for the name server',
       ' || speaks_for_server(s, frame) { return', ' { return')
mutant('DN08', 'l2', 'answer questions about names for others',
       '    if find(s.v6s, std.bytes.load_u64_be(frame, 22), std.bytes.load_u64_be(frame, 30)) != .Some(me) { return false }\n', '')
mutant('DN09', 'controller', 'let in a second member with the same name',
       '    if !h.applicants[i].authorized && name_taken(h, who, h.applicants[i].name) { fail .NameTaken }\n', '')
mutant('DN10', 'controller', 'give a member the name of another one',
       '    if h.applicants[i].authorized && name != h.applicants[i].name && name_taken(h, who, name) { fail .NameTaken }\n', '')
mutant('DN11', 'controller', 'expect somebody with the name of a member',
       '    if renamed && name_taken(h, e.addr, e.name) { fail .NameTaken }\n', '')

# ---- due ----

mutant('DU01', 'due', 'forget that our addresses changed',
       'if n.moved || !n.forgotten',
       'if !n.forgotten')
mutant('DU02', 'due', 'forget an artery that is gone',
       ' || !n.forgotten.is_empty()',
       '')
mutant('DU03', 'due', 'forget probes that are out',
       ' || !n.probes.is_empty()',
       '')
mutant('DU04', 'due', 'forget whom we look for',
       ' || !n.wanted.is_empty()',
       '')
mutant('DU05', 'due', 'forget announcements',
       ' || !n.notices.is_empty()',
       '')
mutant('DU06', 'due', 'forget to say how others see us',
       '    if our_outside(n, t) != n.outside { return t }\n',
       '')
mutant('DU07', 'due', 'forget to ask a heart again where a stranger is',
       'std.num.min(peer_due(n, i.to_u32(), t), origin_due(n.peers[i]))',
       'peer_due(n, i.to_u32(), t)')
mutant('DU08', 'due', 'forget the strangers of our networks',
       'std.num.min(joins_due(n, h), std.num.min(std.num.min(handover_due(h), dates_due(h, now)), std.num.min(rival_due(h, t), earlier_due(h))))',
       'handover_due(h)')
mutant('DU09', 'due', 'forget reports',
       'std.num.min(report_due(n, k, t), groups_due(n, k, t))',
       'groups_due(n, k, t)')
mutant('DU10', 'due', 'forget to ask controllers',
       'std.num.min(network_due(n, k, t), std.num.min(over_due', 'std.num.min(std.u64.MAX, std.num.min(over_due')
mutant('DU11', 'due', 'forget a handshake under way',
       'if p.line.pending != NONE || !p.line.waiting', 'if !p.line.waiting')
mutant('DU12', 'due', 'forget messages that wait',
       ' || !p.line.waiting.is_empty()', '')
mutant('DU13', 'due', 'forget a connection',
       ' || p.post.stream is .Some(_)', '',
       equivalent='the caller runs every tick while it has a connection, and a heart with one is probed every second')
mutant('DU14', 'due', 'forget that UDP is blocked',
       ' || p.post.fallen || p.post.seed', ' || p.post.seed',
       equivalent='a peer has fallen back only while it has a connection')
mutant('DU15', 'due', 'forget a seed',
       ' || p.post.seed || p.post.mute', ' || p.post.mute')
mutant('DU16', 'due', 'forget a heart that owes an answer',
       ' || p.post.mute != 0 { return t }', ' { return t }',
       equivalent='a heart that owes an answer has a handshake or a probe under way')
mutant('DU17', 'due', 'keep a session that is over',
       '        due = std.num.min(due, n.slots[s.to_u64()].session[0].ends_at())\n',
       '')
mutant('DU18', 'due', 'forget a heart without a session',
       'if p.post.heart || p.line.previous != NONE { return t }', 'if p.line.previous != NONE { return t }')
mutant('DU19', 'due', 'keep a stranger for ever',
       'return if is_needed(p) { due } else { std.num.min(due, std.num.max(p.line.last_rx, p.line.last_initiation) + 300 * SECOND) }', 'return due')
mutant('DU20', 'due', 'forget a peer that never answered our HELLO',
       '    if session.initiator && !p.line.helloed { return t }\n', '')
mutant('DU21', 'due', 'forget to renew a session',
       '    if p.post.heart || busy { due = std.num.min(due, std.num.min(session.rekey_at(), session.born + RENEW_ANYWAY)) }\n', '')
mutant('DU22', 'due', 'renew only the sessions we began',
       'std.num.min(session.rekey_at(), session.born + RENEW_ANYWAY)',
       'session.rekey_at()')
mutant('DU23', 'due', 'forget frames without an answer',
       '    if p.line.unanswered != 0 { due = std.num.min(due, p.line.unanswered + DEAD_AFTER) }\n', '')
mutant('DU24', 'due', 'forget requests without an answer',
       '    if p.line.asked != 0 { due = std.num.min(due, p.line.asked + ASK_TIMEOUT) }\n', '')
mutant('DU25', 'due', 'forget keepalives',
       '    if p.line.owed != 0 { due = std.num.min(due, p.line.owed + KEEPALIVE) }\n', '')
mutant('DU26', 'due', 'forget to tell a heart our vessels at once',
       'if p.post.vessels_sent == 0 || p.post.probed == 0', 'if p.post.probed == 0',
       equivalent='whatever has a heart hear our vessels again has it probed again too')
mutant('DU27', 'due', 'forget to probe a heart at once',
       'if p.post.vessels_sent == 0 || p.post.probed == 0', 'if p.post.vessels_sent == 0',
       equivalent='what sets this back sets back the others too, and otherwise 0 is long ago, except in the first 20 seconds of a machine')
mutant('DU28', 'due', 'forget to ask for newer vessels',
       'std.num.min(p.post.vessels_sent + VESSEL_POLL, p.post.probed + heart_gap(n, i, t))', 'p.post.probed + heart_gap(n, i, t)')
mutant('DU29', 'due', 'forget to probe a heart',
       'std.num.min(p.post.vessels_sent + VESSEL_POLL, p.post.probed + heart_gap(n, i, t))', 'p.post.vessels_sent + VESSEL_POLL')
mutant('DU30', 'due', 'forget that a silent heart is dead',
       '    if p.line.last_rx + HEART_TTL > t { due = std.num.min(due, p.line.last_rx + HEART_TTL) }\n', '',
       equivalent='a silent heart is probed every second long before that, and a probe that is out is due')
mutant('DU31', 'due', 'forget the other place of a heart at first',
       '    if p.post.other_probed == 0 { return t }\n', '',
       equivalent='what sets this back has the heart probed again too')
mutant('DU32', 'due', 'forget the other place of a heart',
       'std.num.min(due, p.post.other_probed + other_gap(p))', 'due')
mutant('DU33', 'due', 'forget to punch',
       'if p.path.punch_until > t || p.path.direct_late', 'if p.path.direct_late')
mutant('DU34', 'due', 'forget a path in doubt',
       'if p.path.punch_until > t || p.path.direct_late != 0 { return t }', 'if p.path.punch_until > t { return t }',
       equivalent='a path in doubt has a probe out')
mutant('DU35', 'due', 'forget a path that is dead',
       '        if !direct_alive(n, i, t) { return t }\n',
       '',
       equivalent='the time at which it ended has passed, so it is due all the same')
mutant('DU36', 'due', 'forget that a path ends',
       '        due = p.path.direct_ack + DIRECT_TTL\n', '')
mutant('DU37', 'due', 'forget to probe a path',
       '    std.num.min(due, p.path.next_probe)\n', '    due\n')
mutant('DU38', 'due', 'forget the hourly save',
       '    if h.has_news() { return 0 }\n',
       '')
mutant('DU39', 'due', 'forget strangers that wait for a revision',
       'if h.has_turn() { std.num.min(second, if h.turned == 0 { 0 } else { h.turned + JOIN_EVERY }) } else { second }',
       'second')
mutant('DU40', 'due', 'forget a network that wants to be asked for',
       'if w.asked == 0 || !w.fetch.is_empty()',
       'if !w.fetch.is_empty()')
mutant('DU41', 'due', 'forget a config that is arriving',
       ' || !w.fetch.is_empty()',
       '')
mutant('DU42', 'due', 'forget to ask ourselves',
       'else { w.asked + NET_POLL_IDLE }',
       'else { std.u64.MAX }')
mutant('DU43', 'due', 'forget that frames had no answer yet',
       '    if p.path.sent != 0 { return t }\n', '')
mutant('DU44', 'due', 'forget the second path',
       'if p.path.spare.probed == 0 { t } else { p.path.spare.probed + spare_wait(n, i.to_u64()) }', 'std.u64.MAX')
mutant('DU45', 'due', 'forget a machine that is to be woken',
       '    if !n.asks.is_empty() { return t }\n',
       '')
mutant('DU46', 'due', 'forget the other ways out',
       '    if !n.lanes.is_empty() { return t }\n',
       '')
mutant('DU47', 'due', 'forget that a heart had to pass something on',
       ' || p.path.sent != 0 { return t }', ' { return t }')
mutant('DU48', 'due', 'forget to call the members when no heart answers',
       'if n.alone_since == 0 { t } else if n.calls.is_empty() { n.next_round } else { n.next_call }',
       'std.u64.MAX')
mutant('DU49', 'due', 'forget to forget places',
       'std.num.min(alone_due(n, t), places_due(n))',
       'alone_due(n, t)')
mutant('DU50', 'due', 'forget to move to our own heart',
       '    if busy { due = std.num.min(due, home_turn(n, i, t)) }\n',
       '')
mutant('DU51', 'due', 'forget to tell again which groups we listen to',
       'std.num.min(report_due(n, k, t), groups_due(n, k, t))',
       'report_due(n, k, t)')
mutant('DU52', 'due', 'forget the memory for pieces',
       'std.num.min(std.num.min(alone_due(n, t), places_due(n)), n.shelves.due())',
       'std.num.min(alone_due(n, t), places_due(n))')

# ---- controller ----

mutant('C01', 'controller', 'admit everyone to a closed network',
       '    if !h.open || h.is_holding() { return .Pending }\n',
       '    if h.is_holding() { return .Pending }\n')
mutant('C02', 'controller', 'assign an address outside the subnet',
       'if !usable_v4(h.v4_net, h.v4_prefix, v4) || v4_taken(h, v4) {',
       'if v4_taken(h, v4) {')
mutant('C03', 'controller', 'assign one address twice',
       'if !usable_v4(h.v4_net, h.v4_prefix, v4) || v4_taken(h, v4) {',
       'if !usable_v4(h.v4_net, h.v4_prefix, v4) {')
mutant('C04', 'controller', 'keep removed members in the signed list',
       'if a.authorized { members.push(',
       'if a.v4 != 0 || a.authorized { members.push(')
mutant('C05', 'controller', 'give the config to applicants who are not authorized',
       'if seat is .Some(i) { h.applicants[i].authorized && !h.applicants[i].unsigned } else { false }',
       'seat is .Some(_)')
mutant('C06', 'controller', 'keep any number of applicants',
       '    if h.applicants.len() >= most_applicants(h) && !forget_oldest(mut h) { return .Denied }\n',
       '')
mutant('C07', 'controller', 'publish a change under the same revision',
       'let next = std.num.max(h.revision + 1, wall / MILLI)',
       'let next = std.num.max(h.revision, wall / MILLI)')
mutant('C08', 'controller', 'give away the address kept for someone who is expected',
       ' || h.expected.any({ e => e.v4 == ip })',
       '')
mutant('C09', 'controller', 'let in a MAC that belongs to someone who is expected',
       '    if h.expected.any({ e => h.id.mac(e.addr) == h.id.mac(who) }) { fail .Clash }\n',
       '')
mutant('C10', 'controller', 'let newcomers push out one that is ignored',
       ' && !a.ignored && a.description',
       ' && a.description')
mutant('C11', 'controller', 'expect more than a network can hold',
       '    let count = h.expected.len()\n',
       '    let count: u64 = 0\n')
mutant('C12', 'controller', 'forget whom we expect when the config cannot be signed',
       '        h.expected.push(move x)\n',
       '')
mutant('C13', 'controller', 'look at one address after the other for a free one',
       '        ip = std.num.max(ip, t.1 + 1)\n',
       '        while ip <= t.1 { ip += 1 }\n')
mutant('C14', 'controller', 'give out the address of a gateway',
       '        if r.via is .Some(via) { hosts.push(via) }\n',
       '')
mutant('C15', 'controller', 'take the subnet itself for a route',
       '    if routes.any({ r => r.target == subnet || r.target == v6_subnet(h.id) }) { fail .OwnSubnet }\n',
       '')
mutant('C16', 'controller', 'let a route take the IPv6 address of someone who is expected',
       ' || v6_routed_away(h.id, routes, e.addr) }) { fail .BadRoute }',
       ' }) { fail .BadRoute }')
mutant('C17', 'controller', 'expect someone whose IPv6 address a route has',
       '    if v6_routed_away(h.id, h.routes, e.addr) { fail .BadRoute }\n',
       '')
# ---- engine ----

mutant('E01', 'engine', 'accept frames from non-members',
       'w.tag == tag && w.seats.contains(i) && !w.config.is_empty() && !is_stale(w) }) else { return .None }\n    let .Some(m) = n.networks[k].seats.get_cloned(i) else { return .None }\n',
       'w.tag == tag && !w.config.is_empty() }) else { return .None }\n    let m = n.networks[k].seats.get_cloned(i) ?? (n.networks[k].me ^ 1)\n')
mutant('E02', 'engine', 'keep the seats of removed members',
       '        n.networks[k].seats.clear()\n',
       '')
mutant('E03', 'line', 'skip the handshake timestamp check',
       '    if l.is_new(tai) { return l.last_initiation != 0', '    if tai == l.last_tai || l.is_new(tai) { return l.last_initiation != 0')
mutant('E04', 'engine', 'answer handshakes from strangers',
       'if known is .None && !n.is_heart && n.hosted.is_empty() && n.handed.is_empty() {',
       'if false && known is .None {')
mutant('E05', 'engine', 'accept a card for another session key',
       '            if public.x != n.peers[at].x { return }\n',
       '')
mutant('E06', 'engine', 'let any peer send NET_STATUS',
       '    let .Some(k) = network_at(n, net) else { return }\n    if n.peers[i.to_u64()].addr != .Some(n.networks[k].controller) { return }\n    hear_controller(mut n, k, now)\n    // What we have',
       '    let .Some(k) = network_at(n, net) else { return }\n    hear_controller(mut n, k, now)\n    // What we have')
mutant('E07', 'engine', 'let any peer send what we fetch from the controller',
       'if giver == NONE { n.peers[i.to_u64()].addr != .Some(n.networks[k].controller) } else', 'if giver == NONE { false } else')
mutant('E08', 'engine', 'put a lower revision in force',
       '    if c.revision < n.networks[k].revision || c.revision <= own_revision(n.networks[k]) { return false }\n',
       '')
mutant('E09', 'engine', 'fetch the revision in force again',
       '    if head.revision <= own_revision(n.networks[k]) {',
       '    if head.revision < own_revision(n.networks[k]) {')
mutant('E10', 'engine', 'let any peer send NET_HEAD',
       '    let .Some(k) = network_at(n, net) else { return }\n    if n.peers[i.to_u64()].addr != .Some(n.networks[k].controller) { return }\n    if n.networks[k].refused',
       '    let .Some(k) = network_at(n, net) else { return }\n    if n.networks[k].refused')
mutant('E11', 'netconf', 'skip the hash of the certificates',
       '|| list_hash(pieces, p) != head.list || p.proof.to',
       '|| p.proof.to')
mutant('E12', 'engine', 'give the member list to anyone who asks',
       '    if !n.hosted[h].is_member(who) {\n        // It was one',
       '    if false && !n.hosted[h].is_member(who) {\n        // It was one')
mutant('E13', 'engine', 'believe UNREACHABLE from any peer',
       '        .Unreachable { addr } => {\n            if !n.peers[at].post.heart { return }\n', '        .Unreachable { addr } => {\n',
       equivalent='The check of the path refuses it too: no path runs through a peer that is not a heart.')
mutant('E14', 'engine', 'ignore UNREACHABLE',
       '        .Unreachable { addr } => {\n            if !n.peers[at].post.heart { return }\n', '        .Unreachable { addr } => {\n            if n.peers[at].live { return }\n')
mutant('E15', 'engine', 'accept RELAYED from any peer',
       'if !n.peers[at].post.heart || !(route is .Direct(_)) { return }', 'if !(route is .Direct(_)) { return }')
mutant('E16', 'engine', 'relay for others without being a heart',
       '        .Relay { dst, packet } => {\n            if !n.is_heart { return }\n',
       '        .Relay { dst, packet } => {\n')
mutant('E17', 'engine', 'take endpoints from peers that share no network',
       '            if !punches(n, i) { return }\n            note_where',
       '            note_where')
mutant('E18', 'engine', 'probe multicast and loopback addresses',
       '    if may_probe(e) && !is_overlay(n, e) { n.peers[at].path.add_place(e) }', '    if !is_overlay(n, e) { n.peers[at].path.add_place(e) }')
mutant('E19', 'engine', 'probe addresses inside our own network',
       '    if may_probe(e) && !is_overlay(n, e) { n.peers[at].path.add_place(e) }', '    if may_probe(e) { n.peers[at].path.add_place(e) }')
mutant('E20', 'engine', 'never rekey with a member',
       'if n.slots[n.peers[i.to_u64()].line.current.to_u64()].session[0].wants_rekey(now.mono) {', 'if false {',
       equivalent='The timer renews the same session within a tenth of a second.')
mutant('E21', 'engine', 'never rekey with a heart',
       '    let due = in_use && (',
       '    let due = !n.peers[at].post.heart && in_use && (')
mutant('E22', 'engine', 'never send a keepalive',
       'if n.peers[at].line.owed != 0 && ', 'if false && ')
mutant('E23', 'engine', 'never notice a silent peer',
       '    let lost = n.peers[at].line.unanswered != 0 && n.peers[at].line.unanswered + DEAD_AFTER < t', '    let lost = false')
mutant('E24', 'line', 'drop what is sent while a handshake runs',
       'if l.waiting.len() < MAX_QUEUE {', 'if false {')
mutant('E25', 'engine', 'never ask for a cookie under load',
       'if n.handshakes <= CALM_HANDSHAKES { return true }',
       'if n.handshakes > 0 { return true }')
mutant('E26', 'line', 'do not retry at once when a cookie arrives',
       '    // Try again at once, now with a cookie.\n    l.pending_sent = 0\n', '')
mutant('E27', 'path', 'never expire a direct path',
       'p.direct_ack + ttl > t && (p.direct_late == 0', 'ttl > 0 && (p.direct_late == 0')
mutant('E28', 'engine', 'send on a direct path that has expired',
       'let direct = p.path.direct is .Some(_) && direct_alive(n, i, now)', 'let direct = p.path.direct is .Some(_)')
mutant('E29', 'paths', 'leave a path for one that is no faster',
       'if own == its { rtt + rtt / 4 < n.peers[at].path.rtt }', 'if own == its { true }')
mutant('E30', 'engine', 'a heart keeps the first address of a client',
       '            if n.is_heart && !n.peers[at].post.heart && !is_only_trying(n.peers[at], from, plain, now.mono) { n.peers[at].path.follow(from, now.mono) }\n', '            if n.is_heart && !n.peers[at].post.heart { let first = n.peers[at].path.direct ?? from; n.peers[at].path.follow(first, now.mono) }\n')
mutant('E31', 'engine', 'never ask again for a lost config chunk',
       'let due = f.asked[j] == 0 || f.asked[j] + CHUNK_RETRY <= t', 'let due = f.asked[j] == 0')
mutant('QT01', 'engine', 'never ask for the quarters of a chunk',
       'if (if narrow { due } else { other }) { want_quarters(f, j, mut list) }', '')
mutant('QT02', 'engine', 'ask for the quarters of every chunk that does not come',
       ' && f.tried + CHUNK_RETRY <= t', '')
mutant('QT03', 'engine', 'go on with whole chunks though only quarters come',
       'if f.whole_at + SECOND <= t { f.narrow = true }', '')
mutant('QT04', 'engine', 'take a quarter that was here already for a new one',
       ' || (unit == QUARTER && f.quarters[j] & quarter_bit(start / QUARTER % 4) != 0)', '')
mutant('QT05', 'engine', 'ask for quarters on a direct path too',
       'let other = relayed && ', 'let other = ')
mutant('QT06', 'engine', 'never try a whole chunk again once quarters come',
       '(if narrow { due } else { !due', '(if narrow { false } else { !due')
mutant('QT07', 'engine', 'ask for a chunk and its quarters at once',
       '!due && f.asked[j] + CHUNK_RETRY / 2 <= t', 'due && f.asked[j] != 0')
mutant('E32', 'engine', 'send unknown unicast to every member, not to bridges',
       '.Bridges => n.networks[k].config[0].members[m].bridge',
       '.Bridges => true')
mutant('E33', 'engine', 'forward broadcasts from wire to wire',
       '    push_frame(mut out, k.to_u32(), frame)\n}',
       '    push_frame(mut out, k.to_u32(), frame)\n    if frame[0] & 1 == 0 { return }\n    let again = std.bytes.Bytes.new()\n    put_frame(mut again, tag, frame)\n    for j in 0..n.networks[k].peers.len() {\n        if j != m.to_u64() { send_frame(mut n, k, j.to_u32(), again, now, mut out) }\n    }\n}')
mutant('E34', 'engine', 'keep sessions with peers of a network we left',
       'n.networks.truncate(n.networks.len() - 1) }\n    settle_peers(mut n, now)\n',
       'n.networks.truncate(n.networks.len() - 1) }\n    let _ = now\n')
mutant('E35', 'engine', 'evict members when the peer table is full',
       'p.live && !is_needed(p) && !p.net.member }', 'p.live && !p.net.member }')
mutant('E36', 'engine', 'open the NAT with probes that travel all the way',
       'out.datagrams[d].short = true',
       'out.datagrams[d].short = false')
mutant('E37', 'engine', 'probe for real at once, without waiting for the peer to open its NAT',
       'n.peers[at].path.punch(now.mono + PUNCH_WAIT)', 'n.peers[at].path.punch(now.mono + PUNCH_WAIT)\n            n.peers[at].path.look_at(now.mono)')
mutant('E38', 'engine', 'believe a heart about paths that do not run through it',
       '            if !used && !tried { return }\n',
       '            used = true\n')
mutant('E39', 'engine', 'put no limit on probes to guessed endpoints',
       'n.probes.len() >= MAX_GUESSES || !n.peers[at].dues.may_guess(now.mono)', 'n.probes.len() >= MAX_GUESSES')
mutant('E40', 'engine', 'answer config requests without limit',
       '    if !n.peers[i.to_u64()].dues.may_fetch(all, CHUNK / chunk_span(chunk).0, now.mono) { return }\n', '    let _ = all\n')
mutant('E41', 'engine', 'take a new version of a vessel from a heart that is not in it',
       'if !(n.grafts[k].vessel[0].hearts.any({ w => w.key.x == x }) || may_share(n, i, n.grafts[k])) || !follows(',
       'if !follows(')
mutant('E42', 'engine', 'take the first copy of an artery from any of its hearts, not just the seed',
       'w.key.x == x && w.key.addr() == seed })',
       'w.key.x == x }) || seed == n.addr')
mutant('E43', 'engine', 'take the first copy of an artery from anyone, if the seed is in it',
       'w.key.x == x && w.key.addr() == seed })',
       'w.key.addr() == seed })')
mutant('E44', 'engine', 'believe a vessel with a false signature',
       ' || !signature_holds(signed, r.signer) { return }',
       ' { return }')
mutant('E45', 'engine', 'take an older vessel, or one signed by another key',
       '|| !follows(n.grafts[k].vessel[0], r) { return }',
       '{ return }')
mutant('E46', 'engine', 'answer VESSELS without limit',
       '                if !may_answer(mut n, i, signed.len(), now.mono) { return }\n', '')
mutant('E47', 'engine', 'tell anyone about our arteries, without being a heart',
       '        if !n.is_heart && !may_share(n, i, n.grafts[k]) { continue }\n',
       '')
mutant('E48', 'engine', 'serve as a heart when a vessel pairs our session key with another signing key',
       'if key == n.identity.public { serve = true }',
       'if key.x == n.identity.public.x { serve = true }')
mutant('E49', 'engine', 'keep strangers when we are a heart no more',
       'if !serve && n.hosted.is_empty() && may_evict(',
       'if false && may_evict(')
mutant('E50', 'engine', 'keep a heart that no vessel lists any more',
       '        n.peers[i].post.set_heart(place is .Some(_))\n', '        n.peers[i].post.set_heart(place is .Some(_) || was_heart)\n')
mutant('E51', 'engine', 'never try the second endpoint of a heart',
       '        let e = landing(n, at, (k + step) % count)\n',
       '        let e = landing(n, at, (k + step * count) % count)\n')
mutant('E52', 'engine', 'forget which endpoint of a heart answered',
       '    n.peers[at].post.open_door()\n', '')
mutant('E53', 'engine', 'relay through the farthest heart',
       'near < far || (near == far && a < b)',
       'near > far || (near == far && a < b)')
mutant('E54', 'engine', 'never go back to a nearer heart',
       '    if distance(n, best) + distance(n, best) / 4 >= distance(n, via) { via }',
       '    if true { via }')
mutant('E55', 'engine', 'ask a heart to forward what is meant for itself',
       '    put_relayed(mut n.envelope, src, packet)\n',
       '    if n.peers[i.to_u64()].post.heart { put_relay(mut n.envelope, src, packet) } else { put_relayed(mut n.envelope, src, packet) }\n')
mutant('E56', 'engine', 'ask for newer vessels only when a session opens',
       'n.peers[at].post.vessels_sent + poll <= t)', 'n.peers[at].post.vessels_sent + poll == 0)')
mutant('E57', 'engine', 'look for a heart inside our own network',
       'if step == count || !(is_overlay(n, e) || is_shut(n, e.lane)) {',
       'if step > 0 {')
mutant('E58', 'engine', 'keep cards only while we are a heart',
       '                if n.peers[at].public == .Some(public) {',
       '                if n.is_heart && n.peers[at].public == .Some(public) {')
mutant('E59', 'engine', 'take a cookie to the next endpoint of the heart',
       '    if !n.peers[at].line.use_cookie() { next_home(mut n, i) }\n', '    let _ = n.peers[at].line.use_cookie()\n    next_home(mut n, i)\n')
mutant('E60', 'engine', 'take whoever has the X25519 key of a listed heart for that heart',
       '                if n.peers[i.to_u64()].vouched && n.peers[i.to_u64()].public != .Some(key) { continue }\n                n.peers[i.to_u64()].post.set_heart(true)\n', '                n.peers[i.to_u64()].post.set_heart(true)\n')
mutant('E61', 'engine', 'check every signature a heart sends',
       'if !n.peers[i.to_u64()].net.may_prove(now.mono) || !signature', 'if !signature')
mutant('E62', 'engine', 'never notice that a seed has restarted',
       ' || (only_seed && age >= SEED_RENEW)',
       '')
mutant('E63', 'engine', 'let another aorta replace the one we have',
       '        if !replaces(n.grafts[k].vessel[0], signed) { return false }\n',
       '        if w.kind is .Artery && !replaces(n.grafts[k].vessel[0], signed) { return false }\n')
mutant('E64', 'engine', 'keep paths found before a peer became a heart, or was one',
       '        if n.peers[i].post.heart != was_heart { change_role(mut n, i) }\n', '')
# ---- vessel ----

mutant('P01', 'vessel', 'open a vessel without checking its signature',
       '    if !signature_holds(signed, r.signer) { fail .Value }\n',
       '')
mutant('P02', 'vessel', 'replace a vessel by the same version',
       'r.vessel.timestamp > old.timestamp',
       'r.vessel.timestamp >= old.timestamp')
mutant('P03', 'vessel', 'let any key sign the next version',
       ' && r.signer == old.next',
       '')
mutant('P04', 'vessel', 'replace a vessel without checking the signature',
       'follows(old, r) && signature_holds(signed, r.signer)',
       'follows(old, r)')
mutant('P05', 'vessel', 'replace a vessel by one of another name',
       ' && r.vessel.id == old.id',
       '')
mutant('P06', 'vessel', 'accept one heart twice',
       'if w.hearts[k].key.x == r.key.x || ',
       'if ')
mutant('P07', 'vessel', 'accept one endpoint twice',
       'if r.endpoints[b] == r.endpoints[a] { fail .Value }',
       '{}')
mutant('P08', 'vessel', 'accept hearts at multicast addresses',
       '            if !may_be_heart(r.endpoints[a]) { fail .Value }\n',
       '')
mutant('P09', 'vessel', 'accept bytes after the last heart',
       '    if r.remaining() != 0 { return .None }\n    let vessel',
       '    let vessel')
mutant('P10', 'vessel', 'accept version 0, which means none',
       ' || w.timestamp == 0 {',
       ' {')
# ---- l2 ----

mutant('L01', 'l2', 'let members use any source MAC',
       '.None => if !bridge { return .Some(.SpoofedSource) },',
       '.None => {},')
mutant('L02', 'l2', "let a bridge use a member's MAC",
       '.Some(o) => if o != from {',
       '.Some(o) => if o != from && !bridge {')
mutant('L03', 'l2', 'deliver frames meant for someone else',
       'if !s.peers[me.to_u64()].bridge || find(s.macs, 0, to).is_some() { return .Some(.NoRoute) }',
       '{}')
mutant('L04', 'l2', 'do not limit broadcasts from the wire',
       'if is_group(to) && !take(mut s.peers[from.to_u64()].storm, now) { return .Some(.Storm) }',
       '{}')
mutant('L05', 'l2', 'skip the rules on frames from the wire',
       '        if !passes { return .Some(.Rule) }\n',
       '')
mutant('L06', 'l2', 'never forget a MAC behind a bridge',
       '        if since(now, x.seen) >= MAX_AGE {\n',
       '        if since(now, x.seen) == std.u64.MAX {\n')
mutant('L07', 'l2', 'answer ARP for our own address',
       '    if member == me || member == BARRED { return .None }\n',
       '    if member == BARRED { return .None }\n    let _ = me\n')
mutant('L90', 'l2', "let a member speak for another member's address",
       'if (!bridge && speaks_for_other(s, from, frame)) || speaks_for_server(s, frame) {',
       'if speaks_for_server(s, frame) {')
# ---- netconf ----

mutant('F01', 'netconf', "skip the controller's signature",
       '    if !controller.verify(HEAD_CONTEXT, signed[..end], signed[end..]) { return .None }\n',
       '')
mutant('F02', 'netconf', 'let any controller sign for a network',
       '    if (if id is .Some(net) { head.id != net } else { head.id.controller != controller.addr() }) { return .None }\n',
       '')
mutant('F03', 'netconf', 'accept two members with one MAC',
       '|| repeats(mut macs) ||',
       '||')
mutant('F04', 'netconf', 'accept a member address outside the subnet',
       'if c.v4_net == 0 || (m.v4 & ~hosts) != c.v4_net { fail .Value }',
       'if c.v4_net == 0 { fail .Value }')
mutant('F05', 'netconf', 'accept two spellings of one X25519 key',
       '        if !x_canonical(m.key.x) { fail .Value }\n',
       '')
# ---- noise ----

mutant('N01', 'noise', 'compare mac1 in variable time',
       'std.crypto.ct_eq_fixed(mac(key, message[0..end], b""), message[end..end + 16])',
       'std.slice.eq(mac(key, message[0..end], b""), message[end..end + 16])',
       equivalent='Equivalent: the result is the same and only the time differs, which these tests do not measure.')
mutant('N02', 'noise', 'skip mac1 on an initiation',
       '    check_shape(message, 1, INITIATION_LEN)?\n    if !mac1_matches(message, hash2(LABEL_MAC1, local.public)) { fail .Mac }\n',
       '    check_shape(message, 1, INITIATION_LEN)?\n')
mutant('N03', 'noise', 'a cookie is good from any port',
       '    mac(g.secret, from.ip, port)\n',
       '    let _ = port\n    mac(g.secret, from.ip, b"")\n')
mutant('N04', 'noise', 'accept a cookie reply twice',
       '    j.held = true\n    j.awaiting = false\n',
       '    j.held = true\n')
mutant('N05', 'noise', 'leave the chaining key in a wiped handshake',
       '    std.mem.volatile_zero(mut h.chain)\n',
       '')
mutant('N06', 'noise', 'the cookie secret never changes',
       '        d.fill(mut g.secret)\n        g.born = now\n',
       '        g.born = now\n        let _ = d\n')
# ---- rules ----

mutant('R01', 'rules', 'let through packets that hide a field a rule names',
       '.Unknown => return (.Drop, i),',
       '.Unknown => {},')
mutant('R02', 'rules', 'match syn on SYN+ACK too',
       'p.flags & 0x12 != 0x02',
       'p.flags & 0x02 != 0x02')
mutant('R03', 'rules', 'leave out the last port of a range',
       'p.dport > r.dport_hi',
       'p.dport >= r.dport_hi')
mutant('R04', 'rules', 'match an IPv4 range on a mapped IPv6 address',
       '|| is_v4(c) != (family == 4) {',
       '|| (family == 4 && !is_v4(c)) {')
# ---- session ----

mutant('S01', 'session', 'mark a replay counter before the tag is checked',
       '|| !s.window.fresh(counter) {',
       '|| !s.window.accept(counter) {')
mutant('S02', 'session', 'accept replays',
       '|| !s.window.fresh(counter) {',
       '{')
mutant('S03', 'session', 'never expire a session by age',
       's.sent >= COUNTER_LIMIT || age(s, now) >= REJECT_AFTER',
       's.sent >= COUNTER_LIMIT || now == std.u64.MAX')
mutant('S04', 'session', 'both sides ask to rekey',
       '(s.initiator && age(s, now) >= REKEY_AFTER)',
       'age(s, now) >= REKEY_AFTER')
mutant('S05', 'session', 'a window one counter too wide',
       'if last - counter > reach {',
       'if last - counter > reach + 1 {')
# ---- sim ----

mutant('M01', 'sim', 'a symmetric NAT maps like a cone',
       'let symmetric = claimable || w.gateways[g].kind is .Symmetric',
       'let symmetric = claimable')
mutant('M02', 'sim', 'a NAT lets in everything',
       'return if admitted { .Some(m.inside) } else { .None }',
       'return if admitted || m.used > 0 { .Some(m.inside) } else { .None }')
mutant('M03', 'sim', 'a port-restricted NAT filters by address only',
       '            .AddressRestricted => m.contacts.any({ c => c.ip == from.ip })\n            .PortRestricted | .Symmetric | .Claimable =>',
       '            .AddressRestricted | .PortRestricted => m.contacts.any({ c => c.ip == from.ip })\n            .Symmetric | .Claimable =>')
mutant('M04', 'sim', 'an address-restricted NAT filters by port too',
       '            .AddressRestricted => m.contacts.any({ c => c.ip == from.ip })\n            .PortRestricted | .Symmetric | .Claimable =>',
       '            .AddressRestricted | .PortRestricted | .Symmetric | .Claimable =>')
mutant('M05', 'sim', 'an expired NAT mapping still lets packets in',
       'if m.port != port || m.used + MAPPING_TTL <= w.now { continue }',
       'if m.port != port { continue }')
mutant('M06', 'sim', 'nothing is ever lost',
       '    if chance(mut w, w.loss) {\n',
       '    if chance(mut w, w.loss) && w.now == 0 {\n')
mutant('M07', 'sim', 'a full cone NAT filters by address',
       '            .Open | .FullCone => true\n',
       '            .Open | .FullCone => m.contacts.any({ c => c.ip == from.ip })\n')
mutant('M90', 'sim', 'a stray packet claims nothing on a Linux gateway',
       '        if target is .None { claim_port(mut w, f.from, f.to) }\n',
       '')
# ---- wire ----

mutant('W01', 'wire', 'accept padding that is not zero',
       '    for b in plain[end..] { if b != 0 { return .None } }\n',
       '')
mutant('W02', 'wire', 'accept bytes after the last field',
       '    if r.remaining() != 0 { return .None }\n    .Some(m)',
       '    .Some(m)')
mutant('W04', 'wire', 'accept a vessel of a type that does not exist',
       '            for i in 0..count { if vessel_type(body[1 + i * VESSEL_REF_LEN]) is .None { return .None } }\n',
       '')
mutant('W03', 'wire', 'accept more than 16 endpoints',
       'if count > MAX_ENDPOINTS || ',
       'if ')
mutant('E65', 'engine', 'take every change a controller makes, however fast',
       '    if !spend(mut n.networks[k].changes, CHANGE_COST, CHANGE_BURST, now.mono) { n.networks[k].settled = false; return }\n',
       '')
mutant('E66', 'engine', 'count a change we put off as the last one',
       'CHANGE_BURST, now.mono) { n.networks[k].settled = false; return }',
       'CHANGE_BURST, now.mono) { return }')

mutant('T01', 'routes', 'let a network have the gateways and hearts',
       '(!u.hosts.any({ ip => t.contains(ip) }) && ',
       '(')
mutant('T02', 'routes', "let a network have a piece of the machine's LAN",
       ' && !u.links.any({ l => l.covers(t) })',
       '')
mutant('T03', 'routes', "route the machine's name servers into a network",
       '&& u.spares(r.target) && spares_names(u, a, r.target)',
       '&& u.spares(r.target)')
mutant('T04', 'routes', "take a subnet with the machine's name server in it",
       '&& u.spares(t) && spares_names(u, a, t)',
       '&& u.spares(t)')
mutant('T05', 'routes', 'take a default route that nobody allowed',
       '    if is_whole(t) { return a.default }\n',
       '')
mutant('T06', 'routes', 'take loopback and link-local ranges',
       '    if is_special(t) { return false }\n    if is_private(t)',
       '    if is_private(t)')
mutant('E67', 'engine', 'tell members of a network that is gone only once',
       '        add_notice(mut n, Notice { net: gone.id, key: a.key, next: now.mono + SECOND, sent: 1, wake: false })\n',
       '')
mutant('E68', 'engine', 'forget a member before it hears that its network is gone',
       ' && !n.notices.any({ w => w.key.x == n.peers[i].x })',
       '')
mutant('E69', 'engine', 'stay on our own network when it is gone',
       'let .Some(h) = hosted_at(n, id) else { take_down(mut n, k, .Unknown, now, mut out); return }',
       'let .Some(h) = hosted_at(n, id) else { return }')
mutant('E70', 'engine', 'load our own network again when it is gone',
       '    if n.networks[k].controller == n.addr && hosted_at(n, id) is .None { return false }\n',
       '')
mutant('E71', 'engine', 'ask for a place on our own network only once',
       'if asked != 0 && (seat_of(n.hosted[h], me) is .Some(_) || asked + NET_POLL_IDLE > now.mono) { return }',
       'if asked != 0 { return }')
# ---- the daemon: files and programs of others ----

mutant('G01', 'node/guard', 'trust a program that belongs to somebody else',
       '    if uid != 0 && uid != me { return true }\n',
       '')
mutant('G02', 'node/guard', 'trust the sticky bit on a file',
       'if mode & 0o170000 == 0o040000 && mode & 0o1000 != 0',
       'if mode & 0o1000 != 0')
mutant('G03', 'node/guard', 'forget that a group may write',
       ' || (mode & 0o020 != 0 && gid != 0 && !staff)',
       '')
mutant('G04', 'node/guard', 'look at the program and not at the directories above it',
       '        at = up\n',
       '        return real\n')
mutant('G05', 'node/guard_windows', 'trust a directory that somebody else made',
       '    if !is_master(owner) { return .Some(owner) }\n',
       '')
mutant('G06', 'node/guard_windows', 'take a missing access list for a closed one',
       '    if list[0..start].contains("NO_ACCESS_CONTROL") { return .Some("everybody") }\n',
       '')
mutant('G07', 'node/guard_windows', 'ignore rights we do not know',
       '            _ => ANY_ACCESS\n',
       '            _ => 0\n')
mutant('G08', 'node/guard_windows', 'ignore who may open the files made in a directory',
       'if !inside && has_flag(fields[1], "IO")',
       'if has_flag(fields[1], "IO")')
mutant('G09', 'node/guard_windows', 'ignore entries with a condition',
       '["A", "OA", "XA", "ZA"]',
       '["A", "OA"]')
mutant('G10', 'node/state', 'believe an identity in a directory that everybody can write in',
       '        let shared = mode & 18 != 0\n',
       '        let shared = mode & 18 == 1\n')
mutant('G11', 'node/tap_linux', "run what the user's PATH calls ip",
       '"-i", "PATH=/usr/sbin',
       '"VEIN=/usr/sbin')
# ---- the daemon: the local API ----

mutant('A01', 'node/http', 'answer a page whose name was made to point here',
       '    if !local { fail refusal(403, "the Host header must be 127.0.0.1 or localhost") }\n',
       '    let _ = local\n')
mutant('A02', 'node/http', 'answer a web page on this machine',
       '    if !local { fail refusal(403, "the Host header must be 127.0.0.1 or localhost") }\n    admit_far(h)?\n',
       '    if !local { fail refusal(403, "the Host header must be 127.0.0.1 or localhost") }\n')
mutant('A03', 'node/http', 'let in everybody when there is no token',
       '!tokens.full.is_empty() && std.crypto.ct_eq(said, tokens.full)',
       'std.crypto.ct_eq(said, tokens.full)')
mutant('A04', 'node/http', 'take the last of two headers with one name',
       '    if slot is .Some(_) { fail refusal(400, "a header appears twice") }\n',
       '')
mutant('A05', 'node/http', 'ignore Transfer-Encoding',
       '        if same_name(name, "transfer-encoding") { fail refusal(411, "send the body with a Content-Length") }\n',
       '')
mutant('A06', 'node/http', 'take a lone line feed inside a header',
       "if (c < 32 && c != '\\t') || c == 127",
       'if c == 127')
mutant('A07', 'node/text', 'take a domain that looks like an option',
       "if !letter && (label == 0 || (c != '-' && c != '.'))",
       "if !letter && c != '-' && c != '.'")
# ---- the daemon: what a network may take ----

mutant('H01', 'node/lan', 'take a route through one of our networks for the LAN',
       'if is_link_name(w[0]) { inner.push(c) } else { near.push(c) }',
       'near.push(c)')
mutant('H02', 'node/lan', 'count every place without a gateway as a subnet of ours',
       '&& own.any({ ip => is_plain(ip) && link.contains(ip) })',
       '&& own.any({ ip => is_plain(ip) })')
mutant('H03', 'node/lan', 'miss IPv6 subnets when DHCPv6 gave the address',
       'if flags & 2 != 0 { gateways.push(via) } else { near.push(vein.Cidr { ip: to, prefix: std.num.min(prefix, 255).to_u8() }) }',
       'if flags & 2 != 0 { gateways.push(via) }')
mutant('H04', 'node/lan', 'forget the gateways',
       '    for via in gateways { add_gateway(mut u, via) }\n',
       '')
mutant('H05', 'node/settings', 'protect the guess instead of the subnet',
       '    let u = around.clone()\n',
       '    let u = vein.Underlay { links: [], ..around.clone() }\n')
mutant('H06', 'node/settings', 'protect nothing around an address whose subnet is unknown',
       '        if e.is_v4() { u.links.push(vein.Cidr { ip: base, prefix: 120 }) }\n',
       '')

# ---- streams ----

mutant('K01', 'streams', 'follow a client to UDP as soon as it tries it',
       'plain.len > 0 && plain[0] == PROBE && !from.is_stream()',
       'false && plain[0] == PROBE && !from.is_stream()')
mutant('K02', 'post', 'tell peers nothing when UDP works again',
       '    p.back_at = now\n    p.reoffer = true\n', '    p.back_at = now\n')
mutant('K03', 'streams', 'keep a connection on which the heart is silent',
       'return late + STREAM_LATE > t',
       'return true')
mutant('K04', 'streams', 'stay on UDP when it fails again',
       '        if n.peers[at].post.mute != 0 && n.peers[at].post.mute + FALL_AGAIN <= t { fall_back(mut n, i, t) }\n', '')
mutant('K05', 'streams', 'take an answer over TCP for one over UDP',
       '    if from.is_stream() { return }\n',
       '')
mutant('K06', 'streams', 'connect although one heart answers over UDP',
       '    for p in n.peers { if is_lifeline(p) && !is_cut_off(p, now.mono) { return list } }\n',
       '')
mutant('K07', 'engine', 'let a datagram claim to come from a connection',
       '    if from.is_stream() || n.is_ignored(from) { return }\n',
       '    if n.is_ignored(from) { return }\n')
mutant('K08', 'engine', 'probe a made-up endpoint a peer names',
       'if e.port == 0 || e.is_stream() { return false }',
       'if e.port == 0 { return false }')
mutant('K09', 'engine', 'count all connections as one address',
       'if route is .Direct(e) && !e.is_v4() && !e.is_stream() {',
       'if route is .Direct(e) && !e.is_v4() {')
mutant('K10', 'engine', 'send to an interface the user wants left alone',
       '    if n.is_ignored(e) { return true }\n',
       '')
mutant('K11', 'engine', 'listen to an interface the user wants left alone',
       '    if from.is_stream() || n.is_ignored(from) { return }\n',
       '    if from.is_stream() { return }\n')
mutant('K12', 'streams', 'wait for the direct path first and for the hearts after it',
       'if !is_lifeline(n.peers[i]) { n.peers[i].path.doubt }', 'if !is_lifeline(n.peers[i]) { 0 }')
mutant('K13', 'streams', 'wait for one heart after the other',
       '|| mute + DOUBT_AFTER > t { 0 } else { mute }',
       '|| mute + DOUBT_AFTER > t { 0 } else { 0 }')
mutant('K14', 'streams', 'ask the hearts again and again while a path is silent',
       'if !n.peers[at].post.fallen && n.peers[at].post.probed < since {', 'if !n.peers[at].post.fallen {')
mutant('K15', 'streams', 'take a short loss for blocked UDP',
       'priv const FALL_AFTER: u64 = 5 * SECOND',
       'priv const FALL_AFTER: u64 = 2 * SECOND')
mutant('K16', 'node/tcp', 'wait a second before the next place of a heart',
       'priv const DIAL_GAP: u64 = 250 * vein.MILLI',
       'priv const DIAL_GAP: u64 = vein.SECOND')

# ---- when a path dies ----

mutant('D01', 'path', 'leave a path after one lost packet',
       'p.doubt != 0 && p.doubt + vein.PATH_QUIET + p.rtt <= t', 'p.doubt != 0')
mutant('D02', 'paths', 'do not wonder when nothing comes back',
       '(quiet && spoke) || (late',
       '(late')
mutant('D03', 'paths', 'do not follow a peer that has left the path',
       '    if !punches(n, i) || !direct_alive(n, i, t) { return }\n    // Both',
       '    if t > 0 { return }\n    // Both')
mutant('D04', 'paths', 'use the second path as soon as it is faster once',
       'n.peers[at].path.spare.wins >= SPARE_WINS', 'n.peers[at].path.spare.wins >= 1')
mutant('D05', 'path', 'take the second path without having asked it',
       'p.spare.at is .Some(_) && p.spare.ack >= p.doubt }', 'p.spare.at is .Some(_) }')
mutant('D06', 'paths', 'take another port of the same machine for a second path',
       '(e.ip != b.ip || card_of(n, e) != card_of(n, b))',
       '(e != b || card_of(n, e) != card_of(n, b))')
mutant('D08', 'paths', 'ask one that only listens as often as one that talks',
       'if spoke { PATH_QUIET } else { PATH_QUIET_LISTENER }',
       'PATH_QUIET')
mutant('D09', 'paths', 'wait until the path is given up before a heart is used',
       'p.path.is_doubted(t) && heart != NONE', 'false && heart != NONE')
mutant('D10', 'path', 'forget the path that was left',
       'missed: if works { 0 } else { vein.SPARE_TRIES }, died: !works }', 'missed: 0, wins: 4 }')
mutant('D14', 'path', 'count the wins of the second path, but not in a row',
       '    if p.spare.missed > 0 { p.spare.wins = 0 }\n', '')
mutant('D19', 'path', 'let a path expire that has only just been taken',
       '    p.direct_ack = t\n    p.next_probe = if ack + vein.SECOND <= t { t } else { t + vein.DIRECT_PROBE }\n', '    p.direct_ack = ack\n    p.next_probe = t + vein.DIRECT_PROBE\n')
mutant('D20', 'paths', 'do nothing when a peer leaves right after we have moved',
       'MOVE_REST > t && !(n.peers[at].path.together && !lesser) { n.peers[at].path.begin_doubt(t); return }', 'MOVE_REST > t && !(n.peers[at].path.together && !lesser) { return }')
mutant('D24', 'paths', 'follow nobody for 2 s, also when both have come together since',
       ' && !(n.peers[at].path.together && !lesser) { n.peers[at].path.begin_doubt', ' { n.peers[at].path.begin_doubt')
mutant('D25', 'path', 'take a frame that was still on its way for a peer that is with us',
       'if !p.together && p.moved_at + p.rtt + vein.PATH_QUIET <= t { p.together = true }', 'p.together = true')
mutant('D27', 'paths', 'go along to a card that the system does not use, just after we came from there',
       '!(n.peers[at].path.together && !lesser)', '!n.peers[at].path.together')
mutant('D28', 'path', 'forget the places inside of our networks with a peer that we share none with any more',
       '    p.candidates.clear()\n}', '    let _ = p.take_places()\n}')
mutant('D29', 'path', 'take a silent heart for a good one when we leave a network that it is in too',
       '    if p.direct is .Some(_) { p.lose() }\n', '    p.lose()\n')
mutant('D26', 'engine', 'use a heart until the next tick though the second path answers',
       '    if direct && p.path.is_turning(now) { return .Some(Route.Direct(p.path.spare.at?)) }\n', '')
mutant('D17', 'paths', 'let the two sides use different paths',
       '    n.peers[at].path.note_apart(t)\n', '    if t > 0 { return }\n')
mutant('D18', 'paths', 'let both sides follow at the same moment',
       'is .Less { JOIN_FIRST } else { JOIN_LAST }',
       'is .Less { JOIN_FIRST } else { JOIN_FIRST }')
mutant('D16', 'path', 'count each of many answers at one moment as a win',
       ' else if p.spare.won + gap <= t {', ' else {')
mutant('D15', 'paths', 'go back at once to a path that has died',
       'if known { looking && !n.peers[at].path.spare.died }', 'if known { looking }')
mutant('D21', 'engine', 'send to a heart that does not answer although a direct path has worked',
       'let lost = heart == NONE || owes_answer(n.peers[heart.to_u64()], now)',
       'let lost = heart == NONE')
mutant('D11', 'engine', 'keep a second path that leads into a network of ours',
       '        if n.peers[i].path.spare.at is .Some(e) && is_overlay(n, e) { n.peers[i].path.drop_spare() }\n', '')
mutant('D12', 'path', 'let a frame keep a path alive',
       'p.direct is .Some(_) && p.direct_ack + ttl > t && (p.direct_late == 0', 'p.direct is .Some(_) && p.direct_ack + ttl > t && (p.on_it || p.direct_late == 0')
mutant('D13', 'paths', 'follow a peer again and again',
       '    if n.peers[at].path.moved_at + MOVE_REST > t && !(n.peers[at].path.together && !lesser) { n.peers[at].path.begin_doubt(t); return }\n', '')

# ---- more than one way out ----

mutant('I01', 'lanes', 'leave the card of the system for a faster one',
       'if l.reserve { 0 } else if l.card == n.main.card { 2 } else { 1 }',
       'if l.reserve { 0 } else { 1 }')
mutant('I02', 'lanes', 'use a card for emergencies all the time',
       'l.card != n.main.card && (!l.reserve || n.reserve_on)',
       'l.card != n.main.card')
mutant('I03', 'engine', 'answer over a card for emergencies that rests',
       '            if leads_inside(n, to) || is_shut(n, to.lane) { return false }\n            let start = out.data.len()\n            let sent',
       '            if leads_inside(n, to) { return false }\n            let start = out.data.len()\n            let sent')
mutant('I04', 'lanes', 'take two lanes on one card for two ways',
       'l.card != n.main.card && (!l.reserve',
       '(!l.reserve')
mutant('I05', 'lanes', 'ask hearts over other cards when nobody talks',
       '        if !late && !n.talks && !better { continue }\n',
       '')
mutant('I06', 'lanes', 'leave the heart where it heard us last',
       '    if sent || (late && n.peers[at].post.probed + DOUBT_EVERY <= t) { n.peers[at].post.ask_soon() }\n', '')
mutant('I07', 'lanes', 'change the lane of a heart after one lost packet',
       'if asked != 0 && asked + 2 * step <= t { asked } else { 0 }',
       'asked')
mutant('I08', 'lanes', 'never let a card for emergencies rest',
       '    n.reserve_on = false\n    drop_lanes(',
       '    drop_lanes(')
mutant('I09', 'lanes', 'keep paths over a card that is gone',
       'if n.peers[i].path.direct is .Some(e) && is_shut(n, e.lane) {', 'if n.peers[i].path.direct is .Some(e) && false && is_shut(n, e.lane) {')
mutant('I10', 'lanes', 'do not tell peers when the way to a heart changes',
       '    offer_again(mut n, now, mut out)\n}\n\n/// The places',
       '}\n\n/// The places')
mutant('I11', 'lanes', 'say hello on the main card only',
       'n.peers[at].post.homes.len() * (1 + n.lanes.len())', 'n.peers[at].post.homes.len()')
mutant('I12', 'engine', 'let the peer guess where we are on another card',
       '            if w.seen[1] is .Some(e) && !four.contains(e) { four.push(e) }\n',
       '')
mutant('I13', 'engine', 'wait for the next look at a heart that has gone quiet',
       'let quiet = n.peers[at].path.sent != 0', 'let quiet = false && n.peers[at].path.sent != 0')

mutant('I14', 'engine', 'wait for a heart although none answers, and look nowhere else',
       '        if busy && is_on_its_own(n, i, t) { probe_all(mut n, i, now, mut out) }\n',
       '')
mutant('I15', 'engine', 'send handshakes only where the peer was last when no heart answers',
       'if n.peers[at].line.tries > 1 && punches(n, i) && is_on_its_own(n, i, now.mono) {', 'if false {')
mutant('VP01', 'node/exits', 'take a VPN with routes of its own for the ordinary way',
       'if !ways.any({ w => w.index == i && w.cost == low && !is_inner_card(w.name) }) { return false }',
       '{}')
mutant('VP02', 'node/exits', 'look at IPv4 only',
       'for six in [false, true] {',
       'for six in [false] {')
mutant('VP03', 'node/exits', 'go on when a network of ours hides the way out',
       '        if hidden && !seen { return false }\n',
       '')
mutant('VP04', 'node/exits', 'go on when nothing goes out though there is a route',
       'if !ways.is_empty() { return false }',
       '{}')
mutant('VP05', 'node/cards', 'send without asking whether a VPN has come up',
       'if c.asker.ask(to) != c.answers[k] { c.halted = true; return false }',
       '{}')
mutant('VP06', 'node/cards', 'let a full batch leave unasked',
       '        if c.list[i].udp.queued == UDP_BATCH { c.flush() }\n',
       '')
mutant('VP07', 'node/cards', 'send short packets unasked',
       'if short { if c.may_send() {',
       'if short { if true {')
mutant('VP08', 'node/exits', 'take a heart in a LAN for one on the internet',
       '!is_internet(e.ip) || count',
       'false || count')

# ---- rows of datagrams on Linux ----

mutant('RW01', 'node/udp', 'send rows to a Linux that damages them',
       '    !(numbers[0] == 7 && (',
       '    !(false && (')
mutant('RW02', 'node/udp', 'take 7.1.4 for a good one',
       'numbers[1] == 1 && patch <= 4',
       'numbers[1] == 1 && patch < 4')
mutant('RW03', 'node/udp', 'send rows to a system that nobody knows',
       'if numbers.len() < 2 { return false }',
       'if numbers.len() < 2 { return true }')
mutant('RW04', 'node/conf', 'send rows although the file says no',
       'c.send_rows ?? sends',
       'c.send_rows.is_some() || sends')

# ---- who may ask what, and the queue behind the Windows driver ----

mutant('A08', 'node/invite', 'take an invite that was cut off',
       '    if parts.len() != end + 1 || !parts[end].is_empty() {',
       '    if parts.len() < 4 {')
mutant('A09', 'node/http', 'let any host name ask',
       '    admit_local(h)?\n    access_of(h, tokens)?',
       '    access_of(h, tokens)?')
mutant('A10', 'node/http', 'let web pages ask at the listener for other machines',
       '    if h.origin is .Some(_) { fail refusal(403, "web pages may not use this") }\n',
       '')
mutant('A11', 'node/http', 'take one of two tokens that differ',
       '    if h.token is .Some(t) && !std.crypto.ct_eq(t, bearer) { fail refusal(400, "the two headers have different tokens") }\n',
       '')
mutant('A12', 'node/api', 'let the controller token change this machine',
       'if access is .Controller && !controller_may(parts[0]) {',
       'if access is .Controller && parts[0].is_empty() {')
mutant('A13', 'node/gate', 'answer every machine that connects',
       'if far_end(fd) is .Some(e) && g.allows(e.ip) {',
       'if far_end(fd) is .Some(_) {')
mutant('A14', 'node/api', 'forget to save that a member was deleted',
       '        if !out.events.contains(vein.Event.HostedChanged(id)) { out.events.push(vein.Event.HostedChanged(id)) }\n',
       '')
mutant('A15', 'node/proof', 'leave the port out of the proof for programs',
       '"vein api v1 $port $nonce"',
       '"vein api v1 $nonce"')
mutant('A16', 'node/proof', 'sign whatever somebody sends as a nonce',
       '    if !is_nonce(n) { fail',
       '    if n.is_empty() { fail')
mutant('A17', 'node/proof', 'take the node at another port for the one that was asked',
       'if at == port { .Yes } else { .Elsewhere { port: at } }',
       'if at == port || right { .Yes } else { .Elsewhere { port: at } }')
mutant('A18', 'node/console_link', 'believe a proof for ever',
       ' && now < k.since + PROOF_GOOD',
       ' && k.since <= now')
mutant('A19', 'node/console_link', 'give the token to a node that proves nothing',
       'if a.0 == 401 || a.0 == 404 { return .Some(old) }',
       'if a.0 == 401 || a.0 == 404 { return .None }')
mutant('A20', 'node/console_link', 'keep a proof for an address that failed',
       '    l.known = .None\n    if l.fixed',
       '    if l.fixed')
mutant('A21', 'node/places', 'let clients that do not read take every place',
       'if chairs.filter({ s => is_guest(s) }).len() > MAX_GUESTS {',
       'if chairs.filter({ s => is_guest(s) }).len() > MAX_CLIENTS {')
mutant('A22', 'node/places', 'take clients on other machines with the full token for the owner',
       's.trusted && (s.remote || !(s.access is .Full))',
       's.trusted && !(s.access is .Full)')
mutant('A23', 'node/places', 'let a guest push out another one that reads',
       'if stranger is .Some(_) || remote { stranger }',
       'if stranger is .Some(_) { stranger }')
mutant('A24', 'node/api', 'keep the settings of a network that could not be joined',
       'if joins { let _ = try forget(d.dir, "networks", id) }; fail e',
       'fail e')
mutant('A25', 'node/api', 'forget the settings of a network that could not be left',
       'if had { let _ = try save_permits(d.dir, d.permits) }; fail e',
       'fail e')
mutant('A26', 'node/api', 'take null for a dns that stays',
       '    if b.dns is .None && !body.is_empty()',
       '    if false && !body.is_empty()')
mutant('A27', 'node/api', 'leave ourselves out when we were forgotten',
       '        if who == n.address() { n.ask_again(id) }\n',
       '')
mutant('A28', 'node/api', 'count only changes that are signed',
       '        n.hosted[h].touch(now.wall)\n',
       '')
mutant('A29', 'node/state', 'refuse to start over a route that an older version took',
       'if taken is .Err(.BadRoute) { h.expected.push(move x) } else if',
       'if')
mutant('A30', 'node/text', 'take a name that nobody can see',
       '    for c in name.chars() { if !is_blank(c) { return } }\n',
       '    if !name.is_empty() { return }\n')
mutant('A31', 'node/text', 'take characters without width in a name',
       ' || (c >= 0x200b && c <= 0x200f)',
       '')
mutant('Q01', 'node/fair_queue', 'drop from the first lane instead of the fattest',
       'if q.lanes[i].bytes > q.lanes[fattest].bytes { fattest = i }',
       'if q.lanes[i].bytes > q.lanes[fattest].bytes { fattest = 0 }')
mutant('Q02', 'node/fair_queue', 'put fragments in lanes by bytes that are not ports',
       '&& f[20] & 0x3f == 0 && f[21] == 0 { ports',
       '{ ports')
mutant('Q03', 'node/fair_queue', 'forget the lane of the ports',
       'if ports != 0 && ports + 4 <= f.len {',
       'if ports != 0 && ports + 4 > f.len {')

# ---- the token of users ----

mutant('U01', 'node/api', 'let a user change the networks this node controls',
       'first == "status" || first == "network" || first == "artery" || first == "newer" || first == "machine" || first == "wake" }',
       'first == "status" || first == "network" || first == "artery" || first == "newer" || first == "machine" || first == "wake" || first == "controller" }')
mutant('U02', 'node/api', 'let a user take away the artery of an administrator',
       'if access is .User && !get { user_graft(id, post, d, n)? }',
       'if access is .User && !get { let _ = try user_graft(id, post, d, n) }')
mutant('U03', 'node/http', 'take the token of users from other machines',
       'access_of(h, Tokens { user: "", full',
       'access_of(h, Tokens { user: tokens.user.clone(), full')
mutant('U04', 'node/app_users', 'keep the token when a user is put out',
       '    remove_file(std.path.join(dir, USER_TOKEN))?\n    let token',
       '    let token')
mutant('U05', 'node/app_users', 'leave the token open to everybody',
       'std.os.fchmod(raw, 0o400)?',
       'std.os.fchmod(raw, 0o444)?')
mutant('U06', 'node/app_users', 'never notice a new token',
       '    d.user_token_until = now + USER_TOKEN_AGE\n',
       '    d.user_token_until = std.u64.MAX\n')
mutant('U07', 'node/app_users', 'stop at what one user wrote into their file',
       'let done = try { if ticket_owner(path)',
       'let done = try { let _ = read_ticket(path)?; if ticket_owner(path)')
mutant('U08', 'node/places', 'take a user for the owner of the machine',
       '!(s.access is .Full)',
       's.access is .Controller')
mutant('U09', 'node/invite', 'name a heart that does not answer before one that does',
       'if good > rank {',
       'if rank == 0 {')
mutant('U10', 'node/app_users', 'read the copy of another user',
       'if std.os.current_euid() is .Some(me) { [ticket_path(app, "$me")] } else {',
       'if false { [] } else {')
mutant('U11', 'node/app_users', 'work in a directory that somebody else made',
       '(try guarded_path(app, false)).is_ok()',
       'true')
mutant('U12', 'node/app_users', 'keep the mode of a copy that its user opened to others',
       '    // A file that is there would pass on its mode, and its user may have opened it to others.\n    drop_ticket(path)?\n',
       '')

# ---- versions ----

mutant('V01', 'engine', 'take everything from a peer whose version does not fit',
       '    if n.peers[at].line.fit != .Ok && !(m is .Hello { .. }) { return }\n', '')
mutant('V02', 'engine', 'do not notice that a peer no longer takes our version',
       'else if oldest > PROTOCOL_VERSION { .WeAreTooOld } else if', 'else if')
mutant('V03', 'engine', 'do not notice that a peer is too old',
       'if version < OLDEST_VERSION { .PeerTooOld } else if',
       'if')
mutant('V04', 'wire', 'take fields twice and in any order',
       'if kind <= last || len',
       'if len')
mutant('V05', 'wire', 'take a card of any length',
       '[(FIELD_CARD, CARD_LEN), (FIELD_BOOT, 8)',
       '[(FIELD_BOOT, 8u64)')
mutant('V06', 'engine', 'send the same number at each start',
       '    drbg.fill(mut boot)\n',
       '')
mutant('V08', 'engine', 'have the network saved because a machine says something else about itself',
       'if n.hosted[h].note_claim(who, fields) { n.hosted[h].touch(now.wall) }',
       'if n.hosted[h].note_claim(who, fields) { note_change(mut n, h, now, mut out) }')
mutant('V09', 'wire', 'keep a claim of any length',
       'if v.len() > most { "" } else',
       'if false { "" } else')
mutant('V10', 'node/conf', 'say who we are though vein.conf has a mistake',
       ' || !c.problem.is_empty() { return vein.Claim {} }',
       ' { return vein.Claim {} }')

# ---- what a heart passes on ----

mutant('X01', 'tolls', 'count each key and not each address',
       'std.num.max(all, here)',
       'all')
mutant('X02', 'tolls', 'no limit for all strangers together',
       'std.num.max(all, here)',
       'here')
mutant('X03', 'tolls', 'no limit for one key',
       'std.num.max(mine, std.num.max(all, here))',
       'std.num.max(all, here)')
mutant('X04', 'tolls', 'let long packets use all of an allowance',
       'if bytes <= SHORT_PACKET { TOLL_BURST } else { TOLL_BULK }',
       'TOLL_BURST')
mutant('X05', 'tolls', 'limit our own members too',
       '    if is_ours(n.peers[at]) { return true }\n',
       '')
mutant('X06', 'engine', 'serve strangers although the owner said no',
       ' && serves(n, i, j)\n',
       '\n')
mutant('X07', 'tolls', 'give each IPv6 /64 an allowance of its own',
       'if route is .Direct(e) { place_within(e, 7) }',
       'if route is .Direct(e) { place_within(e, 8) }')
mutant('X08', 'engine', 'say UNREACHABLE without limit',
       '            if !may_answer(mut n, i, dst.b.len(), now.mono) { return }\n',
       '')
mutant('X09', 'tolls', 'forget what each address owes once a second',
       'known ?? n.tolls.places_before.get_cloned(place) ?? 0',
       'known ?? 0')

# ---- strangers in an open network ----

mutant('J01', 'joins', 'sign a revision for each stranger',
       'n.hosted[h].turned + JOIN_EVERY > now.mono',
       'n.hosted[h].turned > now.mono')
mutant('J02', 'joins', 'let one address take every place',
       '    wide >= wide_share(',
       '    wide >= 9 * wide_share(')
mutant('J03', 'joins', 'do not count IPv6 by /64',
       ' || (from.near != from.wide && near >= share_of(h, PART_NEAR))',
       '')
mutant('J04', 'joins', 'forget that a small subnet has fewer places',
       'std.num.min(h.most_members(), host_bits(h.v4_prefix).to_u64() - 1)',
       'h.most_members()')
mutant('J05', 'joins', 'take the machine that runs the network for a stranger',
       'h.applicants[i].key != by.public',
       'true')
mutant('J06', 'joins', 'drop a stranger whose address is a gateway',
       ' && !is_counted_on(h, a)',
       '')
mutant('J07', 'joins', 'drop strangers from a private network',
       '    h.open && h.stranger_hours != 0 && a.stranger',
       '    h.stranger_hours != 0 && a.stranger')
mutant('J08', 'joins', 'count time in which the hearts are silent',
       '    if !n.hearts.is_empty() && !n.hearts.any({ r => heart_alive(n, r, now) }) { return false }\n',
       '')
mutant('J09', 'joins', 'count time in which nobody was heard',
       '    n.peers.any({ p => p.live && p.line.last_rx != 0 && p.line.last_rx + DEAF_AFTER > now })', '    true')
mutant('J10', 'joins', 'believe a place from any heart',
       'if !(sought.1 is .Relay { heart: via, .. } && via == heart) { return }',
       '')
mutant('J11', 'joins', 'take the place from what a packet says',
       'let came = n.peers[at].line.came ?? route', 'let came = route')
mutant('J12', 'joins', 'leave out who could spoil the config for all',
       ' || h.applicants.any({ a => a.authorized && a.mac == .Some(mac) }) { fail .Clash }',
       ' { fail .Clash }')
mutant('J13', 'joins', 'keep relaying without limit for a stranger that is gone',
       'n.peers[i.to_u64()].net.set_member(false)', '{}')
mutant('J14', 'controller', 'drop a stranger that the operator has named',
       '    h.applicants[i].bridge = bridge\n    h.applicants[i].stranger = false\n',
       '    h.applicants[i].bridge = bridge\n')
mutant('J15', 'engine', 'tell everybody where a client is',
       'n.peers[j.to_u64()].dues.spoke_to is .Some(a) && n.peers[at].addr == .Some(a)', 'n.peers[at].addr is .Some(_)')
mutant('J16', 'node/state', 'take somebody for a member who is in no config yet',
       'if h.applicants[i].authorized && !signed.contains(h.applicants[i].key) { h.applicants[i].unsigned = true }',
       '{}')

# ---- what members report ----

mutant('Y01', 'reports', 'report although no route leads through us',
       '    if routes_through(n.networks[k].config[0], me, true) is .None { is.v6 = .None }\n',
       '')
mutant('Y02', 'reports', 'keep what a member says about a route that leads through nobody',
       '        if !h.routes.any({ r => r.via == .Some(via) }) { continue }\n',
       '')
mutant('Y03', 'reports', 'hear one that is not a member',
       '    if !h.is_member(who) { return }\n',
       '')
mutant('Y04', 'reports', 'believe an old answer for ever',
       'if h.heard[k].at + REPORT_TTL > now {',
       'if true {')
mutant('Y05', 'controller', 'keep an answer when the route or the member is gone',
       '    h.drop_heard()\n',
       '')
mutant('Y07', 'reports', 'keep one more answer with each report',
       '        h.heard.retain({ a => a.via != via })\n',
       '')
mutant('Y08', 'reports', 'say it only once',
       ' && n.networks[k].reported + REPORT_EVERY > now.mono',
       '')
mutant('Y09', 'node/conf', 'report though vein.conf has a mistake',
       '{ c.reports && c.problem.is_empty() }',
       '{ c.reports }')
mutant('Y10', 'node/forwarding', 'report though the owner does not want it',
       '        if may { for p in list',
       '        if true { for p in list')
# ---- how members reach each other ----

mutant('LR01', 'links', 'report although the network does not ask',
       ' && n.networks[k].config[0].ask_links }',
       ' }')
mutant('LR02', 'links', 'report although the owner refuses',
       '{ n.tells_links && !n.networks[k]',
       '{ !n.networks[k]')
mutant('LR03', 'links', 'name those we talked to long ago',
       ' || talked + BUSY_FOR <= now.mono { continue }',
       ' { continue }')
mutant('LR04', 'links', 'send all reports at the same moment',
       '{ n.networks[k].links_due = t + turn }',
       '{ n.networks[k].links_due = t }')
mutant('LR06', 'links', 'hear one that is not a member, or a network that does not ask',
       '    if !h.ask_links || !h.is_member(who) { return }\n',
       '')
mutant('LR07', 'links', 'take a report as often as one comes',
       '    if had is .Some(t) && h.told[t].at + LINKS_REST > now { return }\n',
       '')
mutant('LR08', 'links', 'keep each report beside the one before',
       'if had is .Some(t) { h.told[t] = move told } else { h.told.push(move told) }',
       'h.told.push(move told)')
mutant('LR09', 'links', 'keep what is said about somebody who is no member',
       'if h.find(l.peer) is .Some(p) && h.applicants[p].authorized { good.push(l) }',
       'good.push(l)')
mutant('LR10', 'links', 'count somebody twice who is named twice',
       ' || good.any({ g => g.peer == l.peer })',
       '')
mutant('LR11', 'links', 'believe an old report for ever',
       '        if t.at + REPORT_TTL <= now { continue }\n',
       '')
mutant('LR12', 'controller', 'keep what somebody said who is put out',
       '    h.drop_told()\n',
       '')
mutant('LR13', 'links', 'keep what was said when the network does not ask any more',
       '    if !on { h.told.clear() }\n',
       '')
mutant('LR14', 'links', 'read more links than one report may have',
       ' || v.len() > 2 + MAX_LINKS * LINK_LEN',
       '')
mutant('LR15', 'links', 'believe that more was lost than was sent',
       '        if l.asked > 64 || l.lost > l.asked { l.asked = 0; l.lost = 0 }\n',
       '')
mutant('LR16', 'engine', 'count the quick questions after a lost one too',
       '            if !late && n.probes.len() > 0 { n.peers[at].path.count_probe', '            if n.probes.len() > 0 { n.peers[at].path.count_probe')
mutant('LR17', 'path', 'never count a question as lost',
       '    if p.tally.open != 0 { p.tally.settle(true) }\n', '')
mutant('LR18', 'links', 'name those that do not answer first',
       'let rank: u8 = if !l.is_up() { 2 }',
       'let rank: u8 = if !l.is_up() { 0 }')
mutant('LR19', 'netconf', 'turn the network off for whoever does not know that it asks',
       'priv const CHARTER_ASK_LINKS: u16 = 11',
       'priv const CHARTER_ASK_LINKS: u16 = 0x800b')
mutant('LR20', 'node/conf', 'tell whom we talk to though nothing may be reported',
       '{ c.report_links && may_report(c) }',
       '{ c.report_links && c.problem.is_empty() }')
mutant('LR21', 'node/reach', 'call it an answer of both when they differ',
       'if x == y { x } else { Reach.Mixed }',
       'x')
mutant('LR22', 'node/reach', 'complain that a machine which is off does not answer',
       '        if reach == .Lost && !(known[a].online && known[b].online) { continue }\n',
       '')
mutant('LR23', 'engine', 'name whoever we talk to on another network',
       'n.networks[k].ears[member.to_u64()].talked = now.mono\n    send_plain(',
       'for w in 0..n.networks.len() { if n.networks[w].seats.get_cloned(i) is .Some(m) { n.networks[w].ears[m.to_u64()].talked = now.mono } }\n    send_plain(')
mutant('LR24', 'due', 'sleep through the time to report how others are reached',
       'std.num.min(links_due(n, k, t), std.num.min(limit_due(n, k, now), passing_due(n, k, t)))', 'std.num.min(limit_due(n, k, now), passing_due(n, k, t))')
mutant('J17', 'dealings', 'count a stranger each time it asks',
       'd.turned_away.contains(number) || ', '')
mutant('J18', 'dealings', 'remember any number of networks for a peer that was turned away',
       ' || d.turned_away.len() >= MOST_TURNED { return false }', ' { return false }')
mutant('J19', 'engine', 'count those who are on the list as turned away',
       ' && state is .Pending && seat_of(n.hosted[h], who) is .None {',
       ' && state is .Pending {')
mutant('J20', 'joins', 'count each /64 of a /56 that is full',
       'full += if end - i >= wide_share(h, from[i]) { 1 } else { nears }',
       'full += nears + if end - i >= wide_share(h, from[i]) { 1 } else { 0 }')
mutant('J21', 'joins', 'say that shares are full in a private network',
       '    if !h.open { return 0 }\n',
       '')
mutant('J22', 'joins', 'let in a stranger under the MAC of someone who is expected',
       ' || h.expected.any({ e => id.mac(e.addr) == mac })', '')

# ---- an open network that fills up quickly ----

mutant('OF01', 'rush', 'ask for approval although the operator does not want it',
       'if h.approval_in_rush && !h.is_holding()',
       'if !h.is_holding()')
mutant('OF02', 'controller', 'let newcomers in while the network holds',
       '    if !h.open || h.is_holding() { return .Pending }\n',
       '    if !h.open { return .Pending }\n')
mutant('OF03', 'joins', 'let those on the list in while the network holds',
       '    if !h.open || h.is_holding() { return false }\n',
       '    if !h.open { return false }\n')
mutant('OF04', 'rush', 'count strangers for ever',
       ' && h.awake.saturating_sub(at) < RUSH_TIME',
       ' && h.awake >= at')
mutant('OF05', 'rush', 'count those that the operator knows',
       'if a.stranger && a.authorized && a.came',
       'if a.authorized && a.came')
mutant('OF06', 'rush', 'take three for a rush',
       'priv const RUSH_LEAST: u64 = 8',
       'priv const RUSH_LEAST: u64 = 3')
mutant('OF07', 'rush', 'forget that a small subnet has fewer places',
       'std.num.min(h.most_members().saturating_sub(seats_taken(h)), addresses)',
       'h.most_members().saturating_sub(seats_taken(h))')
mutant('OF08', 'rush', 'hold again at once after the operator has looked',
       '    for i in 0..h.applicants.len() { h.applicants[i].came = .None }\n',
       '')
mutant('OF09', 'controller', 'end a rush when somebody says once more that the network is open',
       '    if open != h.open { forget_rush(mut h) }\n',
       '    forget_rush(mut h)\n')
mutant('OF10', 'engine', 'do not save that a network holds',
       ' || (holds && was_open) {',
       ' {')
mutant('OF11', 'engine', 'write to the disk for each one that waits in a rush',
       '&& holds && !was_open && state is .Pending {',
       '&& false {')
mutant('OF12', 'node/state', 'let a restart end a rush',
       '        h.held_since = sane(f.held_since)\n',
       '')
mutant('OF13', 'controller', 'drop those who wait when somebody says once more that the network is open',
       '    if open && !h.is_holding() {',
       '    if open {')
mutant('OF14', 'node/api', 'say nothing among the problems when a network holds',
       '    for h in n.hosted { if h.is_holding() { list.push(rush_text(h)) } }\n',
       '')

# ---- the network for games ----

mutant('Z01', 'node/settings', 'have two networks for games',
       '{ permits[i].games = false; changed.push(permits[i].net) }',
       '{ changed.push(permits[i].net) }')
mutant('Z02', 'node/system_linux', 'do nothing for the network for games',
       '    if c.games {\n',
       '    if false {\n')

# ---- waking machines ----

mutant('WK01', 'wake', 'wake machines although the owner has not allowed it',
       'if !n.networks[k].may_wake { .NotAllowed }',
       'if false { .NotAllowed }')
mutant('WK02', 'wake', 'take the question from somebody who is not on that network',
       ' || !n.networks[k].seats.contains(i) || !mac.is_card() { return }',
       ' || !mac.is_card() { return }')
mutant('WK03', 'wake', 'let one member use what is for all',
       '!spend(mut whole, WAKE_COST, WAKE_BURST, now.mono) || ',
       '')
mutant('WK04', 'wake', 'have no limit for all members together',
       ' || !spend(mut n.wake_whole, WAKE_COST_ALL, WAKE_BURST_ALL, now.mono)',
       '')
mutant('WK05', 'wake', 'wake once more for each repeat of a question',
       'if n.peers[at].net.waked.txid == txid {', 'if false {')
mutant('WK06', 'wake', 'believe the answer of another member',
       '    if n.peers[i.to_u64()].addr != .Some(n.asks[a].who) { return }\n',
       '')
mutant('WK08', 'wake', 'remember any number of requests',
       '    let .Some(old) = n.asks.find_index({ a => a.state != .Asking }) else { return false }\n',
       '    let .Some(old) = n.asks.find_index({ a => a.state != .Asking }) else { return true }\n')
mutant('WK09', 'node/api', 'forget what the owner allowed when another setting changes',
       'let wake = b.allow_wake ?? had_wake',
       'let wake = b.allow_wake ?? false')
mutant('WK10', 'node/wake', 'send the packet to a LAN that this machine is not on',
       '        let .Some(i) = own.find_index({ e => l.contains(e.ip) }) else { continue }\n',
       '        let i: u64 = 0\n')

# ---- our own hearts first ----

mutant('OH01', 'engine', 'take the nearest heart, whoever runs it',
       '    if own != is_own(n.peers[b.to_u64()]) { return own }\n', '')
mutant('OH02', 'engine', 'forget that a heart set by hand is our own',
       '{ p.post.artery || !p.post.hand.is_empty() }', '{ p.post.artery }')
mutant('OH03', 'engine', 'stay with a heart of the aorta when our own is back',
       ' || is_own(n.peers[best.to_u64()]) != is_own(n.peers[via.to_u64()]) { return best }', ' { return best }')
mutant('OH04', 'engine', 'let what comes late in the session before say where the peer is',
       'if slot != n.peers[at].line.previous { n.peers[at].path.go_via(heart) }', 'n.peers[at].path.go_via(heart)')
mutant('OH05', 'engine', 'wait for an answer when a heart says that the peer is not there',
       'let tried = n.peers[j.to_u64()].line.pending != NONE && n.peers[j.to_u64()].line.pending_via == i', 'let tried = false')
mutant('OH06', 'engine', 'ask the first heart again and again',
       '    if next == NONE { first } else { next }\n', '    first\n')
mutant('OH07', 'node/vessels', 'load the aorta all the same',
       'if !own_only && read_bytes_if_there(path)? is .Some(signed) {', 'if read_bytes_if_there(path)? is .Some(signed) {')
mutant('OH08', 'node/conf', 'use the aorta when the file has a mistake',
       'Conf { own_hearts_only: own, problem', 'Conf { own_hearts_only: false, problem')
mutant('OH09', 'engine', 'wait for the renewal when our own heart comes',
       ' || (in_use && goes_home(n, i, t)) {', ' {')
mutant('OH10', 'engine', 'open one session after the other when our own heart has come',
       'if since != 0 && p.line.pending_sent < turn { turn }', 'if since != 0 { turn }')
mutant('OH11', 'engine', 'take the move to our own heart for one more try of what was refused before',
       '    if goes_home(n, i, now.mono) { n.peers[at].line.try_anew() }\n', '')

# ---- invites without an artery ----

mutant('IV01', 'node/invite', 'give an invite with the aorta although there is an artery',
       'if w.kind is .Aorta { if rank == 0 { best', 'if w.kind is .Aorta { if true { rank = 9; best')
mutant('IV02', 'node/invite', 'say nothing about another aorta',
       '    if aorta != id { return', '    if false { return')
mutant('IV03', 'node/asked', 'join all the same without the aorta of the invite',
       'if !problem.is_empty() && link_at(d.links, i.net) is .None { fail BadText { message: problem } }', 'let _ = problem')

# ---- a heart for many ----

mutant('HM01', 'engine', 'keep one that has spoken since on the list of those to go',
       ' || p.line.last_rx != v.heard { continue }', ' { continue }')
mutant('HM02', 'engine', 'push out whoever is quiet, however many come from one address',
       'if a.0 != b.0 { b.0.cmp(a.0) } else if a.1 != b.1', 'if a.1 != b.1')
mutant('HM03', 'engine', 'keep the room of 4096 whatever the owner says',
       'n.peers.len() - n.free_peers.len() >= n.places() &&', 'n.peers.len() - n.free_peers.len() >= DEFAULT_ROOM &&')
mutant('HM04', 'engine', 'find only the first 16384 sessions',
       'let at = index & SLOT_MASK', 'let at = index & 0x3fff')
mutant('HM05', 'engine', 'take packets from a blocked address',
       '    if n.turns_away(from) { n.blocked_packets += 1; return }\n', '')
mutant('HM06', 'blocked', 'pass on to a client that is blocked now',
       'if may_evict(n.peers[i]) { drop_peer(mut n, i.to_u32()); continue }', 'if may_evict(n.peers[i]) { continue }')
mutant('HM07', 'blocked', 'forget a range that begins in another one',
       '            if std.bytes.cmp(s.last, n.blocked[k - 1].last) is .Greater { n.blocked[k - 1].last = s.last }\n', '            let _ = k\n')
mutant('HM08', 'node/blocked', 'block a heart that this node uses',
       'if place.contains(e.ip) { fail', 'if false { fail')
mutant('HM09', 'node/blocked', 'say that a range is blocked although it could not be saved',
       '    save_blocked(d.dir, next)?\n    d.blocked = move next\n', '    d.blocked = move next\n    save_blocked(d.dir, d.blocked)?\n')

# ---- what a heart learns ----

mutant('HL01', 'node/daemon', 'write a diary of the clients of a heart',
       '.PeerUp(a) if n.knows(a) => "$a is up"', '.PeerUp(a) => "$a is up"')
mutant('HL02', 'engine', 'tell every heart about all arteries',
       ' for o in n.grafts if may_give(o, x, a)]', ' for o in n.grafts if may_give(o, x, a) || true]')
mutant('HL03', 'engine', 'keep where a client was after it is gone',
       '    n.peers[at] = Peer { live: false, x: nobody, line: vein.session.Line.new(nobody) }\n', '    let was = n.peers[at].path.direct\n    n.peers[at] = Peer { live: false, x: nobody, line: vein.session.Line.new(nobody) }\n    if was is .Some(e) { n.peers[at].path.follow(e, 0) }\n')
mutant('HL04', 'tolls', 'remember the addresses of the last second until the next packet',
       '        n.tolls.places.clear()\n        n.tolls.places_before.clear()\n', '        let _ = now\n')
mutant('HL05', 'engine', 'take whoever asks to join for somebody we know',
       'a.authorized && a.addr == who', 'a.addr == who')

# ---- without any heart ----

mutant('AL01', 'alone', 'wait until somebody wants to talk',
       'if n.calls.is_empty() && n.next_round <= t {', 'if false {')
mutant('AL02', 'alone', 'call although a heart answers',
       'if n.is_heart || n.hearts.any({ r => heart_answers(n, r, t) }) {', 'if n.is_heart {')
mutant('AL03', 'alone', 'forget the places with a restart',
       '        n.peers[at].path.remember(on_main(r.at), r.reached)\n', '        n.peers[at].path.reach(r.reached)\n')
mutant('AL04', 'alone', 'remember a place for somebody who is no member',
       'if !(n.peers[at].net.shared || may_free_us(n, n.peers[at])) || n.peers[at].post.heart ||', 'if n.peers[at].post.heart ||')
mutant('AL05', 'alone', 'answer where the peer was before, and not where it is',
       '    add_candidate(mut n, i, from)\n    probe(mut n, i, from, now, mut out)\n', '')
mutant('AL06', 'alone', 'hand over arteries to members as well',
       '{ o.kind is .Aorta && n.peers[i.to_u64()].net.shared }', '{ n.peers[i.to_u64()].net.shared }')
mutant('AL07', 'alone', 'never ask a member for the aorta',
       '    ask_for_aorta(mut n, i, now, mut out)\n}', '}')
mutant('AL10', 'post', 'ask a member for the aorta once and never again',
       'const AORTA_ASKS: u8 = 5', 'const AORTA_ASKS: u8 = 1')
mutant('AL11', 'alone', 'ask a member that has nothing newer for ever',
       ' || p.post.aorta_asks >= vein.hearts.AORTA_ASKS || ', ' || ')
mutant('AL12', 'alone', 'go on with the old count when a heart was there meanwhile',
       '        if n.alone_since != 0 { for i in 0..n.peers.len() { n.peers[i].post.stop_asking() } }\n', '')
mutant('AL13', 'alone', 'call nobody for a minute after a frame that never got through',
       ' || (is_busy(n, i, now.mono) && (usable(n, p.line.current, now.mono) || !p.line.waiting.is_empty()))', ' || is_busy(n, i, now.mono)')
mutant('AL14', 'line', 'forget a handshake that went straight to the peer when a heart refuses it',
       '    if l.pending_straight { l.pending_refused = true }\n    l.pending_straight\n', '    false\n')
mutant('AL15', 'line', 'wait for the answer to a handshake that a heart has refused',
       '    if l.pending_straight { l.pending_refused = true }\n', '')
mutant('AL16', 'engine', 'let a heart refuse the same handshake again and again',
       ' && n.peers[j.to_u64()].line.pending_via == i && !n.peers[j.to_u64()].line.pending_refused', ' && n.peers[j.to_u64()].line.pending_via == i')
mutant('AL08', 'node/remembered', 'keep whoever is put out until the next time the file is written',
       'let gone = d.remembered.any({ r => !n.knows(r.who) })', 'let gone = false')
mutant('AL09', 'node/remembered', 'write the file whenever something is new',
       '!(moved && d.next_remember <= now)', '!moved')

# ---- parts ----

mutant('B01', 'parts', 'keep the pieces of any number of peers',
       'priv const MAX_SHELVES: u64 = 256',
       'priv const MAX_SHELVES: u64 = 100_000')
mutant('B02', 'parts', 'let a piece wait for ever',
       'x.session == p.session && x.since + PIECE_TTL > now',
       'x.session == p.session')
mutant('B03', 'parts', 'put pieces of two sessions together',
       'x.taken && x.session == p.session',
       'x.taken')
mutant('B04', 'parts', 'put pieces of frames of two sizes together',
       ' && x.size == p.size',
       '')
mutant('B05', 'parts', 'let a late piece push out one of a later frame',
       '        if x.number.wrapping_sub(p.number) < 0x8000_0000 { return false }\n',
       '')
mutant('B06', 'parts', 'never give the memory back',
       ' && s.list[i].used + SHELF_TTL < now { clear',
       ' && false { clear')
mutant('B07', 'parts', 'take the place of the peer that sent last',
       's.list[i].used < s.list[at].used',
       's.list[i].used > s.list[at].used')
mutant('B08', 'engine', 'keep pieces from who is not a member',
       '    if seat_by_tag(n, i, p.tag) is .None { return }\n',
       '')
mutant('B10', 'engine', 'send waiting pieces to a member that was put out',
       '|| !is_frame(plain[0]) { return true }',
       '|| plain[0] != FRAME { return true }')
mutant('B11', 'wire', 'take a piece of any length',
       ' || r.remaining() != piece_len(size.to_u64(), piece == 1)',
       '')
mutant('B12', 'engine', 'say nothing of frames that were too long',
       '    n.networks[k].long_at = now.mono\n',
       '')
mutant('B13', 'node/settings', 'leave the interface of a bridge at the MTU of the network',
       '        if m.key == me && m.bridge { s.mtu = vein.l2.carried(c.mtu) }\n',
       '')
mutant('B14', 'engine', 'do not miss an answer to a long frame',
       'if plain.len > 0 && is_frame(plain[0]) { note_frame_sent(',
       'if plain.len > 0 && plain[0] == FRAME { note_frame_sent(')
mutant('B15', 'engine', 'do not take a long frame for a sign of life of its path',
       '            note_frame_from(mut n, i, route, now, mut out)\n            on_piece(',
       '            on_piece(')
mutant('B16', 'engine', 'keep the pieces of a peer that is forgotten',
       '    n.shelves.drop(i, n.peers[at].shelf)\n',
       '')

# ---- groups ----

mutant('GR01', 'engine', 'send multicast to everybody',
       '.Group(g) => n.networks[k].config[0].members[m].bridge || may_want(n, k, m, g, now)',
       '.Group(_) => true')
mutant('GR02', 'engine', 'send a bridge only what it asks for',
       '.Group(g) => n.networks[k].config[0].members[m].bridge || may_want(',
       '.Group(g) => may_want(')
mutant('GR03', 'engine', 'believe for ever what a member said',
       '    n.networks[k].ears[m].wants(g, now) || !carries(n, n.networks[k].peers[m], now)\n',
       '    n.networks[k].ears[m].wants(g, now)\n')
mutant('GR04', 'groups', 'send nothing to a member that never said',
       '!e.known || e.all || ',
       'e.all || ')
mutant('GR05', 'groups', 'let old news undo what is new',
       '    if e.known && e.boot == boot && e.number.wrapping_sub(number) < 0x8000_0000 { return }\n',
       '')
mutant('GR06', 'groups', 'tell each thing once, heard or not',
       'priv const TELL_TRIES: u32 = 6',
       'priv const TELL_TRIES: u32 = 1')
mutant('GR07', 'groups', 'go on telling what was heard',
       'if e.heard == .Some(number) || e.next > now || e.tries >= TELL_TRIES { return false }',
       'if e.next > now { return false }')
mutant('GR08', 'groups', 'take back a group at once',
       's.1 + LINGER > now',
       's.1 + 1 > now')
mutant('GR09', 'groups', 'leave out the groups above the most that a message holds',
       'w.all_until > now || w.seen.len() > MAX_GROUPS',
       'w.all_until > now')
mutant('GR11', 'engine', 'mix up what members said when the list changes',
       'if kept is .Some(e) { std.mem.take(mut old_ears[e.to_u64()]) } else { Ear {} }',
       'if kept is .Some(e) && old_ears.len() > 9 { std.mem.take(mut old_ears[e.to_u64()]) } else { Ear {} }')
mutant('GR12', 'engine', 'do not count copies',
       'if !(plan is .Unicast(_)) && !n.networks[k].switch.may_copy(',
       'if false && !n.networks[k].switch.may_copy(')
mutant('GR13', 'l2', 'let copies pass without a limit',
       'spend(mut s.copies, count * COPY_COST, COPY_BURST, now)',
       'spend(mut s.copies, 0, COPY_BURST, now)')
mutant('GR14', 'wire', 'take addresses of machines for groups',
       'if mac <= last || raw[6 * i] & 1 == 0 { return .None }',
       'if mac <= last { return .None }')
mutant('GR15', 'node/listening', 'leave out frames for who watches an interface on Linux',
       '    if bits & TAKES_ALL != 0 { return .None }\n',
       '')
mutant('GR16', 'node/listening', 'say the groups of all interfaces of macOS',
       '        if !ours { continue }\n',
       '')
mutant('GR17', 'node/listening', 'leave out frames for who watches an adapter of Windows',
       'std.bytes.load_u32_le(filter, 0) & FILTER_ALL != 0 || ',
       '')
mutant('GR19', 'engine', 'tell others of a group only at the next tick',
       '    // A program that has just joined may be asked something right away.\n    tick_groups(mut n, k, now, mut out)\n',
       '')
mutant('GR20', 'node/listening', 'take every frame of IPv6 for a report',
       '    kind == 0x86dd && frame.len > 62 && frame[20] == 0 && frame[54] == 58',
       '    kind == 0x86dd && frame.len > 62 || frame.len > 62 && frame[20] == 0 && frame[54] == 58')
mutant('GR21', 'engine', 'let an answer in a group miss whoever has just asked there',
       'n.networks[k].ears[m.to_u64()].asks(group, now.mono)',
       'let _ = group')
mutant('GR22', 'groups', 'take whoever once asked in a group for a listener for ever',
       'e.asked[i] == group && e.asked_until[i] > now',
       'e.asked[i] == group && e.asked_until[i] > 0')
mutant('GR23', 'groups', 'forget the group that was asked in last',
       'if e.asked_until[i] < e.asked_until[at] { at = i }',
       'if e.asked_until[i] > e.asked_until[at] { at = i }')


# ---- the pieces of a config ----

mutant('CV01', 'netconf', 'skip the hash of the charter',
       'if charter.to == charter.from || std.crypto.blake2s_256(pieces[charter.from..charter.to]) != head.charter { fail .Value }',
       'if charter.to == charter.from { fail .Value }')
mutant('CV02', 'netconf', 'ignore a field of the charter that must be known',
       '!has_kind(CHARTER_KINDS, f.kind) { return true }',
       '!has_kind(CHARTER_KINDS, f.kind) { return false }')
mutant('CV03', 'netconf', 'take a member whose certificate has a field that must be known',
       '            _ => if f.kind & MUST_KNOW != 0 { known = false }\n        }\n    }\n    if !known { c.barred',
       '            _ => {}\n        }\n    }\n    if !known { c.barred')
mutant('CV04', 'netconf', 'ignore an unknown condition of a rule',
       'list.any({ x => !has_kind(RULE_KINDS, x.kind) }) { return true }',
       'list.any({ x => !has_kind(RULE_KINDS, x.kind) }) { return false }')
mutant('CV05', 'netconf', 'take a certificate whose address is not that of its keys',
       '|| m.key.addr() != addr { return false }',
       '{ return false }')
mutant('CV06', 'netconf', 'take the pieces of another network',
       ' && b[1] == SUITE && std.bytes.eq(b[2..START_LEN], id.octets())',
       ' && b[1] == SUITE && id.number == id.number')
mutant('CV07', 'netconf', 'take entries in any order',
       'if last is .Some(before) && !(std.bytes.cmp(before.b, addr.b) is .Less) { return .None }',
       '{}')
mutant('CV08', 'engine', 'wait for the pieces of a config as if nobody had to answer',
       '|| plain[0] == NET_FETCH }',
       '}')
mutant('CV09', 'netconf', 'forget the addresses of members we cannot read',
       '        if b.v4 != 0 { v4s.push(b.v4) }\n    }\n    if !routes_ok',
       '    }\n    if !routes_ok')
mutant('CV10', 'netconf', 'give every piece a new date',
       '    if old.len() == piece.len() && std.bytes.eq(old[..date]',
       '    if false && old.len() == piece.len() && std.bytes.eq(old[..date]')
mutant('CV11', 'netconf', 'keep an old piece that says something else',
       '        && std.bytes.eq(old[fields..], piece.view_of()[fields..]) {',
       ' {')
mutant('CV12', 'ledger', 'forget that the charter changed',
       '    if charter { g.changed.push(Change { revision: next, addr: .None }) }\n',
       '    let _ = charter\n')
mutant('CV13', 'ledger', 'claim to know what came before when we do not',
       'if g.known_from == 0 || from < g.known_from || from > revision { return false }',
       'if from > revision { return false }')
mutant('CV14', 'ledger', 'drop half a revision from what is remembered',
       '    g.changed.retain({ x => x.revision > from })\n',
       '    g.changed.retain({ x => x.revision >= from })\n    g.known_from = from - 1\n')
mutant('CV15', 'ledger', 'send the changes of one revision less',
       'if x.revision <= from { made.from = x.revision; continue }',
       'if x.revision <= from + 1 { made.from = x.revision; continue }')
mutant('CV16', 'ledger', 'keep every transfer',
       '    if g.transfers.len() >= g.room {',
       '    if g.transfers.len() >= 10_000 {')
mutant('CV17', 'ledger', 'serve a present config under any revision',
       '    if to != revision || signed.len() <= HEAD_LEN { return .None }',
       '    if signed.len() <= HEAD_LEN { return .None }')
mutant('CV18', 'engine', 'let a head count that we have not asked for after a refusal',
       '    if n.networks[k].refused { return }\n',
       '')
mutant('CV19', 'engine', 'take another config under the revision in force',
       '        if h.revision == head.revision && !h.agrees(head) { report_torn(mut n, k, mut out); return }\n        if head.revision < h.revision',
       '        if head.revision < h.revision')
mutant('CV20', 'engine', 'take another config under the revision we are fetching',
       '            if !quiet { return }\n',
       '')
mutant('CV21', 'engine', 'let an older head replace a fetch',
       '        if head.revision < on.revision { return }\n',
       '')
mutant('CV22', 'engine', 'drop a fetch for every newer head',
       '} else if n.networks[k].fetch[0].heard + 2 * SECOND > now.mono {',
       '} else if false {')
mutant('CV23', 'engine', 'report a torn config every time',
       '    if n.networks[k].torn { return }\n',
       '')
mutant('CV24', 'engine', 'stay on a network whose settings we do not understand',
       '    n.networks[k].config.clear()\n    out.events.push(Event.NetworkDown(n.networks[k].id))\n    settle_peers(mut n, now)\n}\n\n/// The controller says that we are not',
       '    out.events.push(Event.NetworkDown(n.networks[k].id))\n    settle_peers(mut n, now)\n}\n\n/// The controller says that we are not')
mutant('CV25', 'engine', 'do not save a config that is too new for us',
       '    n.networks[k].state = .Outdated\n    n.networks[k].settled = true\n    n.networks[k].signed = signed.to_vec()\n',
       '    n.networks[k].state = .Outdated\n    n.networks[k].settled = true\n    let _ = signed\n')
mutant('CV26', 'engine', 'go on when our own certificate says more than we know',
       '    if c.barred.any({ b => b.addr == a }) {',
       '    if false && c.barred.any({ b => b.addr == a }) {')
mutant('CV27', 'engine', 'give up when the pieces do not fit',
       '    if done.from != 0 {\n        n.networks[k].asked',
       '    if false && done.from != 0 {\n        n.networks[k].asked')
mutant('CV28', 'engine', 'let any peer send NET_PART',
       '    if (if giver == NONE { n.peers[i.to_u64()].addr != .Some(n.networks[k].controller) } else { giver != i }) { return }\n', '')
mutant('CV29', 'l2', 'send frames to a member that we cannot read',
       'return if member == me || member == BARRED { .Drop(.NoRoute) }',
       'return if member == me { .Drop(.NoRoute) }')
mutant('CV30', 'l2', 'answer ARP for a member that we cannot read',
       '    if member == me || member == BARRED { return .None }\n',
       '    if member == me { return .None }\n')
mutant('CV31', 'l2', 'let others use the IPv4 address of a member that we cannot read',
       '        if b.v4 != 0 { s.v4s.push(Row { hi: 0, lo: b.v4.to_u64(), member: BARRED }) }\n',
       '')
mutant('CV32', 'node/state', 'leave a network of version 2 as it is',
       '        if h.revision > 0 && h.signed.is_empty() && (try h.publish(n.identity, now.wall)) is .Ok { h.touch(now.wall); out.events.push(vein.Event.HostedChanged(h.id)) }\n',
       '')
mutant('CV34', 'ledger', 'let a member push out what others are halfway through',
       'let rank = (t.asked + TRANSFER_IDLE <= now, count, t.to == revision)',
       'let rank = (t.asked + TRANSFER_IDLE <= now, count - count, t.to == revision)')
mutant('CV35', 'ledger', 'take pieces for the right ones whatever somebody has',
       't.to == to && t.from <= from && from <= t.last',
       't.to == to && (t.from != 0 || from == 0)')
mutant('CV36', 'engine', 'let approvals wait for the next question',
       '    if had || !(status is .Pending) { n.networks[k].refused = true }',
       '    n.networks[k].refused = true')
mutant('CV37', 'ledger', 'take what several members fetch for the property of the first',
       '    if g.transfers[t].owner != w.who { g.transfers[t].shared = true }\n',
       '')
mutant('CV38', 'ledger', 'leave a member stuck that wanted what is new and gets everything',
       'if w.from != 0 && g.transfers[t].from == 0 && chunk_span(w.chunk).1 >= size { w.chunk & QUARTERS } else { w.chunk }',
       'w.chunk')
mutant('CV39', 'engine', 'check every head that a controller sends',
       '    if !spend(mut n.networks[k].proofs, HEAD_COST, HEAD_BURST, now.mono) { n.networks[k].settled = false; return }\n',
       '')
mutant('CV40', 'engine', 'trust the size in a chunk that does not fit',
       '    if bytes.len != want { return false }\n    if f.size == 0',
       '    if bytes.len > want { return false }\n    if f.size == 0')
mutant('CV41', 'engine', 'go on for ever with a fetch that a wrong chunk has spoilt',
       '            if n.networks[k].fetch[0].moved + FETCH_SILENCE > now.mono {',
       '            if true {')
mutant('CV42', 'netconf', 'judge the values of a charter that needs a newer Vein',
       '    if needs_newer(b, fields) { return .Some(false) }\n    let has_mtu = false\n    for f in fields {',
       '    let has_mtu = needs_newer(b, fields)\n    for f in fields {')
mutant('CV43', 'engine', 'forget where the controller is that has the config we can read',
       '            let calls = may_free_us(n, n.peers[i])\n            n.peers[i].path.leave(calls)\n', '            n.peers[i].path.leave(false)\n')
mutant('CV44', 'alone', 'do not save where the controller is that has the config we can read',
       '(p.net.shared || may_free_us(n, p))', 'p.net.shared')
mutant('CV45', 'alone', 'do not take back where the controller is that has the config we can read',
       'if !(n.peers[at].net.shared || may_free_us(n, n.peers[at])) ||', 'if !n.peers[at].net.shared ||')
mutant('CV46', 'ledger', 'do not count the transfer that wants room',
       'if t.owner == who && !t.shared { 1 } else { 0 }',
       '0')
mutant('CV47', 'engine', 'take it for no answer when the controller says that nothing is new',
       '    hear_controller(mut n, k, now)\n    // What we have', '    if !(status is .Ok) { hear_controller(mut n, k, now) }\n    // What we have')
mutant('CV48', 'engine', 'remember a controller that has put us out',
       'else if (was[i] || n.peers[i].path.last_direct is .Some(_)) &&', 'else if was[i] &&')
mutant('CV49', 'engine', 'wait for a heart to say who the controller is that has the config we can read',
       '    if n.networks[k].state is .Outdated | .Over { on_whois_answer(mut n, controller) }\n',
       '')

# ---- what members know ----

mutant('KN01', 'known', 'take one that says nothing for one that knows all of today',
       'if known.is_empty() { return knows(FIRST_KNOWN, k) }', 'if known.is_empty() { return true }')
mutant('KN02', 'known', 'keep all that somebody says',
       'if i < MAX_KNOWN { out.push_u16_be(kind) }', 'out.push_u16_be(kind)')
mutant('KN03', 'known', 'leave out what a rule needs',
       'for x in read_fields(b[at + 3..end])? { n.all.push(Kind { part: .Rule, number: x.kind }) }', '')
mutant('KN04', 'known', 'say nothing of members that cannot be reached any more',
       'if s.2 || s.1 != who { l.members.push(k) }', '')
mutant('KN05', 'known', 'say again what a member has lost already',
       '        if !had.network.is_empty() { continue }\n', '')
mutant('KN06', 'controller', 'go on believing a machine that was put back to an older Vein',
       'is .Some(v) { read_known(v) } else { [] }', 'is .Some(v) { read_known(v) } else { return news }')
mutant('KN07', 'controller', 'forget what a machine knows with each new session',
       '    if fields.is_empty() { return news }\n', '')
mutant('KN08', 'node/api', 'sign what some members are too old for without a word',
       '        if !leaves { check_left_behind(n.hosted[h], before.signed)? }\n', '')
mutant('KN09', 'node/state', 'forget over a restart what machines know',
       'known: std.enc.hex_str(a.known),', 'known: "",')
mutant('KN10', 'engine', 'leave it to the next question to show a ticket',
       ' && !n.networks[k].pass.secret.is_empty() { ask_controller(mut n, k, i, now, mut out) }', ' && !n.networks[k].pass.secret.is_empty() {}')

# ---- answers in a network that closes ----

mutant('AN01', 'rules', 'let answers past any rule that drops',
       'else if r == blank(false) { .End }', 'else if true { .End }')
mutant('AN02', 'answers', 'take a ping for the answer to one',
       'return !ping.asks }', 'return true }')
mutant('AN03', 'answers', 'take a new connection for an answer',
       'return p.has_flags == .Seen && p.flags & (SYN | ACK) != SYN }', 'return p.has_flags == .Seen }')
mutant('AN04', 'answers', 'let a later piece write over the first',
       ' && p.offset.to_u32() >= s.notes[i].state }', ' && (p.offset.to_u32() >= s.notes[i].state || true) }')
mutant('AN05', 'answers', 'pay for the pieces of answers ourselves',
       'if goes && !answers { note_first(', 'if goes { note_first(')
mutant('AN06', 'answers', 'remember a closed connection for hours',
       'if p.flags & (FIN | RST) != 0 { s.notes[i].state = 2 }', 'if false { s.notes[i].state = 2 }')
mutant('AN07', 'answers', 'go on with what a new rule forbids',
       ' || (n.trace.what & 255 != PIECES && judge(c.rules, c.members, packet_of(n.trace), ends) != .Accept) { continue }', ' { continue }')
mutant('AN08', 'rules', 'let what routers say into a closed network',
       '(frame[at] == 135 || frame[at] == 136)', '(frame[at] >= 133 && frame[at] <= 136)')
mutant('AN09', 'rules', 'find neighbours through a router',
       ' && frame[start + 7] == 255 && end', ' && end')
mutant('AN10', 'answers', 'remember what goes to a group',
       '    if !group && trace_of(p)', '    if trace_of(p)')
mutant('AN11', 'answers', 'let anybody answer for a machine behind an unknown bridge',
       '(s.peers[who].bridge && s.ours', '(s.ours')
mutant('AN12', 'answers', 'mix up VLANs',
       'what: p.vlans << 8 | kind', 'what: kind')
mutant('AN13', 'answers', 'push out what would be remembered longest',
       's.notes[i].until < s.notes[best].until', 's.notes[i].until > s.notes[best].until')
mutant('AN14', 'answers', 'remember without a limit',
       's.notes[i].until > now && s.notes.len() < MAX_NOTES', 's.notes[i].until > now')
mutant('AN15', 'answers', 'forget all with each new config',
       '        s.notes[i] = n\n', '        s.notes[i].until = 0\n')

# ---- groups of members ----

mutant('GN01', 'rules', 'let anybody pass for the group of a rule',
       'if r.from_group is .Some(g) && (ends.from.to_u64() >= members.len() || !members[ends.from.to_u64()].is_in(g)) { return false }', '')
mutant('GN02', 'member_groups', 'forget those who are in no group',
       'if g == NO_GROUP { return m.groups.is_empty() }', 'if g == NO_GROUP { return false }')
mutant('GN03', 'rules', 'drop for all what only some may not have',
       'if ends.to == SEVERAL { return r.accept }', 'if ends.to == SEVERAL { return true }')
mutant('GN04', 'engine', 'send what goes to several to those who may not have it',
       'if !(plan is .Unicast(_)) && !n.targets.is_empty() {', 'if false {')
mutant('GN05', 'answers', 'leave the later pieces out of what is looked at for each',
       'return is_finding(p) || (p.offset != 0 && is_later(s.ours[i], t, p, now))', 'return is_finding(p) || p.offset != 0')
mutant('GN06', 'member_groups', 'let a group go that a rule names',
       '{ fail .GroupInUse }', '{}')
mutant('GN07', 'member_groups', 'put the members of a group that is gone into the next one',
       'for i in 0..h.applicants.len() { h.applicants[i].groups.retain({ g => kept.contains(g) }) }', '')
mutant('GN08', 'netconf', 'sign no groups of a member',
       '    if !m.groups.is_empty() {\n', '    if false {\n')
mutant('GN09', 'controller', 'forget the groups of one who was expected',
       'groups: x.groups.clone(),', 'groups: [],')
mutant('GN10', 'node/state', 'forget over a restart who is in which group',
       'came: a.came, groups: a.groups.clone(),', 'came: a.came,')
mutant('GN11', 'node/member_groups', 'read rules before the groups that come with them',
       'if b.groups is .Some(names) && b.rules is .Some(_) {', 'if false && b.groups is .Some(names) {')
mutant('GN12', 'rules', 'say that an answer comes back when a rule drops it',
       'answered: passes && back != .Drop', 'answered: passes')
mutant('GN13', 'rules', 'name the wrong rule after one for another protocol',
       '{ i += 1; continue }', '{ continue }')
mutant('GN14', 'node/changes', 'write numbers for groups into the log',
       'vein.l2.rule_text(r, b.groups)', 'vein.l2.rule_text(r)')
mutant('GN15', 'node/changes', 'say that a rule is new when a group has another name',
       'if a.rules != b.rules { note_lines(', 'if true { note_lines(')

# ---- ML-KEM ----

mutant('PQ01', 'mlkem', 'give the secret away for a ciphertext that was changed',
       '    std.crypto.ct_copy_if(is_other, mut shared, refused)\n', '')
mutant('PQ02', 'mlkem', 'take a public key with numbers that are too large',
       'if p.c[n].to_i32() >= Q { fail .InvalidEncapsKey }', 'if p.c[n].to_i32() > Q { fail .InvalidEncapsKey }')
mutant('PQ03', 'mlkem', 'take a secret key with a wrong hash in it',
       '    if !std.crypto.ct_eq_fixed(sha3(dk[EK_AT..HASH_AT]), dk[HASH_AT..REJECT_AT]) { fail .InvalidDecapsKey }\n', '')
mutant('PQ04', 'mlkem', 'round down when a number is compressed',
       '((((x << d) + 1664).to_u64()', '((((x << d) + 1663).to_u64()')
mutant('PQ05', 'mlkem', 'leave the secret in a key that was wiped',
       '    dk.wiped = true\n    std.mem.volatile_zero(mut dk.bytes)\n', '    dk.wiped = true\n')
mutant('PQ06', 'mlkem', 'use the matrix the wrong way round',
       'draw_entry(rho, i.to_u8(), j.to_u8(), mut entry)\n            add_product(mut sum, entry, y[j])',
       'draw_entry(rho, j.to_u8(), i.to_u8(), mut entry)\n            add_product(mut sum, entry, y[j])')

# Issue 13: the log of changes, and what else is about who may do what.
mutant('ED01', 'node/console_desk', 'do not tell the node who is signed in',
       'node_request(h.method, path, f.conf.node.port, token, .User(who.user.clone()), body)',
       'node_request(h.method, path, f.conf.node.port, token, .Program, body)')
mutant('ED02', 'node/changes', 'take a header for a name, whatever is in it',
       '    check_label(name) catch { _ => fail refusal(400, "X-Vein-By is \\"user\\" and the name of who asks, or \\"command\\"") }\n',
       '')
mutant('ED03', 'node/changes', 'let who changes one network a lot push out the changes of others',
       '        let .Some(oldest) = l.rows.find_index({ r => r.network == most }) else { return }',
       '        let oldest: u64 = 0')
mutant('ED04', 'node/changes', 'show the changes of other networks',
       '        if network is .Some(id) && r.network != id { continue }\n',
       '')
mutant('ED05', 'node/changes', 'show what a deleted network with the same ID had',
       '        if network is .Some(_) && r.what == "made" { break }\n',
       '')
mutant('ED06', 'node/console_desk', 'show the log of users to viewers',
       '    if !(who.role is .Admin) { fail only_admin() }\n    if h.method != "GET" { fail sorry(405, "this only takes GET") }\n    let (all, damage)',
       '    if h.method != "GET" { fail sorry(405, "this only takes GET") }\n    let (all, damage)')
mutant('ED07', 'node/console_rights', 'let an admin of one network ask about all',
       ' || !networks.contains(parts[3]) { return .None }',
       ' { return .None }')
mutant('ED08', 'node/console_rights', 'let an admin of one network delete it',
       'if parts.len() == 4 { get || post } else {',
       'if parts.len() == 4 { true } else {')
mutant('ED09', 'node/console_rights', 'open what a later node adds below a network',
       '            _ => false\n        }\n    }\n    if good',
       '            _ => true\n        }\n    }\n    if good')
mutant('ED10', 'node/console_rights', 'show the names of all networks to the admin of one',
       'n.get_view("id") is .Some(id) && id.as_str() is .Some(text) && networks.contains(text)',
       'n.get_view("id") is .Some(id) && id.as_str() is .Some(_)')
mutant('ED11', 'node/console_desk', 'show the whole status to an admin of single networks',
       '    if errand is .Part { how, networks } && a.0 == 200 {',
       '    if errand is .Part { how, networks } && how is .Own && a.0 == 200 {')
mutant('ED12', 'node/console_desk', 'let a session go on after the end date',
       'f.users[k].password.hash != s.stamp || f.users[k].is_over(f.wall)',
       'f.users[k].password.hash != s.stamp')
mutant('ED13', 'node/console_desk', 'let somebody in after the end date',
       '    if f.users[i].is_over(f.wall) { f.note(',
       '    if false { f.note(')
mutant('ED14', 'node/console_desk', 'let users choose their own networks and end date',
       '    if set.is_about_rights() && !admin { fail only_admin() }\n',
       '    if set.role is .Some(_) && !admin { fail only_admin() }\n')
mutant('ED15', 'node/console_users', 'let the last admin have an end date',
       'u.role is .Admin && u.until == 0',
       'u.role is .Admin')
mutant('ED16', 'node/console_users', 'give the networks back with the role',
       '    if !(u.role is .Networks) { u.networks = [] }\n',
       '')
mutant('ED17', 'node/api', 'give out the ID of a deleted network again',
       'n.hosted.len() == last || d.log.gone.contains(n.hosted[last].id.number)',
       'n.hosted.len() == last')

# ---- versions of a vessel that somebody missed: versions.blood. Lower numbers are for the other parts of #14 ----

mutant('HO41', 'versions', 'send only the present version',
       '    if have != 0 { for o in n.grafts[k].older', '    if false { for o in n.grafts[k].older')
mutant('HO42', 'versions', 'keep versions that do not lead to the present one',
       ' || o.vessel.next != signer', '')
mutant('HO43', 'versions', 'keep every version',
       '    while back.len() < MAX_OLDER {', '    while true {')
mutant('HO44', 'versions', 'believe what a file says of older versions',
       'if vessel_signer(o) is .Some(_) { all.push(o.clone()) }', 'all.push(o.clone())')
mutant('HO45', 'versions', 'keep the first version that a key has signed and not the last',
       'b.1 >= o.vessel.timestamp', 'b.1 <= o.vessel.timestamp')
mutant('HO46', 'node/artery_file', 'sign with the key that is spent',
       '    if !spent { return d.clone() }', '    if true { return d.clone() }')
mutant('HO47', 'node/vessels', 'forget older versions when somebody puts a new file there',
       '    all.push(move signed)\n', '    let _ = signed.len()\n')
# ---- the list of the newest release ----

mutant('RL01', 'node/newer', 'take a list that nobody has signed',
       'if list.len() > LIST_MOST || !is_signed(list, signature, keys)', 'if list.len() > LIST_MOST')
mutant('RL02', 'node/newer', 'take a signature that was made for something else',
       '    if blob.len() != start.len() + 64 || !blob.view_of()[..start.len()].eq(start.view_of()) { return false }\n', '    if blob.len() != start.len() + 64 { return false }\n')
mutant('RL03', 'node/newer', 'do without the quantum-safe signature although there is a key for one',
       'if !by_ssh || !keys.any({ k => k.lasting }) { return by_ssh }', 'return by_ssh')
mutant('RL04', 'node/newer', 'go back to an older list',
       'if d.newer.held is .Some(h) && (new.signed < h.signed || ', 'if d.newer.held is .Some(h) && (')
mutant('RL05', 'node/newer', 'take another list with the same date',
       ' || (new.signed == h.signed && list != d.newer.file.list)', '')
mutant('RL06', 'node/newer', 'take a list from the future',
       'if new.signed > now + CLOCKS_DIFFER {', 'if false {')
mutant('RL07', 'node/newer', 'call an old list the newest',
       'h.signed + LIST_LASTS < now', 'false && h.signed < now')
mutant('RL08', 'node/newer', 'let a user turn it on',
       'if access is .User { fail Refusal { status: 403, message: "an administrator', 'if false { fail Refusal { status: 403, message: "an administrator')
mutant('RL09', 'node/newer', 'ask without being told to',
       'v.on && (now >=', '(now >=')
mutant('RL10', 'node/newer', 'compare versions as text',
       'if m != n { return m > n }', 'if m != n { return "$m" > "$n" }')
mutant('RL11', 'node/newer', 'let a list through that is written another way',
       'lines[0] != "vein-release 1"', 'false')
mutant('RL12', 'node/newer', 'remember a list before it is saved',
       '    write_file(newer_path(d.dir), std.json.encode(next))?\n    d.newer.file = move next\n    d.newer.held = .Some(move new)',
       '    d.newer.held = .Some(move new)\n    write_file(newer_path(d.dir), std.json.encode(next))?\n    d.newer.file = move next')
mutant('RL13', 'node/newer', 'call any file good that has a name from the list',
       'if hash_of(path)? != list.files[i].hash', 'if hash_of(path)?.is_empty()')
mutant('RL14', 'node/newer', 'go on with a list that a key signed which is out',
       'n.held = (try open_release_list(n.file.list, n.file.signature, n.keys)).ok()', 'n.held = (try read_release_list(n.file.list)).ok()')
mutant('RL15', 'node/behind', 'let one member make all others look old',
       '    second\n}', '    first\n}')
mutant('RL16', 'node/behind', 'let strangers say what is new',
       '!a.authorized || a.stranger || ', '!a.authorized || ')
mutant('RL17', 'node/behind', 'forget what the first of two said when a newer one comes',
       'second = std.mem.replace(mut first, a.claim.version.clone())', 'first = a.claim.version.clone()')
mutant('RL18', 'node/behind', 'count who is not in the network',
       'a.authorized && is_behind(', 'is_behind(')
# ---- one key on two machines: twice.blood. Lower numbers are for the other parts of #14 ----

mutant('HO31', 'twice', 'believe a HELLO that was held back',
       ' || newest.first + START_MARGIN > born { return }', ' { return }')
mutant('HO32', 'twice', 'take each restart for a second machine',
       '        s.list.push(Start { boot, first: now, last: now, at, relayed: at is .None })\n        return\n',
       '        s.list.push(Start { boot, first: now, last: now, at, relayed: at is .None })\n        if s.list.len() > 1 { s.twice = now }\n        return\n')
mutant('HO33', 'twice', 'remember every start',
       '        if s.list.len() >= MAX_STARTS {', '        if false {')
mutant('HO34', 'twice', 'have a heart keep the starts of strangers',
       'if !n.peers[at].vouched || !n.knows(who) {', 'if !n.peers[at].vouched {')
mutant('HO35', 'twice', 'log it each time',
       'if twice != was && (was == 0 || was + TWICE_FOR <= now) {', 'if twice != was {')
mutant('HO36', 'twice', 'say it for ever',
       '    if twice == 0 || twice + TWICE_FOR <= now.mono { return .None }', '    if twice == 0 { return .None }')
mutant('HO37', 'twice', 'say nothing of where a machine is that comes through a heart',
       '        if !in_a_lan(place) { n.peers[at].net.place_start(k, place); return }\n', '        let _ = place\n')
# ---- another key for a member: replace.blood. HO01 to HO16 are for handover.blood ----

mutant('HO21', 'replace', 'let the old key back into an open network',
       '        h.applicants[i].ignored = true\n', '')
mutant('HO22', 'replace', 'leave routes to the old IPv6 address',
       '        if h.routes[i].via == .Some(from) { h.routes[i].via = .Some(to) }\n', '')
mutant('HO23', 'replace', 'leave rules for the old IPv6 address',
       '        if h.rules[i].to == .Some(old) { h.rules[i].to = .Some(new) }\n', '')
mutant('HO24', 'replace', 'take the place of a member for another one',
       '        if h.applicants[i].authorized && !h.applicants[i].stranger { fail .IsMember }\n', '')
mutant('HO25', 'replace', 'keep half of a change that failed',
       '{ h = move before; fail e }', '{ let _ = before.revision; fail e }')
mutant('HO26', 'replace', 'tell nobody that the old key is out while the new one is still to come',
       '    h.publish(by, wall)?\n', '')
mutant('HO27', 'replace', 'forget the right to bridge',
       '        h.applicants[i].bridge = place.bridge\n', '')
mutant('HO28', 'replace', 'forget the groups',
       '        h.applicants[i].groups = place.groups.clone()\n', '')
mutant('HO29', 'replace', 'forget whose machine it is',
       '        h.applicants[i].owner = place.owner.clone()\n', '')
# ---- another controller for a network: handover.blood ----

mutant('HO01', 'handover', 'follow a handover without a look at its signature',
       '|| !handover_holds(one) { return moved }', '{ return moved }')
mutant('HO02', 'handover', 'let any key hand a network over',
       'if h.by == heir.key { .Next } else { .Refused }', '.Next')
mutant('HO03', 'handover', 'follow a handover of another network',
       '    if h.id != id { return .Refused }\n', '')
mutant('HO04', 'handover', 'jump over handovers that are missing',
       '    if h.number > heir.number { return .Gap }\n    if h.number == heir.number {', '    if h.number >= heir.number {')
mutant('HO05', 'handover', 'take each handover key that a controller names',
       '    if r.heir is .None { r.heir = named; return }', '    if named is .Some(_) { r.heir = named; return }')
mutant('HO06', 'handover', 'compare the revisions of two controllers',
       '    n.networks[k].revision = std.num.min(n.networks[k].revision, 1)\n', '')
mutant('HO07', 'handover', 'compare the heads of two controllers',
       '    n.networks[k].head = .None\n', '')
mutant('HO08', 'handover', 'call a member that is off only once',
       '        call_members(mut n, h, std.num.max(SECOND, left * FOLLOW_COST), now)\n', '')
mutant('HO09', 'handover', 'take the first handover from anybody who names the network',
       ' && n.peers[at].addr == .Some(net.controller)\n', '\n')
mutant('HO10', 'handover', 'check every handover that a peer sends',
       '!n.peers[i.to_u64()].net.may_prove(now) || !handover_holds', '!handover_holds')
mutant('HO11', 'handover', 'say nothing of two handovers with one number',
       'if o == h || o.by != h.by { .Known } else { .Other }', '.Known')
mutant('HO12', 'handover', 'let the old controller go on',
       'if moved { retire(mut n, h, move r, now, mut out) } else {', 'if moved { } else {')
mutant('HO13', 'controller', 'let a controller name another handover key',
       'if old.key == key { return }; fail .HasKey }', 'if old.key == key { return } }')
mutant('HO14', 'handover', 'follow whoever a damaged file names',
       "    r.controller == .Some(h.to) && r.heir == .Some(Heir { number: h.number + 1, key: h.next })", '    true')
mutant('HO15', 'engine', 'take a head by whoever the ID names',
       'let .Some(head) = open_head_of(signed, .Some(net), key)', 'let .Some(head) = open_head(signed, key)')
mutant('HO16', 'due', 'sleep through the calls of a new controller',
       'std.num.min(std.num.min(handover_due(h), dates_due(h, now)), std.num.min(rival_due(h, t), earlier_due(h)))', 'std.num.min(dates_due(h, now), std.num.min(rival_due(h, t), earlier_due(h)))')
mutant('HO19', 'spare', 'lose the groups of the members with a handover',
       ' groups: m.groups.clone(),', '')
mutant('HO20', 'spare', 'lose the groups of the network with a handover',
       '    h.groups = c.groups.clone()\n', '')
mutant('HO17', 'handover', 'believe a handover about the keys of a peer',
       '            name_peer(mut n, i, c, false)', '            name_peer(mut n, i, c, true)')
mutant('HO18', 'engine', 'call an old controller without a pause',
       ' || (calls && !up && sent >= NOTICE_REPEATS_AWAY) {', ' {')
# Issue 13: tickets.
mutant('ED18', 'tickets', 'let a ticket for one machine work twice',
       '    if h.tickets[t].once { let _ = h.tickets.try_remove(t) } else { h.tickets[t].used += 1 }',
       '    h.tickets[t].used += 1')
mutant('ED19', 'tickets', 'let a ticket undo that the operator put a machine out',
       '        if a.ignored || was_put_out(a) { return .NotYou }',
       '        if a.ignored { return .NotYou }')
mutant('ED20', 'tickets', 'take a ticket after its end',
       'std.crypto.ct_eq(t.mark, mark) && !t.is_over(wall)',
       'std.crypto.ct_eq(t.mark, mark)')
mutant('ED21', 'tickets', 'take a ticket of another network',
       'labelled_hash(b"vein ticket v1", net.octets(), secret)',
       'labelled_hash(b"vein ticket v1", [], secret)')
mutant('ED22', 'tickets', 'show the ticket to whoever is asked',
       ' || p.addr != .Some(w.controller) { return [] }',
       ' { return [] }')
mutant('ED23', 'tickets', 'let one peer guess without end',
       'if n.peers[i.to_u64()].net.may_show_ticket(now.mono) { take_ticket', 'if true { take_ticket')
mutant('ED24', 'tickets', 'spend the ticket of a machine that finds no address',
       '        if named { h.applicants[i].name = "" }\n        return .Full',
       '        if named { h.applicants[i].name = "" }\n        let _ = h.tickets.try_remove(t)\n        return .Full')
mutant('ED25', 'tickets', 'burn the ticket of a machine that is in already',
       '        if a.authorized && !a.stranger { return .Taken }',
       '        if a.authorized && !a.stranger { let _ = h.tickets.try_remove(t); return .Taken }')
mutant('ED26', 'node/invite', 'write the secret of a used invite down',
       '    if i.ticket.is_empty() { return i.text() }\n    let secret',
       '    if true { return i.text() }\n    let secret')
mutant('ED27', 'tickets', 'keep a ticket that is of no use any more',
       '    if says is .Taken | .Gone | .NotYou { n.networks[k].pass.drop() }\n',
       '')
mutant('ED28', 'tickets', 'believe anybody who says that the ticket is gone',
       '    if n.peers[i.to_u64()].addr != .Some(n.networks[k].controller) { return }\n', '')

# Issue 13: the owner of a machine.
mutant('ED29', 'controller', 'forget the owner of a machine that was let in ahead',
       'owner: x.owner.clone(), until: x.until, whole: x.whole,',
       'until: x.until, whole: x.whole,')
mutant('ED30', 'controller', 'let a newcomer push out one that has only an owner',
       ' && a.owner.is_empty() && a.until == 0', ' && a.until == 0')

# Issue 13: end dates of members.
mutant('ED31', 'ends', 'put a member out a second after its end',
       'until != 0 && until <= wall / SECOND', 'until != 0 && until < wall / SECOND')
mutant('ED32', 'ends', 'go by the own clock while the controller answers',
       'w.ends.is_empty() || (w.answered != 0 && w.answered + END_TRUST > now.mono)', 'w.ends.is_empty()')
mutant('ED33', 'ends', 'stop with a member at its end, whatever the clock is worth',
       'w.ends[count].0.saturating_add(END_PATIENCE) <= now.wall', 'w.ends[count].0 <= now.wall')
mutant('ED34', 'ends', 'give away the addresses of a member whose time is over',
       '        c.barred.push(Barred { addr: gone, v4: c.members[m].v4 })\n', '')
mutant('ED35', 'controller', 'let somebody in again whose end has come',
       '    if has_ended(h.applicants[i].until, wall) { fail .Over }\n', '')
mutant('ED36', 'controller', 'let in one that is expected after its end',
       '    if has_ended(h.expected[e].until, wall) { return .Pending }\n', '')
mutant('ED37', 'controller', 'forget the end of a machine that was let in ahead',
       'owner: x.owner.clone(), until: x.until, whole: x.whole,',
       'owner: x.owner.clone(), whole: x.whole,')
mutant('ED38', 'controller', 'let an open network take in one that waited with an end',
       ' && a.owner.is_empty() && a.until == 0', ' && a.owner.is_empty()')
mutant('ED39', 'due', 'sleep past the end of a member', 'std.num.min(over_due(n, k, now), std.num.min(report_due(n, k, t), groups_due(n, k, t)))', 'std.num.min(report_due(n, k, t), groups_due(n, k, t))',
       equivalent='a member whose controller does not answer never rests: a question or a handshake is under way')
mutant('ED40', 'netconf', 'take an end date of nothing',
       '                if m.until == 0 { return false }\n', '')
mutant('ED41', 'engine', 'stay off when the controller answers again',
       'w.state is .Outdated | .Over && w.controller == a', 'w.state is .Outdated && w.controller == a')
mutant('ED42', 'node/state', 'forget end dates over a restart',
       '        until: a.until, stranger: a.stranger, heard: a.heard, origin: if', '        until: 0, stranger: a.stranger, heard: a.heard, origin: if')
mutant('ED43', 'known', 'tell nobody that older members lose sight of one with an end date',
       'MEMBER_GROUPS, MEMBER_UNTIL, MEMBER_LASTING, MEMBER_NUMBER]',
       'MEMBER_GROUPS, MEMBER_LASTING, MEMBER_LASTING, MEMBER_NUMBER]')
mutant('ED44', 'spare', 'lose the end dates with a handover',
       'groups: m.groups.clone(), until: kept_end(m.until),', 'groups: m.groups.clone(),')
mutant('ED45', 'spare', 'let in again whose time is over with a handover',
       'authorized: !has_ended(m.until, wall)', 'authorized: true')
mutant('ED46', 'handover', 'refuse to take over once the time of a member has come',
       'let (c, lost) = if w.over == 0 && !w.config[0].hides {', 'let (c, lost) = if !w.config[0].hides {')
mutant('ED47', 'news', 'take what the old controller signed for a config of the new one',
       'if w.part.is_empty() { try open_config_of(w.signed, .Some(w.id), w.signer?) }', 'if w.part.is_empty() { try open_config_of(w.signed, .Some(w.id), n.controller_key(w.id)?) }')
mutant('ED48', 'replace', 'give a new key more time than the old one had',
       '    if has_ended(place.until, wall) { fail .Over }\n', '')
mutant('ED49', 'replace', 'forget the end date with a new key',
       '        h.applicants[i].until = place.until\n', '')
mutant('ED50', 'replace', 'forget the end date with a new key that has not asked yet',
       'groups: place.groups.clone(), until: place.until, whole',
       'groups: place.groups.clone(), whole')

# ---- the second key exchange ----

mutant('PQ07', 'exchange', 'send frames in a bare session',
       '|| kind == MSG_LONG\n', '|| kind == MSG_LONG || kind >= MSG_FRAME\n')
mutant('PQ08', 'exchange', 'ask a heart for somebody in a bare session',
       '    kind <= MSG_PROBE_ACK || kind == MSG_ENDPOINTS', '    kind <= MSG_ENDPOINTS')
mutant('PQ40', 'engine', 'hear in a bare session what must not pass there',
       '    if n.slots[slot.to_u64()].sealed == 0 && !passes_bare(plain) { return }\n', '')
mutant('PQ41', 'engine', 'hear it when it comes in pieces',
       '            if n.slots[slot.to_u64()].sealed == 0 && !passes_bare(whole) { return }\n', '')
mutant('PQ42', 'engine', 'give the place of a member to whoever has its X25519 key',
       '                    if n.peers[i.to_u64()].vouched && n.peers[i.to_u64()].public != .Some(key) { n.networks[k].peers.push(NONE); n.networks[k].ears.push(Ear {}); continue }\n', '')
mutant('PQ43', 'exchange', 'take any lasting key for that of the peer',
       ' || kem_hash(key) != card_keys(n.peers[at].card).kem { return false }', ' { return false }')
mutant('PQ44', 'seal_keys', 'leave the secrets of the lasting keys out of the key',
       '    h.update(secrets)\n', '    h.update(secrets[0..32])\n')
mutant('PQ45', 'netconf', 'take a config without a look at the lasting signature',
       ' || !controller.verify_lasting(HEAD_CONTEXT, signed[..HEAD_LEN], signed[HEAD_LEN..HEAD_LEN + LASTING_LEN]) { fail .Value }', ' { fail .Value }')
mutant('PQ46', 'signing', 'let the Ed25519 half of a signature by hand be enough',
       ' is .Valid\n        && vein.slhdsa.slh_verify(vein.slhdsa.SLH_128S, slh, context, message, signature[128..])\n', ' is .Valid\n')
mutant('PQ47', 'signing', 'let the SLH-DSA half be enough',
       '    std.crypto.ed25519_verify_bytes(ed, signed_bytes(context, message), signature[64..128]) is .Valid\n        && vein', '    vein')
mutant('PQ48', 'spare', 'stop a controller for a head whose lasting signature is false',
       '    if !me.verify_lasting(HEAD_CONTEXT, proof[..HEAD_LEN], proof[HEAD_LEN..]) { return .None }\n', '')
mutant('PQ49', 'engine', 'tell whoever has the X25519 key of a member what is new',
       ' && carries(n, i, now.mono) && n.peers[i.to_u64()].public == .Some(key) {', ' && carries(n, i, now.mono) {')
mutant('PQ50', 'engine', 'take the first copy of an artery from whoever has the X25519 key of the seed',
       'if n.peers[i.to_u64()].addr != .Some(seed) || !r.vessel', 'if !r.vessel')
mutant('PQ51', 'engine', 'forget a lasting key that comes before the card',
       'n.peers[at].card = card.to_vec(); take_early(mut n, i) }', 'n.peers[at].card = card.to_vec() }')
mutant('PQ52', 'engine', 'send the first HELLO of a session through the heart, whichever way the answer came',
       '    say_hello(mut n, i, .Some(route), now, mut out)\n', '    say_hello(mut n, i, .None, now, mut out)\n')
mutant('PQ53', 'long', 'keep any number of messages in pieces for one peer',
       '            if own >= LONGS_EACH {', '            if own >= LONGS_ALL {')
mutant('PQ54', 'long', 'put any kind of message together from pieces',
       '    if may_cut(done[0]) { .Some(done) } else { .None }', '    .Some(done)')
mutant('PQ55', 'slhdsa', 'do not look at the root of the key',
       '    std.bytes.eq(node, public[16..32])\n', '    true\n')
mutant('PQ10', 'exchange', 'have both sides drop their offers for the one of the other',
       '    let leads = std.bytes.cmp(n.identity.public.x, n.peers[at].x) is .Greater\n', '    let leads = false\n')
mutant('PQ11', 'seal_keys', 'answer the same offer in another way each time',
       'if !again || round > 0 { drbg', 'if true { drbg')
mutant('PQ12', 'seal_keys', 'use a key that frames went under for an hour',
       'k.born + (if k.framed { FRAMED_LIFE } else { QUIET_LIFE })', 'k.born + QUIET_LIFE')
mutant('PQ13', 'seal_keys', 'make a new key with a heart every two minutes',
       '|| x.proven.framed || x.proven.born + QUIET_RENEW <= now', '|| true')
mutant('PQ15', 'seal_keys', 'answer any number of offers',
       '    vein.spend(mut x.credit, OFFER_COST, OFFER_BURST, now)\n', '    true\n')
mutant('PQ16', 'seal_keys', 'draw keys without end for a peer that answers falsely',
       '        if !vein.spend(mut x.pairs, OFFER_COST, OFFER_BURST, now) { return false }\n', '')
mutant('PQ17', 'seal_keys', 'keep the key of a peer that has lost it',
       '        if x.proven.born <= began { x.proven.wipe() }\n', '')
mutant('PQ18', 'exchange', 'renew a session with the key it had',
       '        if n.peers[at].exchange.began + RENEW_PATIENCE > now.mono { return }\n', '')
mutant('PQ19', 'exchange', 'leave it to the initiator alone to offer',
       'if n.slots[slot].session[0].initiator || n.slots[slot].session[0].born + vein.session.LEAVE_IT <= now.mono { offer_key', 'if n.slots[slot].session[0].initiator { offer_key')
mutant('PQ20', 'seal_keys', 'take the second handshake for a flood',
       '{ id != 0 && x.fresh.id == id && !x.hurried }', '{ false }')
mutant('PQ26', 'seal_keys', 'let any number of handshakes follow closely that name a new key',
       'x.fresh.id == id && !x.hurried }', 'x.fresh.id == id }')
mutant('PQ32', 'line', 'answer the first handshake of a start again when it is played back',
       'tai == l.last_tai || tai == l.prior_tai || in_the_way', 'tai == l.last_tai || in_the_way')
mutant('PQ21', 'seal_keys', 'answer a late offer whose key is proven',
       '    if x.answered == number && !x.again { return false }\n', '')
mutant('PQ22', 'seal_keys', 'go on without a key when no exchange works',
       '    if x.proven.is_good(now) { return x.proven.id }\n', '    if x.proven.id != 0 { return x.proven.id }\n',
       equivalent='each tick wipes a key whose time is up, and the other side would not take it')
mutant('PQ24', 'exchange', 'go past the end of a second in the time of a handshake',
       '    if base + ID_SPACE > 1_000_000_000 { base -= ID_SPACE }\n', '')
mutant('PQ25', 'noise', 'try only the first of several preshared keys',
       'mut empty)) is .Err(_) { continue }', 'mut empty)) is .Err(_) { break }')
mutant('PQ37', 'engine', 'leave a controller without what we said before it knew where we are',
       'if n.networks[k].revision == 0 && n.networks[k].fetch.is_empty() { ask_controller(mut n, k, i, now, mut out) }', '')
mutant('PQ56', 'seal_keys', 'keep the secrets of an answer when a peer goes',
       '    x.drop_offer()\n    x.forget_answer()\n}', '    x.drop_offer()\n}')
mutant('PQ34', 'tolls', 'drop key exchanges like everything long when others have filled the heart',
       '\n        || owed <= now + TOLL_BURST && is_exchange(bytes) && n.peers[at].dues.may_exchange(now)', '')
mutant('PQ35', 'tolls', 'keep room for any number of packets as long as a key exchange',
       ' && n.peers[at].dues.may_exchange(now)', '')
mutant('DU53', 'due', 'forget an offer that is out',
       'p.exchange.number != 0 || ', '')
mutant('DU54', 'due', 'forget to wipe a key whose time is up',
       'std.num.min(p.exchange.proven.ends(), p.exchange.fresh.ends())', 'std.u64.MAX')
# ---- random input: checks without which bytes from others stop the program ----

mutant('FZ01', 'node/http', 'read past a request line that ends too early',
       "if b == a + 1 || b == line.len() || line[b] != ' '", "if b == a + 1 || line[b] != ' '")
mutant('FZ02', 'node/upnp', 'believe that a port of a router fits a port',
       'port: if port > 65535 { 0 } else { port.to_u16() }', 'port: port.to_u16()')
mutant('FZ03', 'node/api', 'let strangers stay for any number of hours',
       'if hours > vein.MAX_STRANGER_HOURS {', 'if false {')
mutant('FZ04', 'node/console_users', 'take any number for an end date',
       'if t > MAX_UNTIL {', 'if false {')
mutant('FZ05', 'node/text', 'take any prefix of a range',
       'if prefix > 128 - base { fail', 'if false { fail')
mutant('FZ06', 'node/exits', 'read past the end of an answer of the kernel',
       'if size < 4 || at + size > len { break }', 'if size < 4 { break }')
mutant('FZ07', 'node/console_rights', 'show somebody with one network the others too',
       'id.as_str() is .Some(text) && networks.contains(text)', 'id.as_str() is .Some(text)')
mutant('FZ08', 'ends', 'keep any end date that a config says',
       '{ std.num.min(until, END_LATEST) }', '{ until }')
mutant('FZ09', 'node/state', 'compute with any number of a saved network',
       '{ std.num.min(x, vein.END_LATEST * 1000) }', '{ x }')
mutant('FZ10', 'node/remembered', 'compute with any time of a saved place',
       'reached: vein.kept_end(r.reached) })', 'reached: r.reached })')
mutant('PS01', 'passing', 'take news from anybody',
       'priv fn is_mate(n: Node, k: u64, i: u32) -> bool { n.networks[k].seats.contains(i) && ', 'priv fn is_mate(n: Node, k: u64, i: u32) -> bool { ')
mutant('PS02', 'passing', 'wait for the controller although it does not answer',
       '    if w.gossip.mute != 0 { due = std.num.min(due, w.gossip.mute + ADRIFT_AFTER) }\n', '')
mutant('PS03', 'passing', 'fetch from a member at once although the controller answers',
       '    let due = o.since + OFFER_WAIT\n', '    let due = o.since\n')
mutant('PS04', 'passing', 'go on with a member that sends nothing',
       'f.heard + GIVER_SILENCE <= t || ', '')
mutant('PS05', 'passing', 'give a member that drips all the time that it wants',
       'f.began + GIVER_TIME + f.got.len() * GIVER_CHUNK_TIME <= t || ', '')
mutant('PS06', 'passing', 'let a member that failed offer the same again at once',
       '        n.networks[k].gossip.offers[at].rest = now.mono + (REST << std.num.min(n.networks[k].gossip.offers[at].fails, 5))\n', '')
mutant('PS07', 'passing', 'let it rest for as long each time',
       '(REST << std.num.min(n.networks[k].gossip.offers[at].fails, 5))', 'REST')
mutant('PS08', 'passing', 'check every head that a member sends',
       '    if !n.peers[i.to_u64()].net.may_prove(now.mono) { return }\n', '')
mutant('PS09', 'passing', 'say nothing of two heads when a member brings the second',
       '    if torn { report_torn(mut n, k, mut out) }\n', '')
mutant('PS10', 'passing', 'tell everybody',
       'TELL_AT_MOST.saturating_sub(list.len())', 'std.u64.MAX')
mutant('PS11', 'passing', 'tell those as well who have it',
       '    rest.retain({ i => !n.networks[k].gossip.holders.contains(i) })\n', '')
mutant('PS12', 'passing', 'give out pieces without a limit',
       ' || !spend(mut n.networks[k].gossip.gifts, GIFT_COST, GIFT_BURST, now.mono) { return true }', ' { return true }')
mutant('PS13', 'ledger', 'build on a revision that a member has never seen',
       '    !g.gaps || from == g.known_from', '    true || from == g.known_from')
mutant('PS14', 'engine', 'let any member feed what we fetch from one',
       'else { giver != i }) { return }', 'else { false }) { return }')
mutant('PS15', 'engine', 'let a member say that the pieces are as long as it likes',
       '    if giver != NONE && size > most_pieces(n.networks[k], n.networks[k].fetch[0].head) { return }\n', '')
mutant('PS16', 'engine', 'go on with a member when the controller has it too',
       '        n.networks[k].fetch.clear()\n    }\n    if !n.networks[k].fetch.is_empty() {\n', '    }\n    if !n.networks[k].fetch.is_empty() {\n')
mutant('PS17', 'engine', 'forget over a restart which head a refused node had',
       '    if n.networks[k].kept.is_empty() { .None } else { .Some(n.networks[k].kept.clone()) }', '    .None')
mutant('PS18', 'passing', 'look for nobody when we talk only to who was put out',
       '            else if !usable(n, n.peers[i.to_u64()].line.current, now.mono) { start_handshake(mut n, i, now, mut out) }\n', '')
mutant('PS19', 'handover', 'do not lead other members to the new controller',
       '        if network_at(n, net) is .Some(k) && is_mate(n, k, i) && number < n.networks[k].reign.number() {', '        if network_at(n, net) is .Some(k) && is_mate(n, k, i) && false {')
mutant('PS20', 'due', 'sleep through what is to be told to members',
       'std.num.min(limit_due(n, k, now), passing_due(n, k, t))', 'limit_due(n, k, now)')
mutant('PS21', 'engine', 'ask no member when a stranger knocks',
       '            ask_about_stranger(mut n, k, now, mut out)\n', '')
mutant('PS22', 'passing', 'ask no member when a session begins',
       '        send_ask(mut n, k, i, .None, now, mut out)\n    }\n}\n\n/// A stranger has knocked.', '    }\n}\n\n/// A stranger has knocked.')
mutant('PS63', 'spare', 'lose the end date of a member that this controller has as well',
       '            h.applicants[i].until = kept_end(m.until)\n', '')
mutant('PS64', 'spare', 'let in again whose time is over, with what the other controller signed',
       'h.applicants[i].authorized = !has_ended(m.until, wall)', 'h.applicants[i].authorized = true')
mutant('PS74', 'spare', 'keep any number as the end of a member that this controller has as well',
       '            h.applicants[i].until = kept_end(m.until)\n', '            h.applicants[i].until = m.until\n')
mutant('PS75', 'spare', 'keep any number as the end of a member that this controller does not have',
       'until: kept_end(m.until), whole: m.whole, authorized',
       'until: m.until, whole: m.whole, authorized')
mutant('PS76', 'controller', 'go beyond the highest revision',
       '    if h.revision == std.u64.MAX { fail .Last }\n', '')
mutant('PS79', 'node/state', 'forget over a restart which revision it signed, if that is far ahead',
       'if f.signed.is_empty() { sane(f.revision) } else { f.revision }', 'sane(f.revision)')
mutant('PS77', 'node/copies', 'take any date from a copy',
       '    if note.made > vein.END_LATEST * 1000 { fail move bad }\n', '')
mutant('PS78', 'node/copies', 'show any number as the date of the other controller',
       'vein.kept_end(h.rival[0].head.issued_at) * 1000', 'h.rival[0].head.issued_at.saturating_mul(1000)')
mutant('PS65', 'spare', 'go on with a member whose time came while there were two controllers',
       '    for a in mut n.hosted[h].applicants { if has_ended(a.until, now.wall) { a.authorized = false } }\n', '')
mutant('PS24', 'controller', 'change a network that another controller with our key has overtaken',
       '    if h.has_rival() { fail .Behind }\n', '')
mutant('PS25', 'engine', 'turn away whom only the other controller let in',
       '    if doubts_us(mut n, i, route, h, knows, now, mut out) { return }\n', '')
mutant('PS26', 'spare', 'ask for proof again and again',
       ' && n.peers[at].net.ask_proof() {', ' {')
mutant('PS27', 'spare', 'go on below the revision of the other controller',
       '    n.hosted[h].revision = gone[0].head.revision\n', '')
mutant('PS29', 'spare', 'keep whom the other controller put out',
       '        h.applicants[i].authorized = false\n', '')
mutant('PS30', 'spare', 'take the pieces from anybody',
       'n.hosted[h].claims[0].fetch.giver != i || ', '')
mutant('PS31', 'spare', 'never say that a copy is up to date',
       '    n.hosted[h].copied_at = 0\n    note_change(', '    note_change(')
mutant('PS32', 'spare', 'sleep while the pieces of the other controller are on their way',
       'priv fn rival_due(h: Hosted, t: u64) -> u64 { if !h.claims.is_empty() { t }', 'priv fn rival_due(h: Hosted, t: u64) -> u64 { if !h.claims.is_empty() { std.u64.MAX }')
mutant('PS33', 'node/copies', 'put any file of an archive on the disk',
       '    if files.any({ f => !is_copied(f.name) }) { fail move bad }\n', '')
mutant('PS34', 'node/copies', 'put a copy in the place of networks that are there',
       '    if !n.hosted.is_empty() || !n.handed.is_empty() { fail Refusal { status: 409, message: "this node controls', '    if false { fail Refusal { status: 409, message: "this node controls')
mutant('PS35', 'node/copies', 'keep every copy',
       'for i in 0..old.len().saturating_sub(COPIES_KEPT) {', 'for i in 0..old.len().saturating_sub(10_000) {')
mutant('PS36', 'node/copies', 'move a copy in that is not all there',
       '        if !std.sys.Fs.exists(ready)? { return false }\n', '        if !std.sys.Fs.exists(from)? { return false }\n')
mutant('PS37', 'node/copies', 'say nothing of how old a copy is',
       '        h.copied_at = note.made\n', '')
mutant('PS38', 'node/copies', 'take the secret key on the controller',
       '    if key.starts_with("AGE-SECRET") || key.starts_with("age-secret") {', '    if false {')
mutant('PS40', 'node/age', 'do not check the header',
       '            if !std.crypto.hmac_sha256_verify(mac_key, file[..at + 3], mac) { fail .Damaged }\n', '            let _ = mac_key\n')
mutant('PS43', 'node/console_desk', 'give a copy of the controller to somebody who may only look',
       'if who.role is .Viewer && (path == "/controller/copy"', 'if false && (path == "/controller/copy"')
mutant('PS54', 'spare', 'keep an invite that the other controller may have used',
       '    n.hosted[h].tickets.clear()\n', '')
mutant('PS55', 'node/copies', 'put back an invite that may have been used since the copy',
       '        h.tickets.clear()\n', '')
mutant('PS57', 'spare', 'keep a group by its number alone',
       'x.number == g.number && x.name == g.name', 'x.number == g.number')
mutant('PS73', 'node/api', 'let the token of the controller name a handover key',
       '        if !is_owner(access, d) { fail', '        if false { fail')
mutant('PS58', 'node/copies', 'let the token of the controller name the key for copies',
       '    if b.key is .Some(_) && !owner { fail', '    if false { fail')
mutant('PS59', 'node/copies', 'let an admin of a console with the full token name the key for copies',
       'access is .Full && !(d.author is .User(_))', 'access is .Full')
mutant('PS60', 'node/copies', 'let the token of the controller replace a machine that is on a network',
       '    if !owner && !n.network_infos().is_empty() { fail', '    if false { fail')
mutant('PS61', 'node/copies', 'join the networks in a copy for whoever has the token of the controller',
       '        if !whole && f.name.starts_with("networks/") {', '        if false {')
mutant('PS62', 'node/copies', 'take what networks may do here from a copy for whoever has the token of the controller',
       ' || (!whole && f.name == "local.json")', '')
mutant('PS56', 'spare', 'lose the groups of a member that this controller has as well',
       '            h.applicants[i].groups = m.groups.clone()\n', '')
mutant('PS44', 'limit', 'never stop, whatever the limit',
       'counts_until(n.networks[k], now.wall) <= now.wall }', 'false }')
mutant('PS45', 'limit', 'take an older date as well',
       'else { date > date_of(w, wall) }', 'else { true }')
mutant('PS46', 'limit', 'never sign the date anew',
       'if redate_at(n.hosted[h], now.wall) <= now.wall {', 'if false {')
mutant('PS47', 'limit', 'sign a date without a limit',
       '    if h.limit == 0 || h.has_rival()', '    if h.has_rival()')
mutant('PS48', 'passing', 'keep a date from a member that asks',
       ' || has_dates(n.networks[k]))', ')')
mutant('PS49', 'passing', 'look for nobody while the time runs out',
       '!runs_out(w, now.wall) && ', '')
mutant('PS50', 'engine', 'take frames for a network that has stopped',
       '!w.config.is_empty() && !is_stale(w) }) else', '!w.config.is_empty() }) else')
mutant('PS51', 'due', 'sleep through the end of the time',
       'std.num.min(limit_due(n, k, now), passing_due(n, k, t))', 'passing_due(n, k, t)')
mutant('PS52', 'node/state', 'forget the limit over a restart',
       '            h.limit = c.limit\n', '')
mutant('PS53', 'spare', 'lose the limit with a handover',
       '    h.limit = c.limit\n', '')
mutant('PS66', 'limit', 'count a date that is years ahead as it is',
       'if date > wall { std.num.min(w.heard_at, wall) } else { date }', 'date')
mutant('PS67', 'limit', 'count every date from when it came',
       'if date > wall { std.num.min(w.heard_at, wall) } else { date }', 'std.num.min(w.heard_at, wall)')
mutant('PS68', 'limit', 'take the same date again when it is ahead of the clock',
       'if date > wall { head.issued_at > h.issued_at }', 'if date > wall { head.issued_at >= h.issued_at }')
mutant('PS69', 'limit', 'wait years before the date is signed anew',
       '    if date > wall.saturating_add(DATE_SLACK) { return wall }\n', '')
mutant('PS70', 'limit', 'begin the time anew with a restart',
       '    n.networks[k].heard_at = heard_at\n', '')
mutant('PS71', 'ends', 'bring a network up that has heard from nobody, when the end of a member comes',
       '    let stale = must_stop(n, k, now)\n', '    let stale = false\n')
mutant('PS72', 'node/state', 'forget when a date came',
       ', heard_at: n.heard_at(id), part',
       ', part')
mutant('PS41', 'node/age', 'take a key with a wrong letter',
       '    if sum != 1 || at != 32', '    if at != 32')
mutant('PS42', 'node/state', 'forget over a restart that another controller is ahead',
       'rival: if h.has_rival() { std.enc.hex_str(h.rival[0].proof) } else { "" }', 'rival: ""')

# ---- machines that speak another version ----

mutant('OV01', 'passing', 'tell and ask members that speak another version',
       'priv fn may_pass(n: Node, i: u32, t: u64) -> bool { carries(n, i, t) }', 'priv fn may_pass(n: Node, i: u32, t: u64) -> bool { usable(n, n.peers[i.to_u64()].line.current, t) }')
mutant('OV02', 'reports', 'stay awake for a controller that speaks another version',
       '    if carries(n, c, t) { .Some(is) } else { .None }\n', '    if n.peers[c.to_u64()].line.current != NONE { .Some(is) } else { .None }\n')

# ---- networks that hide their members: sight.blood, hidden.blood, hiding.blood and news.blood ----

mutant('HD01', 'hiding', 'forget the old numbers with the next revision',
       'if (first != 0 && first <= v.revision) || (seat', 'if (first != 0 && h.revision == v.revision) || (seat')
mutant('HD02', 'hiding', 'forget that whoever is out may still have its certificate',
       ' || (seat is .Some(i) && h.applicants[i].goes_by() is .Some(r) && r < v.revision) {', ' {')
mutant('HD03', 'hiding', 'let parts count from before the network hid its members the last time',
       't.oldest = if h.numbers.is_empty() { next } else { std.num.min(h.oldest, next) }', 't.oldest = std.num.min(h.oldest, next)')
mutant('HD04', 'hiding', 'keep the number of a certificate that has other groups',
       '    for g in groups { b.push_u16_be(g) }\n    std', '    std')
mutant('HD05', 'hiding', 'keep the number of a certificate that lets its member bridge now',
       '    b.push_byte(if bridge { 1 } else { 0 })\n', '    b.push_byte(0)\n')
mutant('HD06', 'hiding', 'say that nothing is new to somebody whose part has changed',
       'if same && h.shares[0].is_same_for(before[0], a) { continue }', 'if same { continue }')
mutant('HD07', 'hiding', 'say that nothing is new when the rules have changed',
       'let same = h.essence == essence && !before.is_empty()', 'let same = !before.is_empty()')
mutant('HD08', 'hiding', 'never give old numbers to those whom they do not concern',
       'first != 0 && h.void.any({', 'false && h.void.any({')
mutant('HD09', 'hiding', 'drop old numbers from a long list without a word',
       '        t.oldest = last\n', '')
mutant('HD10', 'hidden', 'take a part that does not lead to the root',
       '    if at != head.list { fail .Value }\n', '')
mutant('HD11', 'hidden', 'take a part without the certificate of whose it is',
       '    if !is_there { fail .Value }\n', '')
mutant('HD12', 'hidden', 'use one salt in all revisions',
       '    b.push_u64_be(c.revision)\n    b.push_bytes(who.b)\n', '    b.push_bytes(who.b)\n')
mutant('HD13', 'hidden', 'take a member without a number',
       'if m.number is .Some(x) { c.is_void(x) } else { true }', 'if m.number is .Some(x) { c.is_void(x) } else { false }')
mutant('HD14', 'hidden', 'take a number among the old ones that still belongs to a member',
       'if m.number is .Some(x) { c.is_void(x) } else { true }', 'm.number is .None')
mutant('HD15', 'sight', 'see only those that one may talk to, and not who may talk to one',
       's.first(a, b).0 || s.first(b, a).0', 's.first(a, b).0')
mutant('HD16', 'sight', 'hide somebody for a rule that stops one port',
       'else if is_bare(c.rules[i]) { set_bit(mut s.stops, i) }', 'else { set_bit(mut s.stops, i) }')
mutant('HD17', 'sight', 'forget that a route leads to a member',
       '    c.routes.any({ x => touches(r, x.target)', '    false && c.routes.any({ x => touches(r, x.target)')
mutant('HD18', 'sight', 'forget who may be behind a bridge',
       'if m.bridge || is_shared(r) { return true }', 'if is_shared(r) { return true }')
mutant('HD19', 'sight', 'hide members from each other that may send to a group',
       'if m.bridge || is_shared(r) { return true }', 'if m.bridge { return true }')
mutant('HD20', 'news', 'go on with somebody whose number is an old one',
       'a == me || (counts && !lost.contains(a))', 'a == me || counts')
mutant('HD21', 'news', 'go on with a part from before the oldest that counts',
       'let all = !same || part.revision < news.oldest', 'let all = !same')
mutant('HD22', 'news', 'trust an old part though our own number is an old one',
       'let counts = !lost.contains(me)', 'let counts = true')
mutant('HD23', 'news', 'measure the part of one controller by what another one says',
       'let all = !same || part.revision < news.oldest', 'let all = part.revision < news.oldest')
mutant('HD24', 'news', 'take settings that our own address does not fit',
       '    if (try c.check()) is .Err(_) { return part.clone() }\n', '')
mutant('HD25', 'news', 'work by a charter alone on a network that hid nobody before',
       '    if !part.hides { return false }\n', '')
mutant('HD30', 'passing', 'give another member all that we have',
       'if w.who == who { signed[HEAD_LEN..].to_vec() } else { news_of(signed) ?? [] }', 'signed[HEAD_LEN..].to_vec()')
mutant('HD31', 'passing', 'leave one that is cut off without an answer when we have nothing newer',
       '    if number == ours && have == n.networks[k].revision { ask_for(mut n, k, now, mut out) }\n', '')
mutant('HD32', 'passing', 'ask the controller for others as often as they ask',
       'if !hides(w) || is_adrift(w, now.mono) || (w.gossip.asked_for != 0 && w.gossip.asked_for + ASK_FOR_OTHERS > now.mono) { return }', 'if !hides(w) || is_adrift(w, now.mono) { return }')
mutant('HD33', 'passing', 'tell somebody the head who is no member',
       ' || n.hosted[h].has_rival() || !n.hosted[h].is_member(who) { return }', ' || n.hosted[h].has_rival() { return }')
mutant('HD34', 'passing', 'fetch a charter that is of no use without a part',
       '    if head.hides() && !hides(n.networks[k]) { return }\n', '')
mutant('HD35', 'passing', 'forget at once who is cut off',
       'if (at != 0 && at + ASKED_LATELY > now.mono) || wants_date(n.networks[k], now.wall) {', 'if wants_date(n.networks[k], now.wall) {')
mutant('HD36', 'passing', 'let the date run out of a member that has nothing to fetch',
       'if (at != 0 && at + ASKED_LATELY > now.mono) || wants_date(n.networks[k], now.wall) {', 'if at != 0 && at + ASKED_LATELY > now.mono {')
mutant('HD37', 'ends', 'work with somebody on the whole list whom the rules do not let us see',
       '    if c.hides { c.keep_seen(n.addr) }\n', '')
mutant('HD40', 'engine', 'take the part of another member for ours',
       '    if c.part_of is .Some(whose) && whose != a { return false }\n', '')
mutant('HD41', 'engine', 'tell the controller that we have what we have only heard of',
       'let have = own_revision(n.networks[k])\n    let more', 'let have = n.networks[k].revision\n    let more')
mutant('HD42', 'engine', 'fetch from others what the controller says is not about us',
       '        n.networks[k].gossip.offers.clear()\n        if n.networks[k].revision != 0', '        if n.networks[k].revision != 0')
mutant('HD43', 'engine', 'take our own part for a later date and no more',
       'let has_all = n.networks[k].part.is_empty() || read is .Ok(c) && c.is_news()', 'let has_all = true')
mutant('HD44', 'wire', 'send nothing to a member for whom nothing is new',
       '.Ok => 0, .Pending => 1, .Denied => 2, .Unknown => 3, .Outdated | .Over | .Stale => return', '.Pending => 1, .Denied => 2, .Unknown => 3, .Ok | .Outdated | .Over | .Stale => return')
mutant('HD45', 'handover', 'take a network over with a part of the list',
       '    if c.part_of is .Some(_) { fail .PartOnly }\n', '')
mutant('HD46', 'handover', 'tell a new controller which revision of the one before we have',
       '    if !n.networks[k].part.is_empty() { n.networks[k].part[0].revision = 1 }\n', '')
mutant('HD47', 'limit', 'lose our part with a later date',
       '    for b in 0..HEAD_LEN + LASTING_LEN { n.networks[k].signed[b] = signed[b] }\n', '    n.networks[k].signed = signed.to_vec()\n')
mutant('HD48', 'limit', 'hand out parts with the signature of an earlier date',
       '    h.past.drop_to(h.revision)\n', '')
mutant('HD49', 'spare', 'let parts of another controller with our key count beside ours',
       '        n.hosted[h].oldest = std.u64.MAX\n', '')
mutant('HD50', 'spare', 'take the part of a member for all that another controller has signed',
       'is .Ok(c) && c.part_of is .None {', 'is .Ok(c) {')
mutant('HD51', 'spare', 'fetch from every member that another controller is there',
       ' || (h.rival[0].head.revision >= revision && has_part)', '')
mutant('HD52', 'subnet', 'refuse another subnet to a network that hides its members',
       '    c.hides = false\n    for m in mut c.members', '    for m in mut c.members')
mutant('HD53', 'l2', 'let a member use an address that may belong to somebody hidden',
       '    if !s.hides { return false }\n', '    if six || !six { return false }\n')
mutant('HD54', 'l2', 'stop what a route leads to a member for',
       ' && !s.led.any({ r => r.1 == from && r.0.contains(ip) })', '')
mutant('HD60', 'node/state', 'forget over a restart whose the old numbers were',
       'void: pack_numbers(h.void),', 'void: [],')
mutant('HD61', 'node/state', 'say after a restart that nothing is new to somebody of whom that is not known',
       'part_at: if a.part_at == 0 { h.revision } else { std.num.min(a.part_at, h.revision) }', 'part_at: a.part_at')
mutant('HD62', 'node/state', 'forget our own part over a restart',
       '    if !f.part.is_empty() && !f.part_by.is_empty() {', '    if false {')
mutant('HD63', 'node/api', 'make a closed network in which all see all',
       'if rest.hides is .None && vein.l2.closes(n.hosted[last].rules) {', 'if false {')
mutant('HD64', 'node/hiding', 'give somebody the whole list where nobody is hidden',
       'priv fn check_hides(h: vein.Hosted) fails { Refusal } { if !h.hides {', 'priv fn check_hides(h: vein.Hosted) fails { Refusal } { if false {')
mutant('HD65', 'node/api', 'wait for members that never saw who was put out',
       'may_miss: h.may_miss(a),', 'may_miss: a.may_miss(h.revision),')
mutant('HD66', 'hiding', 'forget the number of a machine that the controller was told to forget',
       '            else if seat is .None && v.addr != nobody() { t.gone.push(v) }\n', '')
mutant('HD67', 'hiding', 'let a machine that was forgotten trust its old part when it is in again',
       'if seats.contains(v.addr) { t.void.push(v) } else { t.gone.push(v) }', 't.gone.push(v)')
mutant('HD68', 'hiding', 'have everybody carry the old numbers, also those whom nobody sees who may need them',
       '    let first = h.wanted_from(a, by, now)\n', '    let first = std.num.max(h.wanted_from(a, by, now), 1)\n')
mutant('HD69', 'hiding', 'give out old numbers at once and not once an hour',
       'let turn = now.saturating_add(shift) / SPREAD_EVERY', 'let turn = now.saturating_add(shift) / SPREAD_EVERY + 1')
mutant('HD70', 'handover', 'let in whoever may have been put out, with a handover',
       '    for a in mut made.applicants { if a.addr != n.addr && lost.contains(a.addr) { a.authorized = false } }\n', '')
mutant('HD71', 'news', 'lose all members with a handover because our own certificate is an old one',
       '.Some((part.with_settings_of(news), part.lost_to(news, same)))', '.Some((part.under(news, n.addr, same), []))')
mutant('HD72', 'spare', 'say that nothing is new to somebody who may have the part of another controller',
       '    n.hosted[h].essence = [0; 32]\n', '')
mutant('HD73', 'engine', 'overlook that a member has heard of something later than we have signed',
       'let knows = std.num.max(have, heard_of(fields))', 'let knows = have')
mutant('HD74', 'hiding', 'take somebody who may have the whole list for one that has it',
       'a.whole && !a.part_only && a.has is .Some(r) && r != 0 }', 'a.whole }')
mutant('HD75', 'spare', 'go by what we have given to a member, and not by what another controller has',
       'h.find(a) is .Some(i) && h.applicants[i].part_only', 'h.find(a) is .Some(i) && !h.applicants[i].whole')
mutant('HD76', 'node/state', 'forget over a restart the numbers of machines that were forgotten',
       'gone: pack_numbers(h.gone),', 'gone: [],')
mutant('HD77', 'node/state', 'forget over a restart who has only a part',
       'part_only: a.part_only, part_at: a.part_at,\n', 'part_at: a.part_at,\n')
mutant('HD78', 'hiding', 'forget the machine that was forgotten last when the list of those is full',
       '        t.gone.sort_by { a, b => a.revision.cmp(b.revision) }\n', '')

# ---- very many members ----

mutant('LM01', 'hiding', 'have all of a large network see all others',
       'count > MAX_MEMBERS && seen > count * MAX_MEMBERS && seen > before[0].seen_in_all()', 'false')
mutant('LM02', 'hiding', 'refuse to put somebody out of a network where too many see each other',
       ' && seen > before[0].seen_in_all()', '')
mutant('LM03', 'hiding', 'have thousands see each other again when hiding ends',
       '    if !on && seats_taken(h) > MAX_MEMBERS { h.take_back(back); fail .Full }\n', '')
mutant('LM04', 'hiding', 'say one by one what is new to a member that sees others by new rules',
       'if !same_view || before[0].kind_of(a) != h.shares[0].kind_of(a) {', 'if before[0].kind_of(a) != h.shares[0].kind_of(a) {')
mutant('LM05', 'hiding', 'say one by one what is new to a member that has got another group',
       'if !same_view || before[0].kind_of(a) != h.shares[0].kind_of(a) {', 'if !same_view {')
mutant('LM06', 'hidden', 'tell a member that somebody is gone whom it never saw',
       'else if x.was is .Some(k) && s.sieve.sees(mine, k) { push_entry', 'else if x.was is .Some(_) { push_entry')
mutant('LM07', 'hidden', 'keep to ourselves that somebody is gone',
       'else if x.was is .Some(k) && s.sieve.sees(mine, k) { push_entry', 'else if x.was is .Some(k) && s.sieve.sees(mine, k) && at is .Some(_) { push_entry')
mutant('LM08', 'ledger', 'go by the last of several changes for how somebody was before',
       '    list.sort()\n    let out: Vec<Touched> = []', '    list.sort_by { a, b => if a.0 != b.0 { a.0.cmp(b.0) } else { b.1.cmp(a.1) } }\n    let out: Vec<Touched> = []')
mutant('LM09', 'hiding', 'give a member what is new since a revision that we do not remember',
       'w.from <= w.to && h.past.knows(w.from, h.revision) &&', 'w.from <= w.to &&')
mutant('LM10', 'hiding', 'forget each revision with the next one',
       'priv const MAX_EARLIER: u64 = 3', 'priv const MAX_EARLIER: u64 = 1')
mutant('LM11', 'hiding', 'give out who saw whom long after that was so',
       'retain({ e => e.since + EARLIER_FOR > t })', 'retain({ _e => true })')
mutant('LM12', 'engine', 'let strangers take the places of members',
       'std.num.min(n.room + n.kin, (SLOT_MASK.to_u64() + 1) / SLOTS_EACH)', 'n.room')
mutant('LM13', 'engine', 'build on what we have heard of and not on our part',
       'let base = if n.networks[k].part.is_empty() { n.networks[k].signed.clone() } else { n.networks[k].part[0].signed.clone() }', 'let base = n.networks[k].signed.clone()')
mutant('LM14', 'news', 'tell another member since when we have our part',
       'if w.head is .None || (giver != NONE && hides(w)) { 0 }', 'if w.head is .None { 0 }')
mutant('LM15', 'hiding', 'build the whole list on a part of it',
       '    // Neither builds on the other.\n    h.applicants[i].anew_at = h.revision\n', '')
mutant('LM16', 'controller', 'take somebody else for a member whose place has changed',
       ' && h.applicants[h.seats[from].1].addr == who {', ' {')
mutant('LM17', 'known', 'ask nobody again once one Vein knows all',
       '        if good.contains(known) { continue }\n', '        if !good.is_empty() { continue }\n')
mutant('LM18', 'hiding', 'write down thousands who knew somebody that was put out',
       'if list.len() > MAX_SEERS { .None } else { .Some(move list) }', '.Some(move list)')
mutant('LM19', 'engine', 'think that somebody knows because it has begun to fetch',
       '{ begins_fetch(mut n, net, who, now.mono) }', '{ noticed(mut n, net, who) }')
mutant('LM20', 'engine', 'look for an announcement in a list that is not sorted',
       '    n.notices.push(move w)\n    n.notices_sorted = false\n', '    n.notices.push(move w)\n')
mutant('LM21', 'controller', 'let strangers keep the operator from a change',
       'if e != .Crowded { fail e }', 'fail e')
mutant('LM22', 'joins', 'say that somebody is in whom the operator could not let in',
       'if !h.applicants[i].unsigned || (only_strangers && !h.applicants[i].stranger) { continue }', 'if !h.applicants[i].unsigned { continue }')
mutant('LM23', 'joins', 'keep strangers that are gone for as long as others knock',
       'if gone.is_empty() { try h.sign_next(by, wall) } else { try h.publish(by, wall) }', 'try h.sign_next(by, wall)')
mutant('LM24', 'joins', 'sign a new revision for strangers who cannot get in',
       'if gone.is_empty() { try h.sign_next(by, wall) } else { try h.publish(by, wall) }', 'try h.publish(by, wall)')
mutant('LM25', 'controller', 'take somebody for no stranger any more when the operator could not let it in',
       '        h.applicants[i].ignored = was_ignored\n        h.applicants[i].stranger = was_stranger\n', '        h.applicants[i].ignored = was_ignored\n')
mutant('LM26', 'member_groups', 'take somebody for no stranger any more when its groups could not be changed',
       'h.applicants[i].groups = move was; h.applicants[i].stranger = was_stranger; fail e', 'h.applicants[i].groups = move was; fail e')
mutant('LM27', 'joins', 'sign again and again for a stranger who cannot get in',
       '    if made is .Err(.Crowded) && came == 1 { h.crowded_at = h.revision }\n', '')
mutant('LM41', 'joins', 'keep out one who would fit because two came at once',
       'if made is .Err(.Crowded) && came == 1 {', 'if made is .Err(.Crowded) {')
mutant('LM42', 'controller', 'forget who is a member when somebody else goes',
       '    for s in mut h.seats { if s.1 > i { s.1 -= 1 } }\n', '')
mutant('LM28', 'hiding', 'cut a part again for each revision that a member says it has',
       'if !h.past.has_part(w, tells) {', 'if !h.past.has_part(w, true) {')
mutant('LM29', 'hiding', 'have somebody begin anew who is halfway through what is new',
       'w.from != 0 && (h.past.has_part(w, true) || (w.from <= w.to', 'w.from != 0 && ((w.from <= w.to')
mutant('LM30', 'hiding', 'go on hiding because of strangers who have just come',
       'if !on && seats_taken(h) > MAX_MEMBERS { h.send_back(true) } else { [] }', '[]')
mutant('LM31', 'hiding', 'forget what one has missed that loses the whole list',
       '    if old { h.applicants[i].part_at = h.revision }\n', '')
mutant('LM32', 'controller', 'forget the strangers of an open network when a change fails',
       'h.sign_next(by, wall) catch { x => { h.take_back(back); fail x } }', 'h.sign_next(by, wall)?')
mutant('LM33', 'ledger', 'let one member push out what others are halfway through',
       '    let own = g.parts.filter({ t => t.owner == w.who }).len()\n', '    let own = 0u64\n')
mutant('LM34', 'engine', 'have a server that sees thousands wait for its part',
       'dues.may_fetch(all, CHUNK', 'dues.may_fetch(0, CHUNK')
mutant('LM35', 'hiding', 'send a laptop as much at once as a server',
       'if h.gets_part(who.addr()) && h.work_out(by) { h.shares[0].length_of(who.addr()) } else { h.signed.len() }', 'h.signed.len()')
mutant('LM37', 'hiding', 'send somebody who is out as much at once as a member',
       '    if !h.is_member(who) { return 0 }\n    if h.gets_part(', '    if h.gets_part(')
mutant('LM38', 'engine', 'listen to a stranger as often as it likes',
       '    if !n.hosted[h].is_noted(who) && !n.peers[i.to_u64()].dues.may_knock(now.mono) { return }\n', '')
mutant('LM39', 'engine', 'keep as many strangers as a network had members that is gone',
       'for look in 0..2u64 { if n.peers.len()', 'for look in 0..1u64 { if n.peers.len()')
mutant('LM40', 'controller', 'take one that is out for a member that may ask as often as it likes',
       'h.applicants[i].key == who && h.applicants[i].authorized && !h.applicants[i].unsigned }', 'h.applicants[i].key == who }')
mutant('LM36', 'dues', 'have pieces use up what other answers need',
       'vein.spend(mut d.pieces, ANSWER_COST / parts, std.num.max(', 'vein.spend(mut d.answers, ANSWER_COST / parts, std.num.max(')
