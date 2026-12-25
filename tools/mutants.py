"""The mutants `mutate.py` tries. `old` must occur exactly once in the file.

`equivalent` says why no test can or should see the change. The script fails if a test sees it anyway.
"""

MUTANTS = []


def mutant(id, file, what, old, new, equivalent=None):
    m = {"id": id, "file": f"{file}.blood" if "/" in file else f"core/{file}.blood", "what": what, "old": old, "new": new}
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

# ---- controller ----

mutant('C01', 'controller', 'admit everyone to a closed network',
       '    if !h.open { return .Pending }\n',
       '')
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
       '    if h.applicants.len() >= MAX_APPLICANTS && !forget_oldest(mut h) { return .Denied }\n',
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
       'w.tag == tag && w.seats.contains(i) && !w.config.is_empty() }) else { return }\n    let .Some(m) = n.networks[k].seats.get_cloned(i) else { return }\n',
       'w.tag == tag && !w.config.is_empty() }) else { return }\n    let .Some(m) = n.networks[k].seats.get_cloned(i) else { push_frame(mut out, k.to_u32(), frame); return }\n')
mutant('E02', 'engine', 'keep the seats of removed members',
       '        n.networks[k].seats.clear()\n',
       '')
mutant('E03', 'engine', 'skip the handshake timestamp check',
       '    let refuse = if fresh { n.peers[at].last_initiation != 0',
       '    let refuse = if order is .Equal || fresh { n.peers[at].last_initiation != 0')
mutant('E04', 'engine', 'answer handshakes from strangers',
       'if known is .None && !n.is_heart && n.hosted.is_empty() {',
       'if false && known is .None {')
mutant('E05', 'engine', 'accept a card for another session key',
       '            if public.x != n.peers[at].x { return }\n',
       '')
mutant('E06', 'engine', 'let any peer send NET_STATUS',
       'if status is .Ok || n.peers[i.to_u64()].addr != .Some(net.controller) { return }',
       'if status is .Ok { return }')
mutant('E07', 'engine', 'let any peer send NET_CHUNK',
       '    if n.peers[i.to_u64()].addr != .Some(net.controller) { return }\n    let .Some(k) = network_at(n, net) else { return }\n    if n.networks[k].fetch.is_empty()',
       '    let .Some(k) = network_at(n, net) else { return }\n    if n.networks[k].fetch.is_empty()')
mutant('E08', 'engine', 'put a lower revision in force',
       '    if c.revision <= n.networks[k].revision { return false }\n',
       '')
mutant('E09', 'engine', 'fetch the revision in force again',
       '    if head.revision <= n.networks[k].revision {',
       '    if head.revision < n.networks[k].revision {')
mutant('E10', 'engine', 'let any peer send NET_HEAD',
       '    if n.peers[i.to_u64()].addr != .Some(net.controller) { return }\n    let .Some(k) = network_at(n, net) else { return }\n    if n.networks[k].refused',
       '    let .Some(k) = network_at(n, net) else { return }\n    if n.networks[k].refused')
mutant('E11', 'netconf', 'skip the hash of the certificates',
       ' || list_hash(pieces, p) != head.list { fail .Value }',
       ' { fail .Value }')
mutant('E12', 'engine', 'give the member list to anyone who asks',
       '    if !n.hosted[h].is_member(who) {\n        // It was one',
       '    if false && !n.hosted[h].is_member(who) {\n        // It was one')
mutant('E13', 'engine', 'believe UNREACHABLE from any peer',
       '        .Unreachable { addr } => {\n            if !n.peers[at].heart { return }\n',
       '        .Unreachable { addr } => {\n',
       equivalent='The check of the path refuses it too: no path runs through a peer that is not a heart.')
mutant('E14', 'engine', 'ignore UNREACHABLE',
       '        .Unreachable { addr } => {\n            if !n.peers[at].heart { return }\n',
       '        .Unreachable { addr } => {\n            if n.peers[at].live { return }\n')
mutant('E15', 'engine', 'accept RELAYED from any peer',
       'if !n.peers[at].heart || !(route is .Direct(_)) { return }',
       'if !(route is .Direct(_)) { return }')
mutant('E16', 'engine', 'relay for others without being a heart',
       '        .Relay { dst, packet } => {\n            if !n.is_heart { return }\n',
       '        .Relay { dst, packet } => {\n')
mutant('E17', 'engine', 'take endpoints from peers that share no network',
       '            if !punches(n, i) { return }\n            let before',
       '            let before')
mutant('E18', 'engine', 'probe multicast and loopback addresses',
       'if !may_probe(e) || is_overlay',
       'if is_overlay')
mutant('E19', 'engine', 'probe addresses inside our own network',
       '|| is_overlay(n, e) ||',
       '||')
mutant('E20', 'engine', 'never rekey with a member',
       'if n.slots[n.peers[at].current.to_u64()].session[0].wants_rekey(now.mono) {',
       'if false {',
       equivalent='The timer renews the same session within a tenth of a second.')
mutant('E21', 'engine', 'never rekey with a heart',
       '    let due = in_use && (',
       '    let due = !n.peers[at].heart && in_use && (')
mutant('E22', 'engine', 'never send a keepalive',
       'if n.peers[at].owed != 0 && ',
       'if false && ')
mutant('E23', 'engine', 'never notice a silent peer',
       '    let lost = n.peers[at].unanswered != 0 && n.peers[at].unanswered + DEAD_AFTER < t',
       '    let lost = false')
mutant('E24', 'engine', 'drop what is sent while a handshake runs',
       'if n.peers[at].waiting.len() < MAX_QUEUE {',
       'if false {')
mutant('E25', 'engine', 'never ask for a cookie under load',
       'if n.handshakes <= CALM_HANDSHAKES { return true }',
       'if n.handshakes > 0 { return true }')
mutant('E26', 'engine', 'do not retry at once when a cookie arrives',
       '        // Try again at once, now with a cookie.\n        n.peers[at].pending_sent = 0\n',
       '        {}\n')
mutant('E27', 'engine', 'never expire a direct path',
       'p.direct_ack + ttl > now && (p.direct_late == 0',
       'ttl > 0 && (p.direct_late == 0')
mutant('E28', 'engine', 'send on a direct path that has expired',
       'if p.direct is .Some(e) && direct_alive(n, i, now) {',
       'if p.direct is .Some(e) {')
mutant('E29', 'engine', 'leave a path for one that is no faster',
       'if rtt + rtt / 4 >= n.peers[at].rtt { return }',
       '{}')
mutant('E30', 'engine', 'a heart keeps the first address of a client',
       '            if n.is_heart && !n.peers[at].heart && !is_only_trying(n.peers[at], from, plain, now.mono) {\n                n.peers[at].direct = .Some(from)',
       '            if n.is_heart && !n.peers[at].heart {\n                if n.peers[at].direct is .None { n.peers[at].direct = .Some(from) }')
mutant('E31', 'engine', 'never ask again for a lost config chunk',
       'if asked != 0 && asked + CHUNK_RETRY > now.mono { continue }',
       'if asked != 0 { continue }')
mutant('E32', 'engine', 'send unknown unicast to every member, not to bridges',
       'if plan is .Bridges && !n.networks[k].config[0].members[m].bridge { continue }',
       '{}')
mutant('E33', 'engine', 'forward broadcasts from wire to wire',
       '    push_frame(mut out, k.to_u32(), frame)\n}',
       '    push_frame(mut out, k.to_u32(), frame)\n    if frame[0] & 1 == 0 { return }\n    let again = std.bytes.Bytes.new()\n    put_frame(mut again, tag, frame)\n    for j in 0..n.networks[k].peers.len() {\n        if j != m.to_u64() { send_frame(mut n, k, j.to_u32(), again, now, mut out) }\n    }\n}')
mutant('E34', 'engine', 'keep sessions with peers of a network we left',
       'n.networks.truncate(n.networks.len() - 1) }\n    settle_peers(mut n, now)\n',
       'n.networks.truncate(n.networks.len() - 1) }\n    let _ = now\n')
mutant('E35', 'engine', 'evict members when the peer table is full',
       'p.live && !is_needed(p) && !p.member }',
       'p.live && !p.member }')
mutant('E36', 'engine', 'open the NAT with probes that travel all the way',
       'out.datagrams[d].short = true',
       'out.datagrams[d].short = false')
mutant('E37', 'engine', 'probe for real at once, without waiting for the peer to open its NAT',
       'n.peers[at].next_probe = now.mono + PUNCH_WAIT\n',
       'n.peers[at].next_probe = now.mono\n')
mutant('E38', 'engine', 'believe a heart about paths that do not run through it',
       '            if !(path is .Some(.Relay { heart, .. }) && heart == i) { return }\n',
       '            let _ = path\n')
mutant('E39', 'engine', 'put no limit on probes to guessed endpoints',
       ' || !spend(mut n.peers[at].guesses, GUESS_COST, GUESS_BURST, now.mono)',
       '')
mutant('E40', 'engine', 'answer config requests without limit',
       '    if net.controller != n.addr || !spend(mut n.peers[i.to_u64()].answers, ANSWER_COST, ANSWER_BURST, now.mono) { return }',
       '    if net.controller != n.addr { return }')
mutant('E41', 'engine', 'take a new version of a vessel from a heart that is not in it',
       'if !n.grafts[k].vessel[0].hearts.any({ w => w.key.x == x }) || !follows(',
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
       '            if !may_answer(mut n, i, n.grafts[k].signed.len(), now.mono) { return }\n            n.message.clear()\n            put_vessel(',
       '            n.message.clear()\n            put_vessel(')
mutant('E47', 'engine', 'tell anyone about our arteries, without being a heart',
       '    if !n.is_heart { return }\n    for k in 0..n.grafts.len() {',
       '    for k in 0..n.grafts.len() {')
mutant('E48', 'engine', 'serve as a heart when a vessel pairs our session key with another signing key',
       'if key == n.identity.public { serve = true }',
       'if key.x == n.identity.public.x { serve = true }')
mutant('E49', 'engine', 'keep strangers when we are a heart no more',
       'if !serve && n.hosted.is_empty() && may_evict(',
       'if false && may_evict(')
mutant('E50', 'engine', 'keep a heart that no vessel lists any more',
       '        n.peers[i].heart = place is .Some(_)\n',
       '        n.peers[i].heart = place is .Some(_) || was_heart\n')
mutant('E51', 'engine', 'never try the second endpoint of a heart',
       '        let e = n.peers[at].homes[(k + step) % count]\n',
       '        let e = n.peers[at].homes[(k + step * count) % count]\n')
mutant('E52', 'engine', 'forget which endpoint of a heart answered',
       '    if n.peers[at].heart && !n.peers[at].fallen && n.peers[at].trying is .Some(e) { n.peers[at].home = .Some(e) }\n',
       '')
mutant('E53', 'engine', 'relay through the farthest heart',
       'distance(n, r) < distance(n, best)',
       'distance(n, r) > distance(n, best)')
mutant('E54', 'engine', 'never go back to a nearer heart',
       'heart_answers(n, via, now) && distance(n, best) + distance(n, best) / 4 >= distance(n, via) {',
       'heart_answers(n, via, now) {')
mutant('E55', 'engine', 'ask a heart to forward what is meant for itself',
       '    put_relayed(mut n.envelope, src, packet)\n',
       '    if n.peers[i.to_u64()].heart { put_relay(mut n.envelope, src, packet) } else { put_relayed(mut n.envelope, src, packet) }\n')
mutant('E56', 'engine', 'ask for newer vessels only when a session opens',
       'n.peers[at].vessels_sent + poll <= t)',
       'n.peers[at].vessels_sent + poll == 0)')
mutant('E57', 'engine', 'look for a heart inside our own network',
       'if step == count || !is_overlay(n, e) {',
       'if step > 0 {')
mutant('E58', 'engine', 'keep cards only while we are a heart',
       '                if n.peers[at].public == .Some(public) {',
       '                if n.is_heart && n.peers[at].public == .Some(public) {')
mutant('E59', 'engine', 'take a cookie to the next endpoint of the heart',
       '    if !n.peers[at].cookied { next_home(mut n, i) }\n',
       '    next_home(mut n, i)\n')
mutant('E60', 'engine', 'let a vessel name its hearts for good',
       '                name_peer(mut n, i, key, false)\n                n.peers[i.to_u64()].heart = true\n',
       '                name_peer(mut n, i, key, true)\n                n.peers[i.to_u64()].heart = true\n')
mutant('E61', 'engine', 'check every signature a heart sends',
       'if !spend(mut n.peers[i.to_u64()].proofs, PROOF_COST, PROOF_BURST, now.mono) || !signature',
       'if !signature')
mutant('E62', 'engine', 'never notice that a seed has restarted',
       ' || (only_seed && age >= SEED_RENEW)',
       '')
mutant('E63', 'engine', 'let another aorta replace the one we have',
       '        if !replaces(n.grafts[k].vessel[0], signed) { return false }\n',
       '        if w.kind is .Artery && !replaces(n.grafts[k].vessel[0], signed) { return false }\n')
mutant('E64', 'engine', 'keep paths found before a peer became a heart, or was one',
       '        if n.peers[i].heart != was_heart { change_role(mut n, i) }\n',
       '')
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
       'if !allowed(c.rules, frame) { return .Some(.Rule) }',
       '{}')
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
       '    if head.id.controller != controller.addr() { return .None }\n',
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
       '.Unknown => return false,',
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
       '        n.notices.push(Notice { net: gone.id, key: a.key, next: now.mono + SECOND, sent: 1, wake: false })\n',
       '')
mutant('E68', 'engine', 'forget a member before it hears that its network is gone',
       ' && !n.notices.any({ w => w.key.x == n.peers[i].x })',
       '')
mutant('E69', 'engine', 'stay on our own network when it is gone',
       'let .Some(h) = hosted_at(n, id) else { take_down(mut n, k, .Unknown, now, mut out); return }',
       'let .Some(h) = hosted_at(n, id) else { return }')
mutant('E70', 'engine', 'load our own network again when it is gone',
       '    if id.controller == n.addr && hosted_at(n, id) is .None { return false }\n',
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
mutant('K02', 'streams', 'tell peers nothing when UDP works again',
       'n.peers[at].reoffer = true',
       'n.peers[at].reoffer = false')
mutant('K03', 'streams', 'keep a connection on which the heart is silent',
       'return late + STREAM_LATE > t',
       'return true')
mutant('K04', 'streams', 'stay on UDP when it fails again',
       '        if n.peers[at].mute != 0 && n.peers[at].mute + FALL_AGAIN <= t { fall_back(mut n, i, t) }\n',
       '')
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

# ---- who may ask what, and the queue behind the Windows driver ----

mutant('A08', 'node/invite', 'take an invite that was cut off',
       '    if parts.len() != 5 || !parts[4].is_empty() {',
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
       'first == "status" || first == "network" || first == "artery" }',
       'first == "status" || first == "network" || first == "artery" || first == "controller" }')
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
       '    if n.peers[at].fit != .Ok && !(m is .Hello { .. }) { return }\n',
       '')
mutant('V02', 'engine', 'do not notice that a peer no longer takes our version',
       'else if oldest > PROTOCOL_VERSION { .WeAreTooOld } else { .Ok }',
       'else { .Ok }')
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
mutant('V07', 'engine', 'send fields in NET_HELLO to a controller that did not say it reads them',
       'if n.peers[c.to_u64()].net_fields { put_net_hello_with',
       'if true { put_net_hello_with')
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
       ' || here > most {',
       ' {')
mutant('X02', 'tolls', 'no limit for all strangers together',
       ' || all > most',
       '')
mutant('X03', 'tolls', 'no limit for one key',
       'mine > most || ',
       '')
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
       '    wide >= share_of(',
       '    wide >= 9 * share_of(')
mutant('J03', 'joins', 'do not count IPv6 by /64',
       ' || (from.near != from.wide && near >= share_of(h, PART_NEAR))',
       '')
mutant('J04', 'joins', 'forget that a small subnet has fewer places',
       'std.num.min(MAX_MEMBERS, host_bits(h.v4_prefix).to_u64() - 1)',
       'MAX_MEMBERS')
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
       '    n.peers.any({ p => p.live && p.last_rx != 0 && p.last_rx + DEAF_AFTER > now })',
       '    true')
mutant('J10', 'joins', 'believe a place from any heart',
       'if !(sought.1 is .Relay { heart: via, .. } && via == heart) { return }',
       '')
mutant('J11', 'joins', 'take the place from what a packet says',
       'let came = n.peers[at].came ?? route',
       'let came = route')
mutant('J12', 'joins', 'leave out who could spoil the config for all',
       '        || h.applicants.any({ a => a.authorized && h.id.mac(a.addr) == mac }) { fail .Clash }',
       '        { fail .Clash }')
mutant('J13', 'joins', 'keep relaying without limit for a stranger that is gone',
       'n.peers[i.to_u64()].member = false',
       '{}')
mutant('J14', 'controller', 'drop a stranger that the operator has named',
       '    h.applicants[i].bridge = bridge\n    h.applicants[i].stranger = false\n',
       '    h.applicants[i].bridge = bridge\n')
mutant('J15', 'engine', 'tell everybody where a client is',
       'n.peers[j.to_u64()].spoke_to is .Some(a) && n.peers[at].addr == .Some(a)',
       'n.peers[at].addr is .Some(_)')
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
mutant('Y06', 'reports', 'report to a controller that does not read it',
       '!n.peers[c.to_u64()].reports || ',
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

# ---- the pieces of a config ----

mutant('Z01', 'netconf', 'skip the hash of the charter',
       ' || std.crypto.blake2s_256(pieces[p.charter.from..p.charter.to]) != head.charter { fail .Value }',
       ' { fail .Value }')
mutant('Z02', 'netconf', 'ignore a field of the charter that must be known',
       'f.kind != CHARTER_NO_BROADCAST { return true }',
       'f.kind != CHARTER_NO_BROADCAST { return false }')
mutant('Z03', 'netconf', 'take a member whose certificate has a field that must be known',
       '            _ => if f.kind & MUST_KNOW != 0 { known = false }\n        }\n    }\n    if !known { c.barred',
       '            _ => {}\n        }\n    }\n    if !known { c.barred')
mutant('Z04', 'netconf', 'ignore an unknown condition of a rule',
       'list.any({ x => x.kind > RULE_DPORT }) { return true }',
       'list.any({ x => x.kind > RULE_DPORT }) { return false }')
mutant('Z05', 'netconf', 'take a certificate whose address is not that of its keys',
       '|| m.key.addr() != addr { return false }',
       '{ return false }')
mutant('Z06', 'netconf', 'take the pieces of another network',
       ' && b[1] == SUITE && std.bytes.eq(b[2..START_LEN], id.octets())',
       ' && b[1] == SUITE && id.number == id.number')
mutant('Z07', 'netconf', 'take entries in any order',
       'if last is .Some(before) && !(std.bytes.cmp(before.b, addr.b) is .Less) { return .None }',
       '{}')
mutant('Z08', 'engine', 'wait for the pieces of a config as if nobody had to answer',
       '|| plain[0] == NET_FETCH }',
       '}')
mutant('Z09', 'netconf', 'forget the addresses of members we cannot read',
       '        if b.v4 != 0 { v4s.push(b.v4) }\n    }\n    if !routes_ok',
       '    }\n    if !routes_ok')
mutant('Z10', 'netconf', 'sign every piece anew',
       '    if old.len() == piece.len() + SIGNATURE_LEN && std',
       '    if false && old.len() == piece.len() + SIGNATURE_LEN && std')
mutant('Z11', 'netconf', 'keep an old piece that says something else',
       '        && std.bytes.eq(old[fields..piece.len()], piece.view_of()[fields..]) {',
       ' {')
mutant('Z12', 'controller', 'forget that the charter changed',
       '    if charter { h.changed.push(Change { revision: next, addr: .None }) }\n',
       '    let _ = charter\n')
mutant('Z13', 'controller', 'claim to know what came before when we do not',
       'let knows = h.known_from != 0 && from >= h.known_from && from <= h.revision',
       'let knows = from <= h.revision')
mutant('Z14', 'controller', 'drop half a revision from what is remembered',
       '    h.changed.retain({ x => x.revision > from })\n',
       '    h.changed.retain({ x => x.revision >= from })\n    h.known_from = from - 1\n')
mutant('Z15', 'controller', 'send the changes of one revision less',
       'if x.revision <= from { made.from = x.revision; continue }',
       'if x.revision <= from + 1 { made.from = x.revision; continue }')
mutant('Z16', 'controller', 'keep every transfer',
       '    if h.transfers.len() >= MAX_TRANSFERS {',
       '    if h.transfers.len() >= 10_000 {')
mutant('Z17', 'controller', 'serve a present config under any revision',
       '    if to != h.revision || h.signed.len() <= HEAD_LEN { return .None }',
       '    if h.signed.len() <= HEAD_LEN { return .None }')
mutant('Z18', 'engine', 'let a head count that we have not asked for after a refusal',
       '    if n.networks[k].refused { return }\n',
       '')
mutant('Z19', 'engine', 'take another config under the revision in force',
       '        if h.revision == head.revision && !h.agrees(head) { report_torn(mut n, k, mut out); return }\n        if head.revision < h.revision',
       '        if head.revision < h.revision')
mutant('Z20', 'engine', 'take another config under the revision we are fetching',
       '            if !quiet { return }\n',
       '')
mutant('Z21', 'engine', 'let an older head replace a fetch',
       '        if head.revision < on.revision { return }\n',
       '')
mutant('Z22', 'engine', 'drop a fetch for every newer head',
       '} else if n.networks[k].fetch[0].heard + 2 * SECOND > now.mono {',
       '} else if false {')
mutant('Z23', 'engine', 'report a torn config every time',
       '    if n.networks[k].torn { return }\n',
       '')
mutant('Z24', 'engine', 'stay on a network whose settings we do not understand',
       '    n.networks[k].config.clear()\n    out.events.push(Event.NetworkDown(n.networks[k].id))\n    settle_peers(mut n, now)\n}\n\n/// The controller says that we are not',
       '    out.events.push(Event.NetworkDown(n.networks[k].id))\n    settle_peers(mut n, now)\n}\n\n/// The controller says that we are not')
mutant('Z25', 'engine', 'do not save a config that is too new for us',
       '    n.networks[k].state = .Outdated\n    n.networks[k].settled = true\n    n.networks[k].signed = signed.to_vec()\n',
       '    n.networks[k].state = .Outdated\n    n.networks[k].settled = true\n    let _ = signed\n')
mutant('Z26', 'engine', 'go on when our own certificate says more than we know',
       '    if c.barred.any({ b => b.addr == a }) {',
       '    if false && c.barred.any({ b => b.addr == a }) {')
mutant('Z27', 'engine', 'give up when the pieces do not fit',
       '    if done.from != 0 {\n        n.networks[k].asked',
       '    if false && done.from != 0 {\n        n.networks[k].asked')
mutant('Z28', 'engine', 'let any peer send NET_PART',
       '    if n.peers[i.to_u64()].addr != .Some(net.controller) { return }\n    let .Some(k) = network_at(n, net) else { return }\n    if n.networks[k].fetch.is_empty() || n.networks[k].fetch[0].head',
       '    let .Some(k) = network_at(n, net) else { return }\n    if n.networks[k].fetch.is_empty() || n.networks[k].fetch[0].head')
mutant('Z29', 'l2', 'send frames to a member that we cannot read',
       'return if member == me || member == BARRED { .Drop(.NoRoute) }',
       'return if member == me { .Drop(.NoRoute) }')
mutant('Z30', 'l2', 'answer ARP for a member that we cannot read',
       '    if member == me || member == BARRED { return .None }\n',
       '    if member == me { return .None }\n')
mutant('Z31', 'l2', 'let others use the IPv4 address of a member that we cannot read',
       '        if b.v4 != 0 { s.v4s.push(Row { hi: 0, lo: b.v4.to_u64(), member: BARRED }) }\n',
       '')
mutant('Z32', 'node/state', 'leave a network of version 2 as it is',
       '        if h.revision > 0 && h.signed.is_empty() && (try h.publish(n.identity, now.wall)) is .Ok { h.touch(now.wall); out.events.push(vein.Event.HostedChanged(h.id)) }\n',
       '')
mutant('Z33', 'engine', 'forget what a member saved from version 2',
       'else { try open_old_config(signed, controller) }',
       'else { try open_config(signed, controller) }')
mutant('Z34', 'controller', 'let a member push out what others are halfway through',
       'let rank = (t.asked + TRANSFER_IDLE <= now, count, t.to == h.revision)',
       'let rank = (t.asked + TRANSFER_IDLE <= now, count - count, t.to == h.revision)')
mutant('Z35', 'controller', 'take pieces for the right ones whatever somebody has',
       't.to == to && t.from <= from && from <= t.last',
       't.to == to && (t.from != 0 || from == 0)')
mutant('Z36', 'engine', 'let approvals wait for the next question',
       '    if had || !(status is .Pending) { n.networks[k].refused = true }',
       '    n.networks[k].refused = true')
mutant('Z37', 'controller', 'take what several members fetch for the property of the first',
       '    if h.transfers[t].owner != who { h.transfers[t].shared = true }\n',
       '')
mutant('Z38', 'controller', 'leave a member stuck that wanted what is new and gets everything',
       'if from != 0 && h.transfers[t].from == 0 && chunk.to_u64() * CHUNK >= size { 0 } else { chunk }',
       'chunk')
mutant('Z39', 'engine', 'check every head that a controller sends',
       '    if !spend(mut n.networks[k].proofs, HEAD_COST, HEAD_BURST, now.mono) { n.networks[k].settled = false; return }\n',
       '')
mutant('Z40', 'engine', 'trust the size in a chunk that does not fit',
       '    if bytes.len != want { return }\n    if known == 0',
       '    if bytes.len > want { return }\n    if known == 0')
mutant('Z41', 'engine', 'go on for ever with a fetch that a wrong chunk has spoilt',
       '            if n.networks[k].fetch[0].moved + FETCH_SILENCE > now.mono {',
       '            if true {')
mutant('Z42', 'netconf', 'judge the values of a charter that needs a newer Vein',
       '    if needs_newer(b, fields) { return .Some(false) }\n    let has_mtu = false\n    for f in fields {',
       '    let has_mtu = needs_newer(b, fields)\n    for f in fields {')
