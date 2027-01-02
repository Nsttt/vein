"""The mutants `mutate.py` tries. `old` must occur exactly once in the file.

Each breaks something that docs/THREATS.md promises. docs/MUTATIONS.md says what belongs in here, and what does not.
"""

from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
# Where each file is. In `core/` and in `node/` no two have the same name, so a mutant names its file without the folder in between.
PLACES = {f"{top}/{p.name}": str(p.relative_to(ROOT)) for top in ("core", "node") for p in (ROOT / top).rglob("*.blood")}
MUTANTS = []


def read(id, file, what, old, new):
    """A mutant as `mutate.py` uses it. It has no file when that is gone."""
    return {"id": id, "file": PLACES.get(f"{file}.blood" if "/" in file else f"core/{file}.blood"), "what": what, "old": old, "new": new}


def mutant(*args):
    m = read(*args)
    if not m["file"]:
        raise SystemExit(f"{m['id']}: there is no file {args[1]}")
    MUTANTS.append(m)


mutant('DN03', 'names', 'follow a label past its longest',
       'if size > MAX_LABEL || at + 1 + size >= message.len', 'if at + 1 + size >= message.len')
mutant('DN04', 'names', 'answer an answer',
       ' || query[2] & 0x80 != 0 { return false }', ' { return false }')
mutant('DN06', 'l2', 'send a question about names to the bridges',
       '    if is_for_server(s, frame) { return if answer_name(s, c, me, frame, mut reply) { .Answer } else { .Drop(.NoRoute) } }\n',
       '    if is_for_server(s, frame) && answer_name(s, c, me, frame, mut reply) { return .Answer }\n')
mutant('DN07', 'l2', 'let members answer for the name server',
       ' || speaks_for_server(s, frame) { return', ' { return')
mutant('DN09', 'controller', 'let in a second member with the same name',
       '    if !h.applicants[i].authorized && name_taken(h, who, h.applicants[i].name) { fail .NameTaken }\n', '')
mutant('DN10', 'controller', 'give a member the name of another one',
       '    if h.applicants[i].authorized && name != h.applicants[i].name && name_taken(h, who, name) { fail .NameTaken }\n', '')
mutant('DN11', 'controller', 'expect somebody with the name of a member',
       '    if renamed && name_taken(h, e.addr, e.name) { fail .NameTaken }\n', '')

mutant('C01', 'controller', 'admit everyone to a closed network',
       '    if !h.open || h.is_holding() { return .Pending }\n',
       '    if h.is_holding() { return .Pending }\n')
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
mutant('C10', 'controller', 'let newcomers push out one that is denied',
       ' && !a.denied && a.description',
       ' && a.description')

mutant('E01', 'engine', 'accept frames from non-members',
       'w.tag == tag && w.seats.contains(i) && !w.config.is_empty() && !is_stale(w) }) else { return .None }\n    let .Some(m) = n.networks[k].seats.get_cloned(i) else { return .None }\n',
       'w.tag == tag && !w.config.is_empty() }) else { return .None }\n    let m = n.networks[k].seats.get_cloned(i) ?? (n.networks[k].me ^ 1)\n')
mutant('E02', 'engine', 'keep the seats of removed members',
       '        let old_seats = std.mem.take(mut n.networks[k].seats)\n        n.networks[k].peers.clear()\n        n.networks[k].seats.clear()\n',
       '        let old_seats = n.networks[k].seats.clone()\n        n.networks[k].peers.clear()\n')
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
mutant('E10', 'engine', 'let any peer send NET_HEAD',
       '    let .Some(k) = network_at(n, net) else { return }\n    if n.peers[i.to_u64()].addr != .Some(n.networks[k].controller) { return }\n    if n.networks[k].refused',
       '    let .Some(k) = network_at(n, net) else { return }\n    if n.networks[k].refused')
mutant('E11', 'netconf', 'skip the hash of the certificates',
       '|| list_hash(pieces, p) != head.list || p.proof.to',
       '|| p.proof.to')
mutant('E12', 'engine', 'give the member list to anyone who asks',
       '    if !n.hosted[h].is_member(who) {\n        // It was one',
       '    if false && !n.hosted[h].is_member(who) {\n        // It was one')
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
mutant('E34', 'engine', 'keep sessions with peers of a network we left',
       'n.networks.truncate(n.networks.len() - 1) }\n    settle_peers(mut n)\n',
       'n.networks.truncate(n.networks.len() - 1) }\n')
mutant('E35', 'engine', 'evict members when the peer table is full',
       'p.live && !is_needed(p) && !p.net.member }', 'p.live && !p.net.member }')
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
       'if n.peers[i.to_u64()].addr != .Some(seed) || !r.vessel.hearts.any({ w => w.key.x == x && w.key.addr() == seed }) { return }',
       'if !r.vessel.hearts.any({ w => w.key.x == x }) { return }')
mutant('E43', 'engine', 'take the first copy of an artery from anyone, if the seed is in it',
       'if n.peers[i.to_u64()].addr != .Some(seed) || !r.vessel.hearts.any({ w => w.key.x == x && w.key.addr() == seed }) { return }',
       'if !r.vessel.hearts.any({ w => w.key.addr() == seed }) { return }')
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
mutant('E57', 'engine', 'look for a heart inside our own network',
       'if step == count || !(is_overlay(n, e) || is_shut(n, e.lane)) {',
       'if step > 0 {')
mutant('E60', 'engine', 'take whoever has the X25519 key of a listed heart for that heart',
       '                if n.peers[i.to_u64()].vouched && n.peers[i.to_u64()].public != .Some(key) { continue }\n                n.peers[i.to_u64()].post.set_heart(true)\n', '                n.peers[i.to_u64()].post.set_heart(true)\n')
mutant('E63', 'engine', 'let another aorta replace the one we have',
       '        if !replaces(n.grafts[k].vessel[0], signed) { return false }\n',
       '        if w.kind is .Artery && !replaces(n.grafts[k].vessel[0], signed) { return false }\n')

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
mutant('P08', 'vessel', 'accept hearts at multicast addresses',
       '            if !may_be_heart(r.endpoints[a]) { fail .Value }\n',
       '')
mutant('P09', 'vessel', 'accept bytes after the last heart',
       '    if r.remaining() != 0 { return .None }\n    let vessel',
       '    let vessel')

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
mutant('L90', 'l2', "let a member speak for another member's address",
       'if (!bridge && speaks_for_other(s, from, frame)) || speaks_for_server(s, frame) {',
       'if speaks_for_server(s, frame) {')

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

mutant('S01', 'session', 'mark a replay counter before the tag is checked',
       '|| !s.window.fresh(counter) {',
       '|| !s.window.accept(counter) {')
mutant('S02', 'session', 'accept replays',
       '|| !s.window.fresh(counter) {',
       '{')
mutant('S03', 'session', 'never expire a session by age',
       's.sent >= COUNTER_LIMIT || age(s, now) >= REJECT_AFTER',
       's.sent >= COUNTER_LIMIT || now == std.u64.MAX')
mutant('S05', 'session', 'a window one counter too wide',
       'if last - counter > reach {',
       'if last - counter > reach + 1 {')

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

mutant('K07', 'engine', 'let a datagram claim to come from a connection',
       '    if from.is_stream() || n.is_ignored(from) { return }\n',
       '    if n.is_ignored(from) { return }\n')
mutant('K08', 'engine', 'probe a made-up endpoint a peer names',
       'if e.port == 0 || e.is_stream() { return false }',
       'if e.port == 0 { return false }')
mutant('K09', 'engine', 'count all connections as one address',
       'if route is .Direct(e) && !e.is_v4() && !e.is_stream() {',
       'if route is .Direct(e) && !e.is_v4() {')

mutant('D05', 'path', 'take the second path without having asked it',
       'p.spare.at is .Some(_) && p.spare.ack >= p.doubt }', 'p.spare.at is .Some(_) }')
mutant('D11', 'engine', 'keep a second path that leads into a network of ours',
       '        if n.peers[i].path.spare.at is .Some(e) && is_overlay(n, e) { n.peers[i].path.drop_spare() }\n', '')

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
mutant('A30', 'node/text', 'take a name that nobody can see',
       '    for c in name.chars() { if !is_blank(c) { return } }\n',
       '    if !name.is_empty() { return }\n')
mutant('A31', 'node/text', 'take characters without width in a name',
       ' || (c >= 0x200b && c <= 0x200f)',
       '')

mutant('U01', 'node/api', 'let a user change the networks this node controls',
       'first == "status" || first == "watch" || first == "network" || first == "artery" || first == "newer" || first == "machine" || first == "wake" }',
       'first == "status" || first == "watch" || first == "network" || first == "artery" || first == "newer" || first == "machine" || first == "wake" || first == "controller" }')
mutant('U02', 'node/api', 'let a user take away the artery of an administrator',
       'if access is .User && !get { user_graft(id, post, d, n)? }',
       'if access is .User && !get { let _ = try user_graft(id, post, d, n) }')
mutant('U03', 'node/http', 'take the token of users from other machines',
       'access_of(h, Tokens { user: "", full',
       'access_of(h, Tokens { user: tokens.user.clone(), full')
mutant('U04', 'node/app_users', 'keep the token when a user is forbidden',
       '    remove_file(std.path.join(dir, USER_TOKEN))?\n    let token',
       '    let token')
mutant('U05', 'node/app_users', 'leave the token open to everybody',
       'std.os.fchmod(raw, 0o400)?',
       'std.os.fchmod(raw, 0o444)?')
mutant('U07', 'node/app_users', 'stop at what one user wrote into their file',
       'let done = try { if ticket_owner(path)',
       'let done = try { let _ = read_ticket(path)?; if ticket_owner(path)')
mutant('U08', 'node/places', 'take a user for the owner of the machine',
       '!(s.access is .Full)',
       's.access is .Controller')
mutant('U10', 'node/app_users', 'read the copy of another user',
       'if std.os.current_euid() is .Some(me) { [ticket_path(app, "$me")] } else {',
       'if false { [] } else {')
mutant('U11', 'node/app_users', 'work in a directory that somebody else made',
       '(try guarded_path(app, false)).is_ok()',
       'true')
mutant('U12', 'node/app_users', 'keep the mode of a copy that its user opened to others',
       '    // A file that is there would pass on its mode, and its user may have opened it to others.\n    drop_ticket(path)?\n',
       '')

mutant('V04', 'wire', 'take fields twice and in any order',
       'if kind <= last || len',
       'if len')
mutant('V05', 'wire', 'take a card of any length',
       '[(FIELD_CARD, CARD_LEN), (FIELD_BOOT, 8)',
       '[(FIELD_BOOT, 8u64)')
mutant('V08', 'engine', 'have the network saved because a machine says something else about itself',
       'if n.hosted[h].note_claim(who, fields) { n.hosted[h].touch(now.wall) }',
       'if n.hosted[h].note_claim(who, fields) { note_change(mut n, h, now, mut out) }')
mutant('V09', 'wire', 'keep a claim of any length',
       'if v.len() > most { "" } else',
       'if false { "" } else')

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

mutant('J01', 'joins', 'sign a revision for each stranger',
       'n.hosted[h].turned + JOIN_EVERY > now.mono',
       'n.hosted[h].turned > now.mono')
mutant('J02', 'joins', 'let one address take every place',
       '    wide >= wide_share(',
       '    wide >= 9 * wide_share(')
mutant('J03', 'joins', 'do not count IPv6 by /64',
       ' || (from.near != from.wide && near >= share_of(h, PART_NEAR))',
       '')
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
mutant('J15', 'engine', 'tell everybody where a client is',
       'n.peers[j.to_u64()].dues.spoke_to is .Some(a) && n.peers[at].addr == .Some(a)', 'n.peers[at].addr is .Some(_)')

mutant('Y02', 'reports', 'keep what a member says about a route that leads through nobody',
       '        if !h.routes.any({ r => r.via == .Some(via) }) { continue }\n',
       '')
mutant('Y03', 'reports', 'hear one that is not a member',
       '    if !h.is_member(who) { return }\n',
       '')
mutant('Y07', 'reports', 'keep one more answer with each report',
       '        h.heard.retain({ a => a.via != via })\n',
       '')
mutant('Y09', 'node/conf', 'report though vein.conf has a mistake',
       '{ c.reports && c.problem.is_empty() }',
       '{ c.reports }')
mutant('Y10', 'node/forwarding', 'report though the owner does not want it',
       '        if may { for p in list',
       '        if true { for p in list')

mutant('LR01', 'links', 'report although the network does not ask',
       ' && n.networks[k].config[0].ask_links }',
       ' }')
mutant('LR02', 'links', 'report although the owner refuses',
       '{ n.tells_links && !n.networks[k]',
       '{ !n.networks[k]')
mutant('LR03', 'links', 'name those we talked to long ago',
       ' || talked + BUSY_FOR <= now.mono { continue }',
       ' { continue }')
mutant('LR06', 'links', 'hear one that is not a member, or a network that does not ask',
       '    if !h.ask_links || !h.is_member(who) { return }\n',
       '')
mutant('LR07', 'links', 'take a report as often as one comes',
       '    if had is .Some(t) && h.told[t].at + LINKS_REST > now { return }\n',
       '')
mutant('LR09', 'links', 'keep what is said about somebody who is no member',
       'if h.find(l.peer) is .Some(p) && h.applicants[p].authorized { good.push(l) }',
       'good.push(l)')
mutant('LR14', 'links', 'read more links than one report may have',
       ' || v.len() > 2 + MAX_LINKS * LINK_LEN',
       '')
mutant('LR20', 'node/conf', 'tell whom we talk to though nothing may be reported',
       '{ c.report_links && may_report(c) }',
       '{ c.report_links && c.problem.is_empty() }')
mutant('LR23', 'engine', 'name whoever we talk to on another network',
       'n.networks[k].ears[member.to_u64()].talked = now.mono\n    send_plain(',
       'for w in 0..n.networks.len() { if n.networks[w].seats.get_cloned(i) is .Some(m) { n.networks[w].ears[m.to_u64()].talked = now.mono } }\n    send_plain(')
mutant('J18', 'dealings', 'remember any number of networks for a peer that was turned away',
       ' || d.turned_away.len() >= MOST_TURNED { return false }', ' { return false }')
mutant('J20', 'joins', 'count each /64 of a /56 that is full',
       'full += if end - i >= wide_share(h, from[i]) { 1 } else { nears }',
       'full += nears + if end - i >= wide_share(h, from[i]) { 1 } else { 0 }')
mutant('J22', 'joins', 'let in a stranger under the MAC of someone who is expected',
       ' || h.expected.any({ e => id.mac(e.addr) == mac })', '')

mutant('OF02', 'controller', 'let newcomers in while the network holds',
       '    if !h.open || h.is_holding() { return .Pending }\n',
       '    if !h.open { return .Pending }\n')
mutant('OF03', 'joins', 'let those on the list in while the network holds',
       '    if !h.open || h.is_holding() { return false }\n',
       '    if !h.open { return false }\n')
mutant('OF09', 'controller', 'end a rush when somebody says once more that the network is open',
       '    if open != h.open { forget_rush(mut h) }\n',
       '    forget_rush(mut h)\n')
mutant('OF11', 'engine', 'write to the disk for each one that waits in a rush',
       '&& holds && !was_open && state is .Pending {',
       '&& false {')
mutant('OF12', 'node/state', 'let a restart end a rush',
       '        h.held_since = sane(f.held_since)\n',
       '')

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
mutant('WK06', 'wake', 'believe the answer of another member',
       '    if n.peers[i.to_u64()].addr != .Some(n.asks[a].who) { return }\n',
       '')
mutant('WK08', 'wake', 'remember any number of requests',
       '    let .Some(old) = n.asks.find_index({ a => a.state != .Asking }) else { return false }\n',
       '    let .Some(old) = n.asks.find_index({ a => a.state != .Asking }) else { return true }\n')

mutant('OH07', 'node/vessels', 'load the aorta all the same',
       'if !own_only && read_bytes_if_there(path)? is .Some(signed) {', 'if read_bytes_if_there(path)? is .Some(signed) {')
mutant('OH08', 'node/conf', 'use the aorta when the file has a mistake',
       'Conf { own_hearts_only: own, problem', 'Conf { own_hearts_only: false, problem')

mutant('HM02', 'engine', 'push out whoever is quiet, however many come from one address',
       'if a.0 != b.0 { b.0.cmp(a.0) } else if a.1 != b.1', 'if a.1 != b.1')
mutant('HM05', 'engine', 'take packets from a blocked address',
       '    if n.turns_away(from) { n.blocked_packets += 1; return }\n', '')
mutant('HM06', 'blocked', 'pass on to a client that is blocked now',
       'if may_evict(n.peers[i]) { drop_peer(mut n, i.to_u32()); continue }', 'if may_evict(n.peers[i]) { continue }')
mutant('HM07', 'blocked', 'forget a range that begins in another one',
       '            if std.bytes.cmp(s.last, n.blocked[k - 1].last) is .Greater { n.blocked[k - 1].last = s.last }\n', '            let _ = k\n')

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

mutant('AL06', 'alone', 'hand over arteries to members as well',
       '{ o.kind is .Aorta && n.peers[i.to_u64()].net.shared }', '{ n.peers[i.to_u64()].net.shared }')
mutant('AL08', 'node/remembered', 'keep whoever is revoked until the next time the file is written',
       'let gone = d.remembered.any({ r => !n.knows(r.who) })', 'let gone = false')

mutant('B01', 'parts', 'keep the pieces of any number of peers',
       'priv const MAX_SHELVES: u64 = 256',
       'priv const MAX_SHELVES: u64 = 100_000')
mutant('B02', 'parts', 'let a piece wait for ever',
       'x.session == p.session && x.since + PIECE_TTL > now',
       'x.session == p.session')
mutant('B03', 'parts', 'put pieces of two sessions together',
       'x.taken && x.session == p.session',
       'x.taken')
mutant('B07', 'parts', 'take the place of the peer that sent last',
       's.list[i].used < s.list[at].used',
       's.list[i].used > s.list[at].used')
mutant('B08', 'engine', 'keep pieces from who is not a member',
       '    if seat_by_tag(n, i, p.tag) is .None { return }\n',
       '')
mutant('B10', 'engine', 'send waiting pieces to a member that was revoked',
       '|| !is_frame(plain[0]) { return true }',
       '|| plain[0] != FRAME { return true }')
mutant('B11', 'wire', 'take a piece of any length',
       ' || r.remaining() != piece_len(size.to_u64(), piece == 1)',
       '')

mutant('GR11', 'engine', 'mix up what members said when the list changes',
       'if kept is .Some(e) { std.mem.take(mut old_ears[e.to_u64()]) } else { Ear {} }',
       'if kept is .Some(e) && old_ears.len() > 9 { std.mem.take(mut old_ears[e.to_u64()]) } else { Ear {} }')
mutant('GR13', 'l2', 'let copies pass without a limit',
       'spend(mut s.copies, count * COPY_COST, COPY_BURST, now)',
       'spend(mut s.copies, 0, COPY_BURST, now)')
mutant('GR14', 'wire', 'take addresses of machines for groups',
       'if mac <= last || raw[6 * i] & 1 == 0 { return .None }',
       'if mac <= last { return .None }')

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
mutant('CV16', 'ledger', 'keep every transfer',
       '    if g.transfers.len() >= g.room {',
       '    if g.transfers.len() >= 10_000 {')
mutant('CV19', 'engine', 'take another config under the revision in force',
       '        if h.revision == head.revision && !h.agrees(head) { report_torn(mut n, k, mut out); return }\n        if head.revision < h.revision',
       '        if head.revision < h.revision')
mutant('CV20', 'engine', 'take another config under the revision we are fetching',
       '            if !quiet { return }\n',
       '')
mutant('CV24', 'engine', 'stay on a network whose settings we do not understand',
       '    n.networks[k].config.clear()\n    out.events.push(Event.NetworkDown(n.networks[k].id))\n    settle_peers(mut n)\n}\n\n/// The controller says that we are not',
       '    out.events.push(Event.NetworkDown(n.networks[k].id))\n    settle_peers(mut n)\n}\n\n/// The controller says that we are not')
mutant('CV26', 'engine', 'go on when our own certificate says more than we know',
       '    if c.barred.any({ b => b.addr == a }) {',
       '    if false && c.barred.any({ b => b.addr == a }) {')
mutant('CV28', 'engine', 'let any peer send NET_PART',
       '    if (if giver == NONE { n.peers[i.to_u64()].addr != .Some(n.networks[k].controller) } else { giver != i }) { return }\n', '')
mutant('CV29', 'l2', 'send frames to a member that we cannot read',
       'return if member == me || member == BARRED { .Drop(.NoRoute) }',
       'return if member == me { .Drop(.NoRoute) }')
mutant('CV31', 'l2', 'let others use the IPv4 address of a member that we cannot read',
       '        if b.v4 != 0 { s.v4s.push(Row { hi: 0, lo: b.v4.to_u64(), member: BARRED }) }\n',
       '')
mutant('CV34', 'ledger', 'let a member push out what others are halfway through',
       'let rank = (t.asked + TRANSFER_IDLE <= now, count, t.to == revision)',
       'let rank = (t.asked + TRANSFER_IDLE <= now, count - count, t.to == revision)')
mutant('CV39', 'engine', 'check every head that a controller sends',
       '    if !spend(mut n.networks[k].proofs, HEAD_COST, HEAD_BURST, now.mono) { n.networks[k].settled = false; return }\n',
       '')
mutant('CV40', 'engine', 'trust the size in a chunk that does not fit',
       '    if bytes.len != want { return false }\n    if f.size == 0',
       '    if bytes.len > want { return false }\n    if f.size == 0')

mutant('KN02', 'known', 'keep all that somebody says',
       'if i < MAX_KNOWN { out.push_u16_be(kind) }', 'out.push_u16_be(kind)')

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

mutant('GN01', 'rules', 'let anybody pass for the group of a rule',
       'if r.from_group is .Some(g) && (ends.from.to_u64() >= members.len() || !members[ends.from.to_u64()].is_in(g)) { return false }', '')
mutant('GN04', 'engine', 'send what goes to several to those who may not have it',
       'if !(plan is .Unicast(_)) && !n.targets.is_empty() {', 'if false {')
mutant('GN05', 'answers', 'leave the later pieces out of what is looked at for each',
       'return is_finding(p) || (p.offset != 0 && is_later(s.ours[i], t, p, now))', 'return is_finding(p) || p.offset != 0')
mutant('GN06', 'member_groups', 'let a group go that a rule names',
       '{ fail .GroupInUse }', '{}')
mutant('GN07', 'member_groups', 'put the members of a group that is gone into the next one',
       'for i in 0..h.applicants.len() { h.applicants[i].groups.retain({ g => kept.contains(g) }) }', '')
mutant('GN13', 'rules', 'name the wrong rule after one for another protocol',
       '{ i += 1; continue }', '{ continue }')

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
mutant('ED11', 'node/console_desk', 'show the whole status to a network admin',
       '    if errand is .Part { how, networks } && a.0 == 200 {',
       '    if errand is .Part { how, networks } && how is .Own && a.0 == 200 {')
mutant('ED12', 'node/console_desk', 'let a session go on after the expiry date',
       'f.users[k].password.hash != s.stamp || f.users[k].is_over(f.wall)',
       'f.users[k].password.hash != s.stamp')
mutant('ED13', 'node/console_desk', 'let somebody in after the expiry date',
       '    if f.users[i].is_over(f.wall) { f.note(',
       '    if false { f.note(')
mutant('ED14', 'node/console_desk', 'let users choose their own networks and expiry date',
       '    if set.is_about_rights() && !admin { fail only_admin() }\n',
       '    if set.role is .Some(_) && !admin { fail only_admin() }\n')
mutant('ED16', 'node/console_users', 'give the networks back with the role',
       '    if !(u.role is .Networks) { u.networks = [] }\n',
       '')

mutant('HO44', 'versions', 'believe what a file says of older versions',
       'if vessel_signer(o) is .Some(_) { all.push(o.clone()) }', 'all.push(o.clone())')

mutant('RL08', 'node/newer', 'let a user turn it on',
       'if access is .User { fail Refusal { status: 403, message: "an administrator', 'if false { fail Refusal { status: 403, message: "an administrator')
mutant('RL09', 'node/newer', 'ask without being told to',
       'v.on && (now >=', '(now >=')
mutant('RL11', 'node/newer', 'let a list through that is written another way',
       'lines[0] != "vein-release 2"', 'false')
mutant('RL20', 'node/newer', 'show people whatever a saved file says',
       'if version_numbers(n.file.version) is .None || !is_day(n.file.released) {', 'if false {')
mutant('RL15', 'node/behind', 'let one member make all others look old',
       '    second\n}', '    first\n}')
mutant('RL16', 'node/behind', 'let strangers say what is new',
       '!a.authorized || a.stranger || ', '!a.authorized || ')
mutant('RL18', 'node/behind', 'count who is not in the network',
       'a.authorized && is_behind(', 'is_behind(')

mutant('HO31', 'twice', 'believe a HELLO that was held back',
       ' || newest.first + START_MARGIN > born { return }', ' { return }')
mutant('HO32', 'twice', 'take each restart for a second machine',
       '        s.list.push(Start { boot, first: now, last: now, at, relayed: at is .None })\n        return\n',
       '        s.list.push(Start { boot, first: now, last: now, at, relayed: at is .None })\n        if s.list.len() > 1 { s.twice = now }\n        return\n')
mutant('HO34', 'twice', 'have a heart keep the starts of strangers',
       'if !n.peers[at].vouched || !n.knows(who) {', 'if !n.peers[at].vouched {')

mutant('HO21', 'replace', 'let the old key back into an open network',
       '        h.applicants[i].denied = true\n', '')
mutant('HO23', 'replace', 'leave rules for the old IPv6 address',
       '        if h.rules[i].to == .Some(old) { h.rules[i].to = .Some(new) }\n', '')
mutant('HO24', 'replace', 'take the place of a member for another one',
       '        if h.applicants[i].authorized && !h.applicants[i].stranger { fail .IsMember }\n', '')
mutant('HO26', 'replace', 'tell nobody that the old key is out while the new one is still to come',
       '    h.publish(by, wall)?\n', '')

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
mutant('HO17', 'handover', 'believe a handover about the keys of a peer',
       '            name_peer(mut n, i, c, false)', '            name_peer(mut n, i, c, true)')
mutant('ED18', 'tickets', 'let a ticket for one machine work twice',
       '    if h.tickets[t].once { let _ = h.tickets.try_remove(t) } else { h.tickets[t].used += 1 }',
       '    h.tickets[t].used += 1')
mutant('ED19', 'tickets', 'let a ticket undo that the operator revoked a machine',
       '        if a.denied || was_revoked(a) { return .NotYou }',
       '        if a.denied { return .NotYou }')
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
mutant('ED26', 'node/invite', 'write the secret of a used invite down',
       '    if i.ticket.is_empty() { return i.text() }\n    let secret',
       '    if true { return i.text() }\n    let secret')
mutant('ED28', 'tickets', 'believe anybody who says that the ticket is gone',
       '    if n.peers[i.to_u64()].addr != .Some(n.networks[k].controller) { return }\n', '')

mutant('ED31', 'ends', 'revoke a member a second after its end',
       'until != 0 && until <= wall / SECOND', 'until != 0 && until < wall / SECOND')
mutant('ED35', 'controller', 'let somebody in again whose end has come',
       '    if has_ended(h.applicants[i].until, wall) { fail .Over }\n', '')
mutant('ED36', 'controller', 'let in one that is expected after its end',
       '    if has_ended(h.expected[e].until, wall) { return .Pending }\n', '')
mutant('ED37', 'controller', 'forget the end of a machine that was let in ahead',
       'owner: x.owner.clone(), until: x.until, whole: x.whole,',
       'owner: x.owner.clone(), whole: x.whole,')
mutant('ED38', 'controller', 'let an open network take in one that waited with an end',
       ' && a.owner.is_empty() && a.until == 0', ' && a.owner.is_empty()')
mutant('ED42', 'node/state', 'forget expiry dates over a restart',
       '        until: a.until, stranger: a.stranger, heard: a.heard, origin: if', '        until: 0, stranger: a.stranger, heard: a.heard, origin: if')
mutant('ED44', 'spare', 'lose the expiry dates with a handover',
       'groups: m.groups.clone(), until: kept_end(m.until),', 'groups: m.groups.clone(),')
mutant('ED45', 'spare', 'let in again whose time is over with a handover',
       'authorized: !has_ended(m.until, wall)', 'authorized: true')
mutant('ED47', 'news', 'take what the old controller signed for a config of the new one',
       'if w.part.is_empty() { try open_config_of(w.signed, .Some(w.id), w.signer?) }', 'if w.part.is_empty() { try open_config_of(w.signed, .Some(w.id), n.controller_key(w.id)?) }')
mutant('ED48', 'replace', 'give a new key more time than the old one had',
       '    if has_ended(place.until, wall) { fail .Over }\n', '')
mutant('ED49', 'replace', 'forget the expiry date with a new key',
       '        h.applicants[i].until = place.until\n', '')
mutant('ED50', 'replace', 'forget the expiry date of the old key',
       'groups: a.groups, until: a.until, whole',
       'groups: a.groups, whole')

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
mutant('PQ53', 'long', 'keep any number of messages in pieces for one peer',
       '            if own >= LONGS_EACH {', '            if own >= LONGS_ALL {')
mutant('PQ54', 'long', 'put any kind of message together from pieces',
       '    if may_cut(done[0]) { .Some(done) } else { .None }', '    .Some(done)')
mutant('PQ55', 'slhdsa', 'do not look at the root of the key',
       '    std.bytes.eq(node, public[16..32])\n', '    true\n')
mutant('PQ11', 'seal_keys', 'answer the same offer in another way each time',
       'if !again || round > 0 { drbg', 'if true { drbg')
mutant('PQ12', 'seal_keys', 'use a key that frames went under for an hour',
       'k.born + (if k.framed { FRAMED_LIFE } else { QUIET_LIFE })', 'k.born + QUIET_LIFE')
mutant('PQ15', 'seal_keys', 'answer any number of offers',
       '    vein.spend(mut x.credit, OFFER_COST, OFFER_BURST, now)\n', '    true\n')
mutant('PQ16', 'seal_keys', 'draw keys without end for a peer that answers falsely',
       '        if !vein.spend(mut x.pairs, OFFER_COST, OFFER_BURST, now) { return false }\n', '')
mutant('PQ18', 'exchange', 'renew a session with the key it had',
       '        if n.peers[at].exchange.began + RENEW_PATIENCE > now.mono { return }\n', '')
mutant('PQ26', 'seal_keys', 'let any number of handshakes follow closely that name a new key',
       'x.fresh.id == id && !x.hurried }', 'x.fresh.id == id }')
mutant('PQ32', 'line', 'answer the first handshake of a start again when it is played back',
       'tai == l.last_tai || tai == l.prior_tai || in_the_way', 'tai == l.last_tai || in_the_way')
mutant('PQ21', 'seal_keys', 'answer a late offer whose key is proven',
       '    if x.answered == number && !x.again { return false }\n', '')
mutant('PQ56', 'seal_keys', 'keep the secrets of an answer when a peer goes',
       '    x.drop_offer()\n    x.forget_answer()\n}', '    x.drop_offer()\n}')
mutant('PQ34', 'tolls', 'drop key exchanges like everything long when others have filled the heart',
       '\n        || owed <= now + TOLL_BURST && is_exchange(bytes) && n.peers[at].dues.may_exchange(now)', '')
mutant('PQ35', 'tolls', 'keep room for any number of packets as long as a key exchange',
       ' && n.peers[at].dues.may_exchange(now)', '')
mutant('DU54', 'due', 'forget to wipe a key whose time is up',
       'std.num.min(p.exchange.proven.ends(), p.exchange.fresh.ends())', 'std.u64.MAX')
# ---- random input: checks without which bytes from others stop the program ----

mutant('FZ01', 'node/http', 'read past a request line that ends too early',
       "if b == a + 1 || b == line.len() || line[b] != ' '", "if b == a + 1 || line[b] != ' '")
mutant('FZ02', 'node/upnp', 'believe that a port of a router fits a port',
       'port: if port > 65535 { 0 } else { port.to_u16() }', 'port: port.to_u16()')
mutant('FZ03', 'node/api', 'let strangers stay for any number of hours',
       'if hours > vein.MAX_STRANGER_HOURS {', 'if false {')
mutant('FZ04', 'node/console_users', 'take any number for an expiry date',
       'if t > MAX_UNTIL {', 'if false {')
mutant('FZ05', 'node/text', 'take any prefix of a range',
       'if prefix > 128 - base { fail', 'if false { fail')
mutant('FZ06', 'node/exits', 'read past the end of an answer of the kernel',
       'if size < 4 || at + size > len { break }', 'if size < 4 { break }')
mutant('FZ07', 'node/console_rights', 'show somebody with one network the others too',
       'id.as_str() is .Some(text) && networks.contains(text)', 'id.as_str() is .Some(text)')
mutant('FZ08', 'ends', 'keep any expiry date that a config says',
       '{ std.num.min(until, END_LATEST) }', '{ until }')
mutant('FZ09', 'node/state', 'compute with any number of a saved network',
       '{ std.num.min(x, vein.END_LATEST * 1000) }', '{ x }')
mutant('FZ10', 'node/remembered', 'compute with any time of a saved place',
       'reached: vein.kept_end(r.reached) })', 'reached: r.reached })')
mutant('PS01', 'passing', 'take news from anybody',
       'priv fn is_mate(n: Node, k: u64, i: u32) -> bool { n.networks[k].seats.contains(i) && ', 'priv fn is_mate(n: Node, k: u64, i: u32) -> bool { ')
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
mutant('PS12', 'passing', 'give out pieces without a limit',
       ' || !spend(mut n.networks[k].gossip.gifts, GIFT_COST, GIFT_BURST, now.mono) { return true }', ' { return true }')
mutant('PS14', 'engine', 'let any member feed what we fetch from one',
       'else { giver != i }) { return }', 'else { false }) { return }')
mutant('PS15', 'engine', 'let a member say that the pieces are as long as it likes',
       '    if giver != NONE && size > most_pieces(n.networks[k], n.networks[k].fetch[0].head) { return }\n', '')
mutant('PS63', 'spare', 'lose the expiry date of a member that this controller has as well',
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
mutant('PS77', 'node/backups', 'take any date from a backup',
       '    if note.made > vein.END_LATEST * 1000 { fail move bad }\n', '')
mutant('PS78', 'node/backups', 'show any number as the date of the other controller',
       'vein.kept_end(h.rival[0].head.issued_at) * 1000', 'h.rival[0].head.issued_at.saturating_mul(1000)')
mutant('PS65', 'spare', 'go on with a member whose time came while there were two controllers',
       '    for a in mut n.hosted[h].applicants { if has_ended(a.until, now.wall) { a.authorized = false } }\n', '')
mutant('PS26', 'spare', 'ask for proof again and again',
       ' && n.peers[at].net.ask_proof() {', ' {')
mutant('PS29', 'spare', 'keep whom the other controller revoked',
       '        h.applicants[i].authorized = false\n', '')
mutant('PS30', 'spare', 'take the pieces from anybody',
       'n.hosted[h].claims[0].fetch.giver != i || ', '')
mutant('PS33', 'node/backups', 'put any file of an archive on the disk',
       '    if files.any({ f => !is_packed(f.name) }) { fail move bad }\n', '')
mutant('PS34', 'node/backups', 'restore a backup over networks that are there',
       '    if !n.hosted.is_empty() || !n.handed.is_empty() { fail Refusal { status: 409, message: "this node controls', '    if false { fail Refusal { status: 409, message: "this node controls')
mutant('PS36', 'node/backups', 'restore a backup that is not all there',
       '        if !std.sys.Fs.exists(ready)? { return false }\n', '        if !std.sys.Fs.exists(from)? { return false }\n')
mutant('PS38', 'node/backups', 'take the secret key on the controller',
       '    if key.starts_with("AGE-SECRET") || key.starts_with("age-secret") {', '    if false {')
mutant('PS40', 'node/age', 'do not check the header',
       '            if !std.crypto.hmac_sha256_verify(mac_key, file[..at + 3], mac) { fail .Damaged }\n', '            let _ = mac_key\n')
mutant('PS43', 'node/console_desk', 'give a backup of the controller to somebody who may only look',
       'if who.role is .Viewer && (path == "/controller/backup"', 'if false && (path == "/controller/backup"')
mutant('PS54', 'spare', 'keep an invite that the other controller may have used',
       '    n.hosted[h].tickets.clear()\n', '')
mutant('PS55', 'node/backups', 'restore an invite that may have been used since the backup',
       '        h.tickets.clear()\n', '')
mutant('PS57', 'spare', 'keep a group by its number alone',
       'x.number == g.number && x.name == g.name', 'x.number == g.number')
mutant('PS73', 'node/api', 'let the token of the controller name a handover key',
       '        if !is_owner(access, d) { fail', '        if false { fail')
mutant('PS58', 'node/backups', 'let the token of the controller name the key for backups',
       '    if b.key is .Some(_) && !owner { fail', '    if false { fail')
mutant('PS59', 'node/backups', 'let an admin of a console with the full token name the key for backups',
       'access is .Full && !(d.author is .User(_))', 'access is .Full')
mutant('PS60', 'node/backups', 'let the token of the controller replace a machine that is on a network',
       '    if !owner && !n.network_infos().is_empty() { fail', '    if false { fail')
mutant('PS61', 'node/backups', 'join the networks in a backup for whoever has the token of the controller',
       '        if !whole && f.name.starts_with("networks/") {', '        if false {')
mutant('PS62', 'node/backups', 'take what networks may do here from a backup for whoever has the token of the controller',
       ' || (!whole && f.name == "local.json")', '')
mutant('PS44', 'limit', 'never stop, whatever the limit',
       'counts_until(n.networks[k], now.wall) <= now.wall }', 'false }')
mutant('PS45', 'limit', 'take an older date as well',
       'else { date > date_of(w, wall) }', 'else { true }')
mutant('PS50', 'engine', 'take frames for a network that has stopped',
       '!w.config.is_empty() && !is_stale(w) }) else', '!w.config.is_empty() }) else')
mutant('PS52', 'node/state', 'forget the limit over a restart',
       '        h.limit = c.limit\n', '')
mutant('PS53', 'spare', 'lose the limit with a handover',
       '    h.limit = c.limit\n', '')
mutant('PS66', 'limit', 'count a date that is years ahead as it is',
       'if date > wall { std.num.min(w.heard_at, wall) } else { date }', 'date')
mutant('PS70', 'limit', 'begin the time anew with a restart',
       '    n.networks[k].heard_at = heard_at\n', '')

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
mutant('HD20', 'news', 'go on with somebody whose number is an old one',
       'a == me || (counts && !lost.contains(a))', 'a == me || counts')
mutant('HD21', 'news', 'go on with a part from before the oldest that counts',
       'let all = !same || part.revision < news.oldest', 'let all = !same')
mutant('HD22', 'news', 'trust an old part though our own number is an old one',
       'let counts = !lost.contains(me)', 'let counts = true')
mutant('HD23', 'news', 'measure the part of one controller by what another one says',
       'let all = !same || part.revision < news.oldest', 'let all = part.revision < news.oldest')
mutant('HD30', 'passing', 'give another member all that we have',
       'if w.who == who { signed[HEAD_LEN..].to_vec() } else { news_of(signed) ?? [] }', 'signed[HEAD_LEN..].to_vec()')
mutant('HD33', 'passing', 'tell somebody the head who is no member',
       ' || n.hosted[h].has_rival() || !n.hosted[h].is_member(who) { return }', ' || n.hosted[h].has_rival() { return }')
mutant('HD37', 'ends', 'work with somebody on the whole list whom the rules do not let us see',
       '    if c.hides { c.keep_seen(n.addr) }\n', '')
mutant('HD40', 'engine', 'take the part of another member for ours',
       '    if c.part_of is .Some(whose) && whose != a { return false }\n', '')
mutant('HD49', 'spare', 'let parts of another controller with our key count beside ours',
       '        n.hosted[h].oldest = std.u64.MAX\n', '')
mutant('HD50', 'spare', 'take the part of a member for all that another controller has signed',
       'is .Ok(c) && c.part_of is .None {', 'is .Ok(c) {')
mutant('HD53', 'l2', 'let a member use an address that may belong to somebody hidden',
       '    if !s.hides { return false }\n', '    if six || !six { return false }\n')
mutant('HD60', 'node/state', 'forget over a restart whose the old numbers were',
       'void: pack_numbers(h.void),', 'void: [],')
mutant('HD63', 'node/api', 'make a closed network in which all see all',
       'if rest.hides is .None && vein.l2.closes(n.hosted[last].rules) {', 'if false {')
mutant('HD64', 'node/hiding', 'give somebody the whole list where nobody is hidden',
       'priv fn check_hides(h: vein.Hosted) fails { Refusal } { if !h.hides {', 'priv fn check_hides(h: vein.Hosted) fails { Refusal } { if false {')
mutant('HD66', 'hiding', 'forget the number of a machine that the controller was told to forget',
       '            else if seat is .None && v.addr != nobody() { t.gone.push(v) }\n', '')
mutant('HD67', 'hiding', 'let a machine that was forgotten trust its old part when it is in again',
       'if seats.contains(v.addr) { t.void.push(v) } else { t.gone.push(v) }', 't.gone.push(v)')
mutant('HD70', 'handover', 'let in whoever may have been revoked, with a handover',
       '    for a in mut made.applicants { if a.addr != n.addr && lost.contains(a.addr) { a.authorized = false } }\n', '')
mutant('HD76', 'node/state', 'forget over a restart the numbers of machines that were forgotten',
       'gone: pack_numbers(h.gone),', 'gone: [],')
mutant('HD77', 'node/state', 'forget over a restart who has only a part',
       'part_only: a.part_only, part_at: a.part_at,\n', 'part_at: a.part_at,\n')
mutant('HD78', 'hiding', 'forget the machine that was forgotten last when the list of those is full',
       '        t.gone.sort_by { a, b => a.revision.cmp(b.revision) }\n', '')

mutant('LM02', 'hiding', 'refuse to revoke somebody on a network where too many see each other',
       ' && seen > before[0].seen_in_all()', '')
mutant('LM06', 'hidden', 'tell a member that somebody is gone whom it never saw',
       'else if x.was is .Some(k) && s.sieve.sees(mine, k) { push_entry', 'else if x.was is .Some(_) { push_entry')
mutant('LM07', 'hidden', 'keep to ourselves that somebody is gone',
       'else if x.was is .Some(k) && s.sieve.sees(mine, k) { push_entry', 'else if x.was is .Some(k) && s.sieve.sees(mine, k) && at is .Some(_) { push_entry')
mutant('LM11', 'hiding', 'give out who saw whom long after that was so',
       'retain({ e => e.since + EARLIER_FOR > t })', 'retain({ _e => true })')
mutant('LM12', 'engine', 'let strangers take the places of members',
       'std.num.min(n.room + n.kin, (SLOT_MASK.to_u64() + 1) / SLOTS_EACH)', 'n.room')
mutant('LM16', 'controller', 'take somebody else for a member whose place has changed',
       ' && h.applicants[h.seats[from].1].addr == who {', ' {')
mutant('LM21', 'controller', 'let strangers keep the operator from a change',
       'if e != .Crowded { fail e }', 'fail e')
mutant('LM24', 'joins', 'sign a new revision for strangers who cannot get in',
       'if gone.is_empty() { try h.sign_next(by, wall) } else { try h.publish(by, wall) }', 'try h.publish(by, wall)')
mutant('LM27', 'joins', 'sign again and again for a stranger who cannot get in',
       '    if made is .Err(.Crowded) && came == 1 { h.crowded_at = h.revision }\n', '')
mutant('LM42', 'controller', 'forget who is a member when somebody else goes',
       '    for s in mut h.seats { if s.1 > i { s.1 -= 1 } }\n', '')
mutant('LM33', 'ledger', 'let one member push out what others are halfway through',
       '    let own = g.parts.filter({ t => t.owner == w.who }).len()\n', '    let own = 0u64\n')
mutant('LM38', 'engine', 'listen to a stranger as often as it likes',
       '    if !n.hosted[h].is_noted(who) && !n.peers[i.to_u64()].dues.may_knock(now.mono) { return }\n', '')
mutant('LM40', 'controller', 'take one that is out for a member that may ask as often as it likes',
       'h.applicants[i].key == who && h.applicants[i].authorized && !h.applicants[i].unsigned }', 'h.applicants[i].key == who }')
