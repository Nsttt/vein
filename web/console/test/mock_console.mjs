// Plays the console and the node behind it, with made-up data, to work on the page or on a UI of your own:
//   node web/console/test/mock_console.mjs [--port 9898] [--members 1000] [--ui DIR] [--old] [--full]
// Then open what it prints. The users are admin and viewer, and both have the password "open sesame".
// --old plays a node from before the API had descriptions, last seen and the rest. --full gives the console the token
// that may do everything. It takes the same fields as the real one and refuses all others. It is no console: it keeps
// passwords as they are, and forgets everything when it stops.
import { createServer } from "node:http";
import { readFileSync, existsSync, statSync } from "node:fs";
import { basename, join, resolve, extname } from "node:path";
import { randomBytes } from "node:crypto";
import { parseArgs } from "node:util";

/** The page as it is in the program, which tools/page.sh puts there. So this needs no build of its own. */
const PAGE = new Map([...readFileSync(join(import.meta.dirname, "../../../node/console/page_files.blood"), "utf8").matchAll(/^priv const PAGE_(\w+): str = (?:r###"([\s\S]*?)"###|"([^"]*)")$/gm)].map(([, name, text, font]) => [name, text === undefined ? Buffer.from(font, "base64") : text]));
const PAGE_FILES = { "start.js": "START", "page.js": "JS", "page.css": "CSS", "icon.svg": "ICON", "mark.svg": "MARK", "text.woff2": "TEXT", "code.woff2": "CODE" };
/** The addresses of the page, as node/console/page.blood has them. */
const VIEW = /^\/console\/((login|hosted|networks|peers|arteries|machine|users|account)?|hosted\/[0-9a-z]{20}(\/settings)?)$/;
const LETTERS = "0123456789abcdefghjkmnpqrstvwxyz";
const KINDS = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".svg": "image/svg+xml", ".json": "application/json", ".png": "image/png", ".woff2": "font/woff2" };
const CSP = "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
const TRUSTED = "; require-trusted-types-for 'script'; trusted-types 'none'";
const NAMES = ["nas", "laptop of Ada", "print server", "camera hall", "camera yard", "build box", "phone of Grace", "router attic", "<img src=x onerror=alert(1)>", "backup", "desk 4", "музыка", "a rather long name that somebody gave to a small machine"];

const GROUP = /^(?!none$)[a-z0-9][a-z0-9_-]{0,31}$/;

/** What a request that failed says. */
class Refusal extends Error { constructor(status, message, headers = {}) { super(message); this.status = status; this.headers = headers; } }
const refuse = (status, message, headers) => { throw new Refusal(status, message, headers); };
/** The same for a change that some members are too old for. */
const refuseBehind = (message, leftBehind) => { throw Object.assign(new Refusal(409, message), { leftBehind }); };

// ---- Made-up data ----

/** The same numbers in every run. */
function dice(seed) { return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; }; }

export const ipNumber = t => { const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(t); return m && m.slice(1).every(x => x < 256) ? m.slice(1).reduce((n, x) => n * 256 + Number(x), 0) : -1; };
export const ipText = n => [24, 16, 8, 0].map(s => Math.floor(n / 2 ** s) % 256).join(".");
function cidr(text) {
  const [ip, bits, more] = String(text).split("/"), at = ipNumber(ip), n = Number(bits);
  return at < 0 || !/^\d{1,2}$/.test(bits || "") || n > 32 || more !== undefined || at % 2 ** (32 - n) ? null : { at, size: 2 ** (32 - n) };
}

function makeState({ members = 12, access = "controller", old = false } = {}) {
  const roll = dice(7), word = n => Array.from({ length: n }, () => LETTERS[Math.floor(roll() * 32)]).join("");
  const state = {
    old, access, down: false, asked: [], tries: new Map(), sessions: new Map(),
    users: new Map([["admin", { password: "open sesame", role: "admin" }], ["viewer", { password: "open sesame", role: "viewer" }]]),
    changes: [], userChanges: [], address: word(16), key: word(52), arteries: [], aorta: "", networks: [], joined: [], peers: new Map(), word, made: 0,
  };
  state.arteries = [{ id: word(16), seeds: [`${state.key}@192.0.2.10:9797`] }];
  const now = Date.now(), minute = 60000, day = 86400000;
  const office = addNetwork(state, "office", members > 1000 ? "10.77.0.0/16" : "10.77.0.0/22", { description: "Everything in the building. Ask Ada before you change routes.", creationTime: now - 90 * day });
  for (let i = 0; i < members; i++) {
    const m = addMember(state, office, { name: i === 5 ? "" : i < NAMES.length ? NAMES[i] : `machine ${i}`, authorized: true, creationTime: now - Math.floor(roll() * 80 * day) });
    m.ip = office.range.at + 1 + i;
    if (i === 0) m.description = "In the cellar, second shelf";
    if (i === 7) m.activeBridge = true;
    // One that has kept its name, one that nobody has named, one that turns text around, and older ones that say nothing.
    if (i < 6) Object.assign(m, { claimedName: [m.name, "", "ada-old-laptop", "\u202egnp.exe", "", "hall-tablet"][i], claimedSystem: ["Linux", "", "Windows", "macOS", "", "Linux"][i], claimedVersion: i % 4 ? "0.1.0" : "" });
    const how = i < 6 ? ["direct", "relayed", "direct", "online", "off", "direct"][i] : ["direct", "direct", "relayed", "off"][Math.floor(roll() * 4)];
    m.on = how !== "off";
    m.lastSeen = now - Math.floor(roll() * (i % 3 ? 5 * day : 50 * minute)) - 3 * minute;
    m.physicalAddress = how === "direct" || how === "online" ? `198.51.100.${1 + i % 250}:${40000 + i}` : "";
    if (how !== "online") state.peers.set(m.address, { how, latency: how === "off" ? -1 : 3 + roll() * 60 });
  }
  addMember(state, office, { creationTime: now - 4 * minute, on: true, claimedName: "anna-laptop", claimedSystem: "macOS", claimedVersion: "0.1.0" });
  addMember(state, office, { creationTime: now - 8 * minute, on: true, claimedName: `<img src=x onerror=alert(2)>${"x".repeat(35)}`, claimedSystem: "<b>y</b>", claimedVersion: "0.1.0" });
  const away = addMember(state, office, { name: "stolen laptop", creationTime: now - 40 * day, lastSeen: now - 9 * day });
  away.ip = office.range.at + 900;
  if (!old) addMember(state, office, { ignored: true, creationTime: now - 3 * day, lastSeen: now - 2 * day });
  addNetwork(state, "cameras", "10.90.4.0/24", { description: "", private: false, creationTime: now - 20 * day });
  const nas = office.members[0], long = Array.from({ length: 12 }, (_, i) => `drop tcp dport ${2300 + i}`).join("\n");
  for (const [ago, from, by, m, text] of [[30, "user", "admin", null, "Made the network, with the range 10.77.0.0/22"], [29, "user", "admin", nas, `Let ${nas.name} in, as 10.77.0.1`], [9, "command", "", away, "Put stolen laptop out"], [2, "program", "", null, `Rules added:\n${long}\nand 9 more`]])
    state.changes.unshift({ at: now - ago * day, from, by, network: office.id, networkName: office.name, member: m?.address || "", memberName: m?.name || "", user: "", what: "", was: "", now: "", text });
  state.changes.splice(1, 0, { ...state.changes[0], at: now - 5 * day, network: `${state.address}0zzz`, networkName: "<b>gone</b>", from: "user", by: "ada", text: "Deleted the network" });
  state.userChanges.push({ ...state.changes[0], network: "", networkName: "", user: "viewer", from: "command", text: "Added the user viewer, viewer" });
  addMember(state, state.networks.at(-1), { authorized: true, stranger: true, ip: state.networks.at(-1).range.at + 1, creationTime: now - 2 * day, lastSeen: now - day });
  return state;
}

/** Where nodes answer for names themselves, and what a name is there. */
const OWN_DNS = "fd00:7665:696e::53";
/** Each name is worked out once: with ten thousand members they are compared very often. */
const madeLabels = new Map();
function dnsLabel(name) {
  let label = madeLabels.get(name);
  if (label === undefined) madeLabels.set(name, label = name.normalize("NFD").replace(/[\u0300-\u036f'’]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""));
  return label;
}
const sharesName = (n, m, name) => { const label = dnsLabel(name); return label !== "" && n.members.some(x => x !== m && x.authorized && dnsLabel(x.name) === label); };

function addNetwork(state, name, subnet, more = {}) {
  const made = state.made++, id = `${state.address}00${LETTERS[made >> 5]}${LETTERS[made & 31]}`;
  const n = { id, name, description: "", subnet, range: cidr(subnet), private: true, mtu: 1320, enableBroadcast: true, askLinks: false, limitHours: 0, hides: false, strangerHours: 720, routes: [], dns: state.old ? { domain: "", servers: [] } : { domain: `${dnsLabel(name)}.internal`, servers: [OWN_DNS] }, rules: [], creationTime: Date.now(), revision: 1, members: [], putOut: [], ...more };
  state.networks.push(n);
  return n;
}

function addMember(state, n, more = {}) {
  const m = { address: state.word(16), identity: state.word(52), name: "", description: "", authorized: false, ignored: false, stranger: false, expected: false, activeBridge: false, ip: 0, creationTime: Date.now(), lastSeen: 0, on: false, physicalAddress: "", claimedName: "", claimedSystem: "", claimedVersion: "", has: n.revision, ...more };
  n.members.push(m);
  return m;
}

/** The first revision that a member may not know, or 0. One that is there says at once that it knows all, unless a test has it say nothing. */
const mayMiss = (n, m) => !m.authorized || m.expected || (m.on && !m.mute) || m.has >= n.revision ? 0 : m.has + 1;
/** Whoever was on the network until this revision is written down as out. */
const noteOut = (n, m) => n.putOut.push({ address: m.address, name: m.name, revision: n.revision, time: Date.now(), ...n.hides && { knew: seenBy(n, m).map(x => x.address) } });

/** Whom a member sees where members are hidden, and by which rule. It knows groups and no ranges, and any `accept` lets something pass. */
function seenBy(n, m) {
  const inside = (x, g) => g === "none" ? !x.groups?.length : x.groups?.includes(g), lets = r => !r || r.startsWith("accept");
  const first = (a, z) => n.rules.find(r => {
    const w = r.split(" "), after = x => w.includes(x) ? w[w.indexOf(x) + 1] : null;
    return (w[0] === "accept" || w.slice(1).every(x => x === "from" || x === "to" || x[0] === "@")) && [["from", a], ["to", z]].every(([x, o]) => after(x)?.[0] !== "@" || inside(o, after(x).slice(1)));
  });
  return n.members.filter(x => x !== m && x.authorized && !x.expected).flatMap(({ ...x }) => {
    const other = n.members.find(o => o.address === x.address), there = first(m, other), back = first(other, m), v = { address: x.address, name: x.name };
    return lets(there) ? [{ ...v, rule: there || "", sends: true }] : lets(back) ? [{ ...v, rule: back || "", sends: false }] : [];
  });
}

// ---- What the node says ----

/** Each address that routes lead through, and what the member there says. */
const gateways = n => [...new Set(n.routes.map(r => r.via).filter(Boolean))].map(via => ({ via, forwards: n.members.find(m => m.authorized && m.ip && ipText(m.ip) === via)?.forwards ?? null }));

/** What members say of each other. Every fifth pair needs a heart, and some machines say nothing. */
function linksView(n) {
  if (n.links) return n.links;
  const all = n.members.filter(m => m.authorized), on = all.filter(m => m.on), tells = m => all.indexOf(m) % 6 !== 4, pairs = [], name = m => m.name || m.address;
  const say = (path, reason, latency, asked, lost) => ({ path, reason, latency, asked, lost });
  on.forEach((a, i) => on.slice(i + 1, i + 1 + (on.length > 20 ? 4 : on.length)).forEach((b, j) => {
    if (!tells(a) && !tells(b)) return;
    const k = i * 7 + j, far = k % 5 === 1, two = `The routers of ${name(a)} and ${name(b)} both change ports, so neither side knows where to send.`;
    const x = k === 2 ? say("DIRECT", "", 4.2, 31, 0) : far ? say("RELAYED", two, k % 2 ? 48.5 : null, 0, 0) : say("DIRECT", "", 3 + k % 40, 64, k % 9 === 3 ? 6 : 0);
    const y = k === 2 ? say("RELAYED", "Neither router changes ports, but something between the two stops UDP, such as a firewall.", null, 0, 0) : far ? say("RELAYED", two, k % 2 ? null : 51, 0, 0) : say("DIRECT", "", 4 + k % 40, 60, k % 9 === 3 ? 4 : 0);
    pairs.push({ members: [a.address, b.address], names: [name(a), name(b)], path: k === 2 && tells(a) && tells(b) ? "MIXED" : (tells(a) ? x : y).path, says: [tells(a) ? x : null, tells(b) ? y : null] });
  }));
  const rank = ["NONE", "MIXED", "RELAYED", "DIRECT"], count = path => pairs.filter(p => p.path === path).length;
  pairs.sort((p, q) => rank.indexOf(p.path) - rank.indexOf(q.path));
  return { direct: count("DIRECT"), relayed: count("RELAYED"), unconnected: count("NONE"), mixed: count("MIXED"), telling: on.filter(tells).length, silent: on.filter(m => !tells(m)).length, unnamed: 0, pairs: pairs.slice(0, 1000) };
}

function networkView(state, n) {
  const count = f => n.members.filter(f).length;
  const v = {
    id: n.id, nwid: n.id, name: n.name, description: n.description, private: n.private, subnet: n.subnet, mtu: n.mtu, revision: n.revision, rules: n.rules, routes: n.routes, gateways: gateways(n), dns: { ...n.dns, builtIn: n.dns.servers.includes(OWN_DNS) }, enableBroadcast: n.enableBroadcast, askLinks: n.askLinks, ...!state.old && { }, limitHours: n.limitHours, strangerHours: n.strangerHours, tickets: (n.tickets || []).filter(t => t.until > Date.now()), turnedAway: n.turnedAway || 0, lastTurnedAway: n.lastTurnedAway || 0, fullShares: n.private ? 0 : n.fullShares || 0, approvalInRush: n.approvalInRush || false, approvalSince: n.approvalSince || 0, creationTime: n.creationTime,
    authorizedMembers: count(m => m.authorized), waitingMembers: count(m => !m.authorized && !m.ip && !m.ignored), totalMembers: n.members.length, newestVersion: n.newestVersion || "0.1.0", behindMembers: count(m => m.authorized && m.behind),
    handoverKey: n.handoverKey || "", handovers: n.handovers || 0, notFollowed: count(m => m.authorized && m.notFollowed), rival: n.rival || null, copiedAt: n.copiedAt || 0,
    hides: n.hides,
    putOut: n.putOut.map(({ knew, ...o }) => {
      const late = n.members.filter(m => mayMiss(n, m) && mayMiss(n, m) <= o.revision && (!knew || knew.includes(m.address))).map(m => m.address);
      return { ...o, notHeard: late.length, ...knew && { missedBy: late } };
    }).filter(o => o.notHeard && !n.members.some(m => m.authorized && m.address === o.address)),
    invite: state.arteries.length ? `vein1/${n.id}/${state.arteries[0].id}/${state.arteries[0].seeds[0]}/` : state.aorta ? `vein1/${n.id}/aorta/${state.aorta}/` : "",
  };
  // The ID names another controller then, so the invite says which one it is now.
  if (v.handovers && v.invite) v.invite = v.invite.replace(/^vein1/, "vein2") + `${"c".repeat(154)}/`;
  v.groups = (n.groups || []).map(name => ({ name, members: count(m => m.authorized && m.groups?.includes(name)) }));
  v.closed = n.rules.includes("drop");
  if (state.old) { delete v.putOut; delete v.hides; delete v.groups; delete v.closed; delete v.dns.builtIn; delete v.invite; delete v.gateways; delete v.askLinks; delete v.limitHours; delete v.newestVersion; delete v.behindMembers; delete v.turnedAway; delete v.lastTurnedAway; delete v.fullShares; delete v.tickets; delete v.approvalInRush; delete v.approvalSince; delete v.strangerHours; delete v.handoverKey; delete v.handovers; delete v.notFollowed; delete v.rival; delete v.copiedAt; delete v.description; delete v.creationTime; }
  return v;
}

/** How often each name is on the network, for DNS. */
const labelsOf = n => n.members.reduce((all, m) => { const label = m.authorized ? dnsLabel(m.name) : ""; return label ? all.set(label, (all.get(label) || 0) + 1) : all; }, new Map());
function memberView(state, n, m, labels = labelsOf(n)) {
  const v = {
    id: m.address, address: m.address, nwid: n.id, identity: m.identity, name: m.name, description: m.description, authorized: m.authorized, ignored: m.ignored, stranger: m.stranger, expected: m.expected, activeBridge: m.activeBridge,
    ipAssignments: m.ip ? [ipText(m.ip)] : [], ipv6: `fd00:7665:696e::${m.address.slice(0, 4).replace(/[^0-9a-f]/g, "0")}`, creationTime: m.creationTime, lastSeen: m.on ? Date.now() - Date.now() % 60000 : m.lastSeen, online: m.on, physicalAddress: m.on ? m.physicalAddress : "",
    claimedName: m.claimedName, claimedSystem: m.claimedSystem, claimedVersion: m.claimedVersion, behind: !!m.behind, invitedBy: m.invitedBy || "", owner: m.owner || "", until: m.until || 0, dnsName: "", dnsNameShared: false, usedTwice: m.usedTwice || [], notFollowed: Boolean(m.authorized && m.notFollowed), mayMiss: mayMiss(n, m),
    // One with `old` knows no rules.
    groups: m.groups || [], whole: Boolean(n.hides && m.whole), canTakeOver: Boolean(n.hides && m.whole && m.on), sees: n.hides && m.authorized && !m.expected ? seenBy(n, m).length : undefined,
    tooOldFor: m.old && n.rules.length ? ["rules"] : [], cutOff: Boolean(m.old && n.rules.length),
  };
  if (n.dns.servers.includes(OWN_DNS) && m.authorized && dnsLabel(m.name)) {
    v.dnsNameShared = labels.get(dnsLabel(m.name)) > 1;
    if (!v.dnsNameShared) v.dnsName = `${dnsLabel(m.name)}.${n.dns.domain}`;
  }
  if (state.old) for (const f of ["description", "ignored", "stranger", "expected", "ipv6", "lastSeen", "online", "physicalAddress", "claimedName", "claimedSystem", "claimedVersion", "behind", "invitedBy", "owner", "until", "dnsName", "dnsNameShared", "usedTwice", "notFollowed", "mayMiss", "tooOldFor", "cutOff", "groups", "whole", "sees"]) delete v[f];
  return v;
}

function statusView(state) {
  const v = {
    address: state.address, publicIdentity: state.key, version: "0.1.0", apiVersion: 1, access: state.access, online: true, isHeart: false, hearts: 1, heartsOnline: 1, direct: 7, relayed: 2, networks: state.joined.length, refused: 0, port: 9797, clock: Date.now(),
    tcpFallbackActive: false, portMapping: "off", mappedEndpoint: "", problems: state.problems || [], newer: state.newer || { on: false, state: "unknown", line: "Nobody has asked yet whether there is a newer Vein", newest: "", released: "", signed: 0, asked: 0, from: "" },
  };
  if (state.old) { delete v.apiVersion; delete v.access; delete v.rival; }
  return v;
}

function peerViews(state) {
  const list = [{ address: state.arteries[0]?.id || state.word(16), role: "ARTERY", member: false, name: "", ipAssignments: [], online: true, latency: 18.2, relayed: false, paths: [{ address: "192.0.2.10:9797", active: true, preferred: true, tcp: false }], lastReceive: Date.now(), rxBytes: 48200, txBytes: 39100 }];
  for (const [address, p] of state.peers) {
    const m = state.networks.flatMap(n => n.members).find(m => m.address === address);
    if (!m || !m.authorized) continue;
    list.push({
      address, role: "NODE", member: true, name: m.name, ipAssignments: m.ip ? [ipText(m.ip)] : [], online: p.how !== "off", latency: p.latency, relayed: p.how === "relayed",
      paths: p.how === "direct" ? [{ address: m.physicalAddress, active: true, preferred: true, tcp: false }] : [], lastReceive: p.how === "off" ? 0 : Date.now(), rxBytes: 1000 + address.charCodeAt(3) * 9000, txBytes: 2000 + address.charCodeAt(5) * 7000,
    });
  }
  return list;
}

// ---- What the node takes ----

const TYPES = { text: v => typeof v === "string", flag: v => typeof v === "boolean", number: v => Number.isInteger(v) && v >= 0 && v < 65536, count: v => Number.isInteger(v) && v >= 0, list: Array.isArray, object: v => v && typeof v === "object" && !Array.isArray(v) };

/** The fields of a body, all of them known and of their type. */
function fields(body, shape) {
  if (!TYPES.object(body)) refuse(400, "the body is not what this takes");
  for (const [name, value] of Object.entries(body)) {
    if (!Object.hasOwn(shape, name)) refuse(400, `the body is not what this takes: unknown field ${name}`);
    if (!TYPES[shape[name]](value)) refuse(400, `the body is not what this takes: ${name} has the wrong type`);
  }
  return body;
}

const bytes = t => Buffer.byteLength(t);
const plain = t => !/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]/.test(t);
function label(name, empty) { if ((!name && !empty) || bytes(name) > 63 || !plain(name)) refuse(400, "a name has 1 to 63 bytes and no control characters"); }
function remark(text) { if (bytes(text) > 500 || !plain(text.replace(/\n/g, ""))) refuse(400, "a description has up to 500 bytes and no control characters"); }

function changeNetwork(state, n, body, made) {
  if (TYPES.object(body) && "subnet" in body && !made) return moveNetwork(state, n, fields(body, { subnet: "text", plan: "text" }));
  const shape = { name: "text", private: "flag", subnet: "text", rules: "list", routes: "list", dns: "object", enableBroadcast: "flag", ...!state.old && { description: "text", mtu: "number", strangerHours: "count", limitHours: "count", hides: "flag", leaveBehind: "flag", askLinks: "flag", approvalInRush: "flag", approvalSince: "count", groups: "list", renameGroup: "object" } };
  const b = fields(body, shape), next = { ...n };
  if ("name" in b) { label(b.name); next.name = b.name; }
  if ("description" in b) { remark(b.description); next.description = b.description; }
  if ("private" in b) { if (b.private !== n.private) next.approvalSince = 0; next.private = b.private; }
  if ("approvalInRush" in b) { next.approvalInRush = b.approvalInRush; if (!b.approvalInRush) next.approvalSince = 0; }
  if ("approvalSince" in b) {
    if (b.approvalSince !== 0) refuse(400, "approvalSince can only be set to 0, which lets newcomers in again");
    next.approvalSince = 0;
    // They ask again within a minute.
    if (n.approvalSince) next.members = n.members.filter(m => m.authorized || m.ip || m.ignored);
  }
  if ("enableBroadcast" in b) next.enableBroadcast = b.enableBroadcast;
  if ("askLinks" in b) next.askLinks = b.askLinks;
  if ("limitHours" in b) next.limitHours = b.limitHours;
  if ("hides" in b) next.hides = b.hides;
  if ("strangerHours" in b) { if (b.strangerHours > 87600) refuse(400, "strangerHours has to be 0, which is for ever, or up to 87600"); next.strangerHours = b.strangerHours; }
  if ("mtu" in b) { if (b.mtu < 1280 || b.mtu > 1900) refuse(400, "the MTU is from 1280 to 1900"); next.mtu = b.mtu; }
  if ("renameGroup" in b) {
    const { name, to } = fields(b.renameGroup, { name: "text", to: "text" }), swap = g => g === name ? to : g;
    if (!n.groups?.includes(name)) refuse(404, "there is no such group: make it first");
    if (!GROUP.test(to) || n.groups.includes(to)) refuse(400, "a group has a name of its own, of up to 32 small letters, digits, - and _, and is not called none. A network has at most 128");
    next.groups = n.groups.map(swap); next.rules = n.rules.map(r => r.replaceAll(`@${name}`, `@${to}`));
    for (const m of n.members) m.groups = m.groups?.map(swap);
  }
  if ("groups" in b) {
    if (b.groups.some(g => !GROUP.test(g))) refuse(400, "a group has a name of its own, of up to 32 small letters, digits, - and _, and is not called none. A network has at most 128");
    if (!("rules" in b) && (n.groups || []).some(g => !b.groups.includes(g) && n.rules.some(r => r.split(" ").includes(`@${g}`)))) refuse(409, "a rule names this group: change the rule first");
    next.groups = b.groups;
    for (const m of n.members) m.groups = m.groups?.filter(g => b.groups.includes(g));
  }
  if ("rules" in b) {
    next.rules = [];
    b.rules.forEach((line, i) => {
      const t = String(line).replace(/#.*/, "").trim();
      if (t && !/^(accept|drop)( (arp|ipv4|ipv6|tcp|udp|icmp|icmp6|syn|(from|to|sport|dport|proto|ethertype) \S+))*$/.test(t)) refuse(400, `line ${i + 1}: this is not a rule`);
      for (const [, g] of t.matchAll(/ @(\S*)/g)) if (g !== "none" && !(next.groups || []).includes(g)) refuse(400, `line ${i + 1}: there is no group '${g}'`);
      if (t) next.rules.push(t);
    });
  }
  if ("routes" in b) {
    for (const r of b.routes) {
      if (r?.via === null) fields({ target: r.target }, { target: "text" }); else fields(r, { target: "text", via: "text" });
      if (!cidr(r.target)) refuse(400, `"${r.target}" is not a range`);
      if (b.routes.some(o => o !== r && o.target === r.target)) refuse(400, `there are two routes to ${r.target}`);
      const via = r.via ? ipNumber(r.via) : n.range.at;
      if (via < n.range.at || via >= n.range.at + n.range.size) refuse(400, "the network cannot have these routes: via must be a member's address or one in the subnet, and a route may not take over a member's address");
    }
    next.routes = b.routes.map(r => ({ target: r.target, via: r.via ?? null }));
  }
  if ("dns" in b) {
    fields(b.dns, { domain: "text", servers: "list" });
    if (b.dns.domain && !/^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$/i.test(b.dns.domain)) refuse(400, `"${b.dns.domain}" is not a domain name`);
    if (b.dns.servers.length > 4) refuse(400, "a domain has at most 4 name servers");
    for (const s of b.dns.servers) if (ipNumber(s) < 0 && !s.includes(":")) refuse(400, `"${s}" is not an IP address`);
    next.dns = { domain: b.dns.domain, servers: b.dns.domain && !b.dns.servers.length ? [OWN_DNS] : b.dns.servers };
  }
  // A new one that only lets pass what a rule allows does so unless somebody says otherwise.
  if (made && !state.old && !("hides" in b)) next.hides = next.rules.includes("drop");
  const behind = n.members.filter(m => m.old && m.authorized && next.rules.length && !n.rules.length);
  if (behind.length && !b.leaveBehind) refuseBehind(`${behind.map(m => m.name || m.address).join(" and ")} ${behind.length === 1 ? "is" : "are"} too old for rules and would lose the network. Update Vein there first`, behind.map(m => m.address));
  Object.assign(n, next); n.revision++;
}

/** May one member open something to another? It knows groups, protocols and ports, and no ranges. */
function tryRules(n, body) {
  const b = fields(body, { from: "text", to: "text", protocol: "text", port: "number", rules: "list" });
  const who = a => n.members.find(m => m.address === a) || refuse(404, `${a} has not asked to join yet, so there is no key to try it with`), from = who(b.from), to = who(b.to);
  if (from === to) refuse(400, "name two machines: rules are for what goes from one to another");
  const rules = (b.rules || n.rules).map(x => x.replace(/#.*/, "").trim()).filter(Boolean), inside = (m, g) => g === "none" ? !m.groups?.length : m.groups?.includes(g);
  const judge = (a, z, sport, dport, v6) => rules.findIndex(r => {
    const w = r.split(" "), after = x => w.includes(x) ? w[w.indexOf(x) + 1] : null, proto = b.protocol === "ping" ? v6 ? "icmp6" : "icmp" : b.protocol;
    return !["tcp", "udp", "icmp", "icmp6"].some(x => w.includes(x) && x !== proto) && !w.includes("arp") && [["from", a], ["to", z]].every(([x, m]) => !after(x) || (after(x)[0] === "@" ? inside(m, after(x).slice(1)) : after(x).startsWith(ipText(m.ip))))
      && (!after("dport") || Number(after("dport")) === dport) && (!after("sport") || Number(after("sport")) === sport);
  });
  const ok = i => i < 0 || rules[i].startsWith("accept");
  return { results: ["IPv4", "IPv6"].map(ip => {
    const there = judge(from, to, 50000, b.port, ip === "IPv6"), back = judge(to, from, b.port, 50000, ip === "IPv6"), passes = ok(there), answered = passes && (ok(back) || rules[back] === "drop");
    return { ip, passes, rule: there + 1, text: rules[there] || "", answered, answerRule: passes && !answered ? back + 1 : 0, answerText: passes && !answered ? rules[back] : "" };
  }) };
}

/** What moving the network to another range does. The real node looks at more things that can be in the way. */
function moveView(n, text) {
  const range = cidr(text);
  if (!range || range.size < 4 || range.size > 2 ** 24) refuse(400, "write the subnet as 10.1.2.0/24, with a prefix from /8 to /30");
  const problems = [], changes = [], held = n.members.filter(m => m.ip), moved = ip => range.at + ip - n.range.at, inside = ip => ip >= n.range.at && ip < n.range.at + n.range.size;
  const swap = t => t.replaceAll(n.subnet, text).replace(/\d+\.\d+\.\d+\.\d+(?!\/(?!32))/g, ip => inside(ipNumber(ip)) ? ipText(moved(ipNumber(ip))) : ip);
  const note = (kind, from, more = {}) => { const to = swap(from); if (to !== from) changes.push({ kind, address: "", name: "", from, to, ...more }); };
  if (text === n.subnet) problems.push(`the network has ${text} already`);
  if (held.length > range.size - 2) problems.push(`${text} is too small: it has room for ${range.size - 2} machines, and ${held.length} have an address`);
  else for (const m of held) if (m.ip - n.range.at > range.size - 2) problems.push(`${m.name || m.address} has ${ipText(m.ip)}, and the last part of that does not fit into ${text}: take a wider range, or give it another address first`);
  if (!problems.length) for (const m of held) note(m.expected ? "expected" : m.authorized ? "member" : "away", ipText(m.ip), { address: m.address, name: m.name });
  for (const r of n.routes) note("route", r.via ? `${r.target} via ${r.via}` : r.target);
  for (const s of n.dns.servers) note("nameServer", s);
  for (const r of n.rules) note("rule", r);
  const v = { from: n.subnet, to: text, revision: n.revision, plan: "", problems, changes };
  if (!problems.length) v.plan = `${n.revision}-${Buffer.from(JSON.stringify(v)).length}`;
  return { v, range, moved, swap };
}

function moveNetwork(state, n, b) {
  const { v, range, moved, swap } = moveView(n, b.subnet);
  if (v.problems.length) refuse(409, v.problems.slice(0, 3).join("; "));
  if (b.plan !== v.plan) refuse(409, `the network has changed since that plan was made, and is at revision ${n.revision} now: look at what this changes again`);
  for (const m of n.members) if (m.ip) m.ip = moved(m.ip);
  n.routes = n.routes.map(r => ({ target: r.target, via: r.via && swap(r.via) }));
  n.dns = { ...n.dns, servers: n.dns.servers.map(swap) };
  n.rules = n.rules.map(swap);
  n.subnet = b.subnet; n.range = range; n.revision++;
}

function freeIp(n) {
  const used = new Set(n.members.map(m => m.ip));
  for (let ip = n.range.at + 1; ip < n.range.at + n.range.size - 1; ip++) if (!used.has(ip)) return ip;
  return refuse(409, "the network is full");
}

function replaceMember(state, n, address, b) {
  const m = n.members.find(m => m.address === address), next = n.members.find(m => m.address === b.replacedBy);
  if (Object.keys(b).length > 1) refuse(400, "replacedBy goes with nothing else: the new machine gets what the old one has. Change it after that");
  if (!/^[0-9a-hjkmnp-tv-z]{16}$/.test(b.replacedBy)) refuse(400, `"${b.replacedBy}" is not a node address`);
  if (!m || !(m.authorized || m.ip)) refuse(404, "no such member: it has to ask to join first");
  if (next?.authorized) refuse(409, "that machine is a member with a name and an address of its own: put it out first, or take one that is not on the network");
  const was = { ...m }, place = { name: m.name, ip: m.ip, activeBridge: m.activeBridge, description: m.description, owner: m.owner || "", until: m.until || 0, groups: m.groups, authorized: true, ignored: false };
  if (place.until && place.until <= Date.now()) refuse(409, "the end date of this machine has come already: give it a later one, or none, and let it in with that");
  Object.assign(m, { ip: 0, activeBridge: false, owner: "", until: 0, groups: [], authorized: false, ignored: true, description: `Replaced by ${b.replacedBy}` });
  if (next) Object.assign(next, place); else n.members.push({ ...m, address: b.replacedBy, identity: "", expected: true, creationTime: 0, lastSeen: 0, on: false, claimedName: "", claimedSystem: "", claimedVersion: "", ...place });
  n.revision++;
  if (was.authorized) noteOut(n, was);
  return n.members.find(m => m.address === b.replacedBy);
}

function changeMember(state, n, address, body) {
  const b = fields(body, { name: "text", authorized: "flag", activeBridge: "flag", ipAssignments: "list", ...!state.old && { description: "text", ignored: "flag", owner: "text", until: "count", groups: "list", whole: "flag", leaveBehind: "flag", replacedBy: "text" } });
  if ("replacedBy" in b) return replaceMember(state, n, address, b);
  let m = n.members.find(m => m.address === address);
  if (!m && (state.old || b.authorized !== true)) refuse(404, "no such member: it has to ask to join first");
  const next = m ? { ...m } : { ip: 0 };
  if ("name" in b) { label(b.name, !state.old); next.name = b.name; }
  if ("description" in b) { remark(b.description); next.description = b.description; }
  if ("owner" in b) { label(b.owner, true); next.owner = b.owner; }
  if ("until" in b) {
    if (b.until && b.until <= Date.now()) refuse(400, "that end date has come already");
    next.until = b.until;
    const behind = n.members.filter(x => x.old && x.authorized);
    if (b.until && behind.length && !b.leaveBehind) refuseBehind(`${behind.map(x => x.name || x.address).join(" and ")} ${behind.length === 1 ? "is" : "are"} too old for members with an end date and would not reach the members who have that. Update Vein there first`, behind.map(x => x.address));
  }
  if (b.authorized && next.until && next.until <= Date.now()) refuse(409, "the end date of this machine has come already: give it a later one, or none, and let it in with that");
  if ("activeBridge" in b) next.activeBridge = b.activeBridge;
  if ("whole" in b) { if (b.whole && !n.hides) refuse(409, "this network hides nobody, so everybody on it has the whole list"); next.whole = b.whole; }
  if ("groups" in b) { if (b.groups.some(g => !n.groups?.includes(g))) refuse(404, "there is no such group: make it first"); next.groups = (n.groups || []).filter(g => b.groups.includes(g)); }
  if ("authorized" in b) next.authorized = b.authorized;
  if ("ignored" in b) { next.ignored = b.ignored; if (b.ignored) next.authorized = false; }
  if (next.authorized) next.ignored = false;
  if ("ipAssignments" in b && b.ipAssignments.length) {
    if (b.ipAssignments.length > 1) refuse(400, "a member has one IPv4 address");
    const ip = ipNumber(b.ipAssignments[0]);
    if (!next.authorized) refuse(400, "only an authorized member has an address");
    if (ip <= n.range.at || ip >= n.range.at + n.range.size - 1 || n.members.some(o => o !== m && o.ip === ip)) refuse(400, "that address is outside the subnet, reserved or taken");
    next.ip = ip;
  }
  if (next.authorized && (!m?.authorized || next.name !== m.name) && n.dns.servers.includes(OWN_DNS) && sharesName(n, m, next.name || "")) refuse(409, "another member has that name, or one that is the same in DNS. Give one of the two another name first");
  if (next.authorized && !next.ip) next.ip = freeIp(n);
  if (!m) m = addMember(state, n, { address, identity: "", expected: true });
  const gone = m.authorized && !next.authorized;
  Object.assign(m, next); n.revision++;
  if (gone) noteOut(n, m);
  return m;
}

/** Answers one request of the API, as the node does. */
function node(state, method, path, body) {
  const parts = path.split("/").slice(1), get = method === "GET", post = method === "POST" || method === "PUT", done = { result: true };
  const only = ok => { if (!ok) refuse(405, `${method} does not go with this path`); };
  if (state.access !== "full" && !["status", "peer", "controller"].includes(parts[0])) refuse(403, "this token may only control networks");
  if (path === "/status") { only(get); return statusView(state); }
  if (path === "/peer") { only(get); return peerViews(state); }
  if (path === "/network") { only(get); return state.joined; }
  if (parts[0] === "network" && parts.length === 2) {
    if (!/^[0-9a-hjkmnp-tv-z]{20}$/.test(parts[1])) refuse(400, `"${parts[1]}" is not a network id (20 characters)`);
    let n = state.joined.find(n => n.id === parts[1]);
    if (method === "DELETE") { if (!n) refuse(404, `this node has not joined ${parts[1]}`); state.joined = state.joined.filter(x => x !== n); return done; }
    const b = fields(body || {}, { allowManaged: "flag", allowGlobal: "flag", allowDefault: "flag", allowDNS: "flag" });
    if (!n) state.joined.push(n = { id: parts[1], nwid: parts[1], name: "elsewhere", mac: "", status: "OK", mtu: 1320, bridge: false, broadcastEnabled: true, netconfRevision: 1, portDeviceName: "vein0", portError: "", allowManaged: true, allowGlobal: false, allowDefault: false, allowDNS: false, assignedAddresses: ["10.5.0.2/24"], routes: [{ target: "10.5.0.0/24", via: null }], dns: { domain: "", servers: [] }, members: 3, dropped: 0 });
    Object.assign(n, b);
    return n;
  }
  if (parts[0] === "artery" && parts.length === 2 && !get) {
    if (method === "DELETE") { state.arteries = state.arteries.filter(a => a.id !== parts[1]); return done; }
    const { seed = "" } = fields(body, { seed: "text" });
    if (seed && !/^[0-9a-z]+@[^@]+:\d+$/.test(seed)) refuse(400, `"${seed}" is not KEY@HOST:PORT`);
    state.arteries.push({ id: parts[1], seeds: [seed] });
    return { id: parts[1], timestamp: 0, waiting: true, seed, hearts: [] };
  }
  if (path === "/artery") { only(get); return state.arteries.map(a => ({ id: a.id, timestamp: 1, waiting: false, seed: null, hearts: a.seeds.map(s => ({ address: a.id, identity: s.split("@")[0], stableEndpoints: [s.split("@")[1]] })) })); }
  if (path === "/controller" && !state.old) { only(get); return { controller: true, apiVersion: 1, address: state.address, clock: Date.now(), arteries: state.arteries, handedOver: state.handed || [] }; }
  if (path === "/controller/change" && !state.old) { only(get); return state.changes; }
  if (parts[0] === "controller" && parts[3] === "change" && parts.length === 4 && !state.old) { only(get); return state.changes.filter(c => c.network === parts[2]); }
  if (parts[0] === "controller" && parts[1] === "network" && parts[3] === "handover" && parts.length === 4 && !state.old) {
    only(post);
    if (!state.networks.some(n => n.id === parts[2])) refuse(404, `this node does not host ${parts[2]}`);
    refuse(403, `whoever has the handover key can take the network for good, so only an administrator of this machine can name it. Run this where the controller runs: vein net handover ${parts[2]} KEY`);
  }
  if (parts[0] === "controller" && parts[1] === "network" && parts[3] === "ticket" && !state.old) {
    const n = state.networks.find(n => n.id === parts[2]) || refuse(404, `this node does not host ${parts[2]}`);
    n.tickets ||= [];
    if (parts.length === 5 && method === "DELETE") { if (!n.tickets.some(t => t.id === parts[4])) refuse(404, "there is no such invite: it was used, is over or was taken back"); n.tickets = n.tickets.filter(t => t.id !== parts[4]); return done; }
    if (get) return n.tickets;
    only(post && parts.length === 4);
    const { once = true, hours = once ? 168 : 1, name = "" } = fields(body, { once: "flag", hours: "number", name: "text" });
    if (name) label(name);
    if (!state.arteries.length && !state.aorta) refuse(409, "there is no invite yet: this node is on no artery and has no aorta, so a new machine could not find it");
    const t = { id: state.word(10), once, until: Date.now() + hours * 3600000, made: Date.now(), by: state.me || "admin", name, used: 0 };
    n.tickets.push(t);
    return { id: t.id, once, until: t.until, invite: networkView(state, n).invite.replace(/^(vein[12])\/(\w+)\//, `$1-secret/$2/${state.word(26)}/`) };
  }
  if (path === "/controller/copy" && !state.old) {
    const c = state.copies ||= { key: "", hours: 24, folder: "/var/lib/vein/copies", last: 0, problem: "" };
    if (method === "POST") { const b = fields(body, { key: "text", hours: "number" }); if ("key" in b) refuse(403, "whoever names the key can read the copies, so only an administrator of this machine can. Run this where the controller runs: vein copy key KEY"); Object.assign(c, b); } else only(get);
    return { ...c, mayRestore: !state.networks.length };
  }
  if (path === "/controller/copy/now" && !state.old) { only(post); state.copies.last = Date.now(); state.copy = "a copy ".repeat(30000); return state.copies; }
  if (path.startsWith("/controller/copy/piece/") && !state.old) { only(get); const at = Number(parts[3]); return { name: "vein-test.age", size: state.copy.length, at, data: Buffer.from(state.copy.slice(at, at + 131072)).toString("base64") }; }
  if (path === "/controller/restore/piece" && !state.old) { only(post); const b = fields(body, { at: "count", data: "text" }); if (!b.at) state.sent = ""; if (b.at !== state.sent.length) refuse(409, "a piece of the copy is missing: send it again from the start"); state.sent += Buffer.from(b.data, "base64"); return done; }
  if (path === "/controller/restore" && !state.old) { only(post); if (fields(body, { key: "text" }).key !== state.secret) refuse(400, "this copy was made for another key"); return { address: "0123456789abcdef", made: Date.now() - 86400000, networks: 2, notJoined: ["0123456789abcdefghjk"] }; }
  if (parts[0] === "controller" && parts[1] === "network" && parts[3] === "rival" && parts.length === 4 && !state.old) {
    only(post);
    const n = state.networks.find(n => n.id === parts[2]) || refuse(404, `this node does not host ${parts[2]}`);
    n.wentOn = fields(body, { with: "text" }).with; n.rival = null; n.revision++;
    return networkView(state, n);
  }
  if (parts[0] === "controller" && parts[1] === "network" && parts[3] === "subnet" && parts.length === 4) {
    only(post);
    return moveView(state.networks.find(n => n.id === parts[2]) || refuse(404, `this node does not host ${parts[2]}`), fields(body, { subnet: "text" }).subnet).v;
  }
  if (parts[0] === "controller" && parts[1] === "network" && parts[3] === "test" && parts.length === 4 && !state.old) {
    only(post);
    return tryRules(state.networks.find(n => n.id === parts[2]) || refuse(404, `this node does not host ${parts[2]}`), body);
  }
  if (parts[0] === "controller" && parts[1] === "network" && parts[3] === "member" && parts[5] === "sees" && parts.length === 6 && !state.old) {
    only(get);
    const n = state.networks.find(n => n.id === parts[2]) || refuse(404, `this node does not host ${parts[2]}`);
    if (!n.hides) refuse(409, "this network hides nobody, so everybody on it sees everybody");
    return { revision: n.revision, sees: seenBy(n, n.members.find(m => m.address === parts[4] && m.authorized) || refuse(404, "no such member: it has to ask to join first")) };
  }
  if (parts[0] !== "controller" || parts[1] !== "network" || parts.length > 5 || (parts.length > 3 && parts[3] !== "member")) refuse(404, "no such path");
  if (parts.length === 2) {
    if (get) return state.networks.map(n => networkView(state, n));
    only(post);
    label(body?.name || "");
    const range = cidr(body.subnet || "");
    if (!range || range.size < 4) refuse(400, "write the subnet as 10.1.2.0/24, with a prefix from 8 to 30");
    const n = addNetwork(state, body.name, body.subnet);
    try { changeNetwork(state, n, body, true); } catch (e) { state.networks.pop(); throw e; }
    return networkView(state, n);
  }
  if (!/^[0-9a-hjkmnp-tv-z]{20}$/.test(parts[2])) refuse(400, `"${parts[2]}" is not a network id (20 characters)`);
  const n = state.networks.find(n => n.id === parts[2]) || refuse(404, `this node does not host ${parts[2]}`);
  if (parts.length === 3) {
    if (method === "DELETE") { state.networks = state.networks.filter(x => x !== n); return done; }
    if (post) changeNetwork(state, n, body); else only(get);
    return n.askLinks && !state.old ? { ...networkView(state, n), links: linksView(n) } : networkView(state, n);
  }
  if (parts.length === 4) { only(get); const labels = labelsOf(n); return n.members.map(m => memberView(state, n, m, labels)); }
  if (!/^[0-9a-hjkmnp-tv-z]{16}$/.test(parts[4])) refuse(400, `"${parts[4]}" is not a node address (16 characters)`);
  if (post) return memberView(state, n, changeMember(state, n, parts[4], body));
  const m = n.members.find(m => m.address === parts[4]) || refuse(404, "no such member: it has to ask to join first");
  if (method === "DELETE") { n.members = n.members.filter(x => x !== m); n.revision++; if (m.authorized) noteOut(n, m); return done; }
  only(get);
  return memberView(state, n, m);
}

/** Puts a change into the log, in a few words. The real node says what is different, and not what was sent. */
function noteChange(state, me, method, at, body, before) {
  const [, , network, , member] = at.split("/").slice(1), n = state.networks.find(n => n.id === network) || before.find(n => n.id === network) || state.networks.at(-1), m = n.members.find(m => m.address === member);
  const who = m?.name || member, set = Object.keys(body || {}).join(", ");
  const text = !network ? `Made the network, with the range ${n.subnet}` : !member ? (method === "DELETE" ? "Deleted the network" : `Changed ${set} of the network`) : method === "DELETE" ? `Forgot ${who}` : body.authorized ? `Let ${who} in, as ${m.ip ? ipText(m.ip) : ""}` : body.authorized === false ? `Put ${who} out` : `Changed ${set} of ${who}`;
  state.changes.unshift({ at: Date.now(), from: "user", by: me.name, network: n.id, networkName: n.name, member: member || "", memberName: m?.name || "", user: "", what: "", was: "", now: "", text });
}

// ---- The console around it ----

/** What a user has beside the role, if there is anything. */
const limits = u => ({ ...u.role === "networks" && { networks: u.networks || [] }, ...u.until && { until: u.until } });

/** What an admin of single networks may ask, and what is left of the answer. */
function part(state, networks, method, at, answer) {
  if (at === "/status" && method === "GET") return { ...answer(), problems: [], access: "controller", newer: undefined, direct: undefined, relayed: undefined, networks: undefined };
  if (at === "/controller/network" && method === "GET") return answer().filter(n => networks.includes(n.id));
  const [, , id, more] = at.split("/").slice(1);
  if (!at.startsWith("/controller/network/") || !networks.includes(id) || more === "handover" || more === "rival" || (!more && method === "DELETE")) refuse(403, "you may see and change only the networks that an admin gave you, and not delete them");
  return answer();
}

const sessionOf = (state, q) => { const id = /(?:^|; )vein_session=([0-9a-f]{64})/.exec(q.headers.cookie || "")?.[1], name = state.sessions.get(id), user = state.users.get(name); return user && !(user.until <= Date.now()) && { id, name, role: user.role }; };
const endSessions = (state, name, but) => { for (const [id, who] of state.sessions) if (who === name && id !== but) state.sessions.delete(id); };
const lastAdmin = (state, name) => state.users.get(name)?.role === "admin" && [...state.users.values()].filter(u => u.role === "admin").length === 1;

function login(state, body) {
  const b = fields(body, { user: "text", password: "text" }), t = state.tries.get(b.user) || { wrong: 0, until: 0 };
  if (t.until > Date.now()) refuse(429, "too many wrong passwords", { "Retry-After": String(Math.ceil((t.until - Date.now()) / 1000)) });
  if (state.users.get(b.user)?.password !== b.password) {
    t.wrong++;
    if (t.wrong >= 5) t.until = Date.now() + (state.wait || 30) * 1000;
    state.tries.set(b.user, t);
    refuse(401, "wrong name or password");
  }
  state.tries.delete(b.user);
  if (state.users.get(b.user).until <= Date.now()) refuse(403, "the time that this user had is over: ask an admin");
  const id = randomBytes(32).toString("hex");
  state.sessions.set(id, b.user);
  return { body: { user: b.user, role: state.users.get(b.user).role, node: !state.down, version: "0.1.0" }, headers: { "Set-Cookie": `vein_session=${id}; Path=/; HttpOnly; SameSite=Strict` } };
}

function users(state, me, method, name, body) {
  if (name === undefined) {
    if (method !== "GET") refuse(405, "use GET");
    if (me.role !== "admin") refuse(403, "only an admin may do this");
    return [...state.users].map(([name, u]) => ({ name, role: u.role, ...limits(u) }));
  }
  const own = name === me.name, was = state.users.get(name);
  if (me.role !== "admin" && !own) refuse(403, "only an admin may do this");
  const note = text => state.userChanges.unshift({ at: Date.now(), from: "user", by: me.name, network: "", networkName: "", member: "", memberName: "", user: name, what: "", was: "", now: "", text });
  if (method === "DELETE") {
    if (me.role !== "admin") refuse(403, "only an admin may do this");
    if (!was) refuse(404, "no such user");
    if (lastAdmin(state, name)) refuse(409, "this is the last admin");
    state.users.delete(name); endSessions(state, name); note(`Removed the user ${name}`);
    return { result: true };
  }
  const b = fields(body, { password: "text", role: "text", current: "text", networks: "list", until: "count" });
  if (me.role !== "admin" && ("role" in b || "networks" in b || "until" in b)) refuse(403, "only an admin may do this");
  if ("role" in b && !["admin", "viewer", "networks"].includes(b.role)) refuse(400, "a role is admin, networks or viewer");
  if (b.until && b.until <= Date.now()) refuse(400, "that end date is over already");
  if (!was && (!/^[a-z0-9._-]{1,32}$/.test(name) || !("password" in b))) refuse(400, "a user name has 1 to 32 characters from a-z, 0-9, dot, dash and underscore");
  if ("password" in b) {
    if (own && b.current !== was.password) refuse(403, "the current password is wrong");
    if ([...b.password].length < 8) refuse(400, "a password has at least 8 characters");
  }
  if (b.role === "viewer" && lastAdmin(state, name)) refuse(409, "this is the last admin");
  state.users.set(name, { password: b.password ?? was.password, role: b.role ?? was?.role ?? "viewer", networks: b.networks ?? was?.networks, until: "until" in b ? b.until : was?.until });
  if ("password" in b) endSessions(state, name, me.id);
  note(!was ? `Added the user ${name}, ${b.role || "viewer"}` : "password" in b ? `New password for ${name}` : `Role of ${name} changed from ${was.role} to ${b.role}`);
  return { name, role: state.users.get(name).role, ...limits(state.users.get(name)) };
}

async function readBody(q) {
  let text = "";
  for await (const part of q) { text += part; if (text.length > 1e6) refuse(413, "too long"); }
  if (!text) return {};
  try { return JSON.parse(text); } catch { return refuse(400, "the body is not JSON"); }
}

// How often a page asks. A test of what it does with the answer need not wait that long.
const QUICK = { "page.js": [/(?<=[\w$]=)2e3(?=,[\w$]+=class extends Error)/, "250"], "app.js": [/(?<=show\(\); \}, )5000(?=\);)/, "250"] };

function quicker(name, text) {
  const [often, quick] = QUICK[name];
  if (text.split(often).length !== 2) throw new Error(`${name} no longer says how often it asks as QUICK has it`);
  return text.replace(often, quick);
}

function file(r, dir, path, csp, quick = false) {
  const at = resolve(dir, `.${path}`);
  if (!at.startsWith(resolve(dir)) || !existsSync(at) || !statSync(at).isFile()) refuse(404, "no such file");
  send(r, basename(at), readFileSync(at), csp, quick);
}
function send(r, name, data, csp, quick = false) {
  r.writeHead(200, { "Content-Type": KINDS[extname(name)] || "application/octet-stream", "Content-Security-Policy": csp, "X-Content-Type-Options": "nosniff", "Cache-Control": "no-store" });
  r.end(quick && name in QUICK ? quicker(name, data.toString()) : data);
}

async function serve(state, { ui, quick }, q, r) {
  const url = new URL(q.url, "http://x"), path = url.pathname, me = sessionOf(state, q);
  const say = (body, status = 200, headers = {}) => { r.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store", ...headers }); r.end(JSON.stringify(body)); };
  const away = to => { r.writeHead(302, { Location: to }); r.end(); };
  if (q.method !== "GET" && q.headers.origin && new URL(q.headers.origin).host !== q.headers.host) refuse(403, "this came from another site");
  if (path === "/console") return away("/console/");
  if (path === "/console/login" && q.method === "POST") { const a = login(state, await readBody(q)); return say(a.body, 200, a.headers); }
  if (q.method === "GET" && VIEW.test(path)) return send(r, "index.html", PAGE.get("HTML"), CSP + TRUSTED);
  if (path.startsWith("/console/") && Object.hasOwn(PAGE_FILES, path.slice(9))) return send(r, path.slice(9), PAGE.get(PAGE_FILES[path.slice(9)]), CSP + TRUSTED, quick);
  const outside = path.startsWith("/api/") || path.startsWith("/console/");
  if (!me) return outside ? refuse(401, "sign in first") : away(`/console/login?to=${encodeURIComponent(q.url)}`);
  if (path === "/console/session") return say({ user: me.name, role: me.role, node: !state.down, version: "0.1.0", ...limits(state.users.get(me.name)) });
  if (path === "/console/logout" && q.method === "POST") { state.sessions.delete(me.id); return say({ result: true }, 200, { "Set-Cookie": "vein_session=; Path=/; Max-Age=0" }); }
  if (path === "/console/user") return say(users(state, me, q.method));
  if (path === "/console/change") { if (me.role !== "admin") refuse(403, "only an admin may do this"); return say(state.userChanges); }
  if (path.startsWith("/console/user/")) return say(users(state, me, q.method, decodeURIComponent(path.slice(14)), await readBody(q)));
  if (path.startsWith("/api/")) {
    const at = path.slice(4), body = await readBody(q);
    if (state.down) refuse(503, state.down === true ? "the node does not answer" : state.down);
    state.asked.push(`${q.method} ${at}`);
    if (q.method !== "GET" && me.role === "viewer") refuse(403, "a viewer changes nothing");
    if (state.slow) await new Promise(r => setTimeout(r, state.slow));
    const before = state.networks, asks = () => node(state, q.method, at, body), answer = me.role === "networks" ? part(state, state.users.get(me.name).networks || [], q.method, at, asks) : asks();
    if (q.method !== "GET" && at.startsWith("/controller/network") && !/\/(subnet|test)$/.test(at) && !at.includes("/ticket")) noteChange(state, me, q.method, at, body, before);
    return say(answer);
  }
  if (outside) refuse(404, "no such path");
  if (!ui) return away("/console/");
  // A path without a dot is one of the app's own.
  return file(r, ui, path.split("/").pop().includes(".") ? path : "/index.html", CSP, quick);
}

/** Starts it on 127.0.0.1. What it has is in `state`, and may be changed while it runs. With `quick` its pages ask four times a second. */
export async function startMock({ port = 0, ui = "", quick = false, ...how } = {}) {
  const state = makeState(how);
  const server = createServer((q, r) => serve(state, { ui, quick }, q, r).catch(e => {
    if (!(e instanceof Refusal)) console.error(e);
    r.writeHead(e.status || 500, { "Content-Type": "application/json", ...e.headers });
    r.end(JSON.stringify({ error: e.message, leftBehind: e.leftBehind }));
  }));
  await new Promise((yes, no) => { server.once("error", no); server.listen(port, "127.0.0.1", yes); });
  return { state, url: `http://127.0.0.1:${server.address().port}`, addNetwork: (...a) => addNetwork(state, ...a), addMember: (...a) => addMember(state, ...a), close: () => { server.closeAllConnections(); return new Promise(r => server.close(r)); } };
}

if (import.meta.main ?? process.argv[1] === import.meta.filename) {
  const { values: v } = parseArgs({ options: { port: { type: "string", default: "9898" }, members: { type: "string", default: "12" }, ui: { type: "string", default: "" }, old: { type: "boolean" }, full: { type: "boolean" } } });
  const mock = await startMock({ port: Number(v.port), members: Number(v.members), ui: v.ui, old: Boolean(v.old), access: v.full || v.old ? "full" : "controller" });
  console.log(`${mock.url}/${v.ui ? "" : "console/"}  as admin or viewer, with the password "open sesame"`);
}
