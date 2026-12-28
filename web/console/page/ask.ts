/** Asking the console and the node, and carrying out what somebody wants of them.
 *
 * The console has the page at /console/, behind a login, and passes on at /api/ what the page asks of the node. A viewer sees
 * everything but cannot change it. */
import type { Artery, Change, Copies, Handed, Joined, Links, Member, Network, Peer, Session, Sight, Status, User, Way } from "./api";
import { arrival, fromBefore, goInstead, onLoginPath, onSettings, shownNetwork, viewName, wayBack } from "./place";
import * as s from "./state";
import { accepted, busy, drafts, draw, errors, isAdmin, labels, links, logs, members, ofSome, open, opened, cameIn, overtaken, say, sights, state, typed, unsaved, unsettled, type Watched } from "./state";
import { ADDRESS, clean, nameOf, NETWORK_ID, sentence, tidy, whoIs } from "./text";

const EVERY = 2000;
/** With more members than this the list is asked for less often. */
const VERY_MANY = 2000;

class Lost extends Error {}
class Stranger extends Error {}
/** An answer that refuses something, or an error that the page finds by itself, at the field that has it. */
export class Refused extends Error {
  field = "";
  status = 0;
  /** The members that are too old for the change, if that is why. */
  leftBehind: unknown;
  /** The change that was refused for that. */
  change = "";
}
export const wrong = (text: string, field: string) => Object.assign(new Refused(text), { field });

async function reach(path: string, options: RequestInit) {
  try {
    return await fetch(path, { cache: "no-store", credentials: "same-origin", redirect: "error", signal: AbortSignal.timeout(10000), ...options });
  } catch { throw new Lost(); }
}

type Method = "GET" | "POST" | "DELETE";
/** Asks the console itself. */
export const askConsole = async <T = unknown,>(method: Method, path: string, body?: object) => answerOf<T>(await reach(`/console/${path}`, { method, body: body && JSON.stringify(body) }));

/** The one change that somebody wants although some members are too old for it, just as it was refused. */
let agreed = "";
/** Asks the node, through the console. */
export async function ask<T = unknown>(method: Method, path: string, body?: object): Promise<T> {
  const change = method === "POST" ? `${path} ${JSON.stringify(body)}` : "", sent = change && change === agreed ? { ...body, leaveBehind: true } : body;
  try { return await answerOf<T>(await reach(`/api${path}`, { method, body: sent && JSON.stringify(sent) })); } catch (e) { if (e instanceof Refused && e.leftBehind) e.change = change; throw e; }
}

async function answerOf<T>(r: Response): Promise<T> {
  if (r.status === 401) throw new Stranger();
  let answer;
  try { answer = await r.json(); } catch { throw new Lost(); }
  // The console is there, and says why it has nothing from the node.
  if ([502, 503, 504].includes(r.status)) { state.lostSays = String(answer.error || ""); throw new Lost("node"); }
  // Somebody may have made a viewer of this user.
  if (r.status === 403) at.session = -Infinity;
  if (!r.ok) throw Object.assign(new Refused(answer.error || `The answer has the status ${r.status}.`), { status: r.status, leftBehind: answer.leftBehind });
  return answer;
}

function fail(e: unknown) {
  if (e instanceof Stranger) { state.problem = "login"; at.session = -Infinity; }
  else if (e instanceof Lost) state.problem = e.message !== "node" ? "gone" : "lost";
  else say(sentence((e as Error).message));
}

// ---- What is new ----

/** When each answer came, by the clock of `performance`. */
const at = { session: -Infinity, users: -Infinity, peers: -Infinity, ways: -Infinity, handed: -Infinity, copies: -Infinity };
const older = (when: number, ms: number) => performance.now() - when > ms;

const texts = new WeakMap<object, string>();
function textOf(x: object) {
  let t = texts.get(x);
  if (!t) texts.set(x, t = JSON.stringify(x));
  return t;
}
/** The new list, with the old objects where they say the same, so that a row whose object is the same need not be drawn again. */
function renew<T extends object>(old: T[], list: T[], key: keyof T) {
  const had = new Map(old.map(x => [x[key], x]));
  return list.map(x => { const o = had.get(x[key]); return o && textOf(o) === textOf(x) ? o : x; });
}

/** The log of changes that is open on the screen: that of a network, of all of them, or of the users of this console. */
const openLog = () => { const id = viewName() === "users" ? "users" : viewName() !== "hosted" ? "" : !shownNetwork() ? "all" : onSettings() ? shownNetwork() : ""; return open.has(`log-${id}`) ? id : ""; };

async function refreshLog(id: string, fresh: () => boolean) {
  const had = logs.get(id);
  if (had && !older(had.at, 4000)) return;
  try {
    const list = id === "users" ? await askConsole<Change[]>("GET", "change") : await ask<Change[]>("GET", id === "all" ? "/controller/change" : `/controller/network/${id}/change`);
    if (fresh()) logs.set(id, { at: performance.now(), list });
  } catch (e) {
    // An older node has none.
    if (!(e instanceof Refused) || e.status !== 404) throw e;
    if (fresh()) logs.set(id, { at: performance.now(), list: null });
  }
}

/** Whom the members see whose list of that is open on the screen. It comes with the rest, so the two do not contradict each other. */
async function refreshSights(net: Network, fresh: () => boolean) {
  for (const x of open) {
    const key = x.startsWith(`sees-${net.id}-`) && open.has(x.replace("sees-", "more-")) ? x.slice(5) : "";
    if (!key || sights.get(key)?.revision === net.revision) continue;
    try {
      const now = await ask<Sight>("GET", `/controller/network/${net.id}/member/${key.slice(net.id.length + 1)}/sees`);
      if (fresh()) sights.set(key, now);
    } catch (e) {
      // It is out by now, or nobody is hidden any more.
      if (!(e instanceof Refused)) throw e;
      if (fresh()) sights.delete(key);
    }
  }
}

/** What the console says for itself, which it can do without the node. */
async function refreshConsole(fresh: () => boolean) {
  if (older(at.session, 60000)) {
    const now = await askConsole<Session>("GET", "session");
    if (!fresh()) return;
    enter(now);
  }
  if (viewName() === "users" && isAdmin() && older(at.users, 10000)) {
    const list = await askConsole<User[]>("GET", "user");
    if (fresh()) { state.users = list; at.users = performance.now(); }
  }
  if (openLog() === "users" && isAdmin()) await refreshLog("users", fresh);
}

let epoch = 0;
export async function refresh() {
  const started = ++epoch, fresh = () => started === epoch;
  try {
    await refreshConsole(fresh);
    if (!fresh()) return;
    const status = await ask<Status>("GET", "/status"), all = status.access !== "controller", modern = (status.apiVersion ?? 0) >= 1;
    // A long list of peers is asked for less often.
    const keepPeers = state.peers.length > 200 && !older(at.peers, 10000);
    const [nets, peers, networks, arteries] = await Promise.all([ask<Network[]>("GET", "/controller/network"), keepPeers ? state.peers : ofSome() ? [] : ask<Peer[]>("GET", "/peer"),
      all ? ask<Joined[]>("GET", "/network") : [], all ? ask<Artery[]>("GET", "/artery") : []]);
    const id = shownNetwork(), net = nets.find(n => n.id === id);
    let list = null, ways: Way[] | null = null, one: Links | null = null;
    if (net) {
      // Members report once a minute, and with a thousand of them this is long too.
      if (net.askLinks && older(links.get(id)?.at ?? -Infinity, 10000)) one = (await ask<{ links?: Links }>("GET", `/controller/network/${id}`)).links || null;
      // A thousand members make a long answer, so ask only when something is new, or it has been a while. With very many something always is, so then this takes its time, unless
      // somebody has changed something here.
      const old = members.get(id), count = old?.list.length ?? 0, mark = `${net.revision} ${net.totalMembers} ${net.waitingMembers} ${net.changes}`;
      const isNew = !old?.mark || (old.mark !== mark && (count <= VERY_MANY || older(old.at, 10000)));
      if (!old || isNew || older(old.at, count > VERY_MANY ? 30000 : count > 200 ? 10000 : 4000)) {
        const now = await ask<Member[]>("GET", `/controller/network/${id}/member`);
        list = { mark, at: performance.now(), list: renew(old ? old.list : [], now, "address") };
      }
      if (openLog() === id) await refreshLog(id, fresh);
      await refreshSights(net, fresh);
      if (modern && !("invite" in net) && older(at.ways, 30000)) ways = (await ask<{ arteries?: Way[] }>("GET", "/controller")).arteries || [];
    }
    if (openLog() === "all" && !ofSome()) await refreshLog("all", fresh);
    const handed = modern && !id && !ofSome() && older(at.handed, 30000) ? (await ask<{ handedOver?: Handed[] }>("GET", "/controller")).handedOver || [] : null;
    if (modern && !id && isAdmin() && older(at.copies, 10000)) {
      let copies: Copies | null = null;
      try { copies = await ask<Copies>("GET", "/controller/copy"); } catch (e) { if (!(e instanceof Refused) || e.status !== 404) throw e; }
      if (fresh()) { state.copies = copies; at.copies = performance.now(); }
    }
    // Something was changed or asked meanwhile, and this may be from before it.
    if (!fresh()) return;
    if (handed) { state.handed = handed; at.handed = performance.now(); }
    Object.assign(state, { status, peers, networks, arteries, hosted: renew(state.hosted, nets, "id") });
    if (!keepPeers) { at.peers = performance.now(); state.peerAt = new Map(peers.map(p => [p.address, p])); }
    if (list) {
      members.set(id, list);
      // A network with nobody on it needs this first.
      if (!s.greeted.has(id)) { s.greeted.add(id); if (!list.list.some(m => m.address !== status.address)) open.add(`add-${id}`); }
    }
    if (one) links.set(id, { at: performance.now(), says: one }); else if (net && !net.askLinks) links.delete(id);
    const before = opened.get(id);
    if (list && net?.private && before) {
      const came = list.list.filter(m => m.authorized && !before.has(m.address)).map(m => m.address);
      opened.delete(id);
      if (came.length) cameIn.set(id, came);
    }
    if (ways) { state.ways = ways; at.ways = performance.now(); }
    // Before the API said it, the arteries of the node did.
    if (!modern) state.ways = all ? arteries.map(a => ({ id: a.id, seeds: a.hearts.flatMap(r => r.stableEndpoints.map(e => `${r.identity}@${e}`)) })) : null;
    state.problem = "";
    // Whatever began before the last save has not come this far.
    unsettled.clear();
    for (const slot of accepted.keys()) if (!choosing.has(slot)) s.turned.delete(slot);
    accepted.clear();
  } catch (e) { if (!fresh()) return; fail(e); }
  draw();
}

let timer: ReturnType<typeof setTimeout> | undefined;
export async function poll() {
  clearTimeout(timer);
  if (!document.hidden) await refresh();
  clearTimeout(timer);
  // Nothing is new until somebody signs in.
  if (state.problem !== "login") timer = setTimeout(poll, EVERY);
}

// ---- Doing something ----

/** Carries out what a button or form asks for: once at a time, with its error beside it. `focus` says where to go on, and null that it
 * stays where it is, also after an error. */
export async function run<T>(form: string, work: () => T | Promise<T>, done?: string | ((said: Awaited<T>) => string) | null, fields: string[] = [], focus: string | null = "") {
  if (busy.has(form)) return;
  // Somebody who has gone on meanwhile is not called back, and keeps what they have typed since.
  const sent = fields.map(f => drafts.get(f)), from = document.activeElement, stayed = () => [from, document.body, null].includes(document.activeElement);
  busy.add(form); errors.delete(form); epoch++; draw();
  try {
    const said = await work();
    fields.forEach((f, i) => { if (drafts.get(f) === sent[i]) drafts.delete(f); });
    // Another question may be open by now.
    if (state.asking === form) state.asking = "";
    for (const m of members.values()) m.mark = "";
    for (const l of logs.values()) l.at = -Infinity;
    at.users = at.copies = -Infinity;
    for (const f of fields) unsettled.add(f);
    if (done) say(typeof done === "function" ? done(said) : done);
    await refresh();
    // What was typed since then began from what was just saved.
    for (const f of fields) s.began.delete(f);
    if (focus && stayed()) state.focusNext = focus;
  } catch (e) {
    if (e instanceof Lost || e instanceof Stranger) {
      fail(e);
      errors.set(form, { line: 0, text: e instanceof Stranger ? "Your login had ended, so this was not done. Try again." : `The ${e.message !== "node" ? "console" : "node"} did not answer, so this may not have been done. Try again when it is back.` });
    } else {
      const { message, leftBehind, change, field: named } = Object.assign(new Refused(), e, { message: (e as Error).message }), m = /^line (\d+): (.*)$/s.exec(message);
      const field = named || (fields.length === 1 ? fields[0]! : "");
      const again = leftBehind ? () => { agreed = change; void run(form, work, done, fields, focus).finally(() => { agreed = ""; }); } : undefined;
      errors.set(form, { text: m ? m[2]! : again ? `${message}.` : sentence(message), line: m ? Number(m[1]) : 0, field: again ? "" : field, again });
      if (focus !== null && stayed()) state.focusNext = again ? `${form}-behind-no` : field;
    }
  }
  busy.delete(form);
  draw();
  // Who has gone on to another view does not see the field.
  const e = errors.get(form);
  if (e && !state.problem && !document.getElementById(`${form}-error`)) say(`Not done: ${clean(e.text)}`);
}

/** The last thing that somebody has chosen in each slot, and how to save it, while that goes on. */
const choosing = new Map<string, { save: () => Promise<void> }>();
/** What is being saved, by what must not be saved side by side. It stays when somebody signs out, since an answer may still be on its way. */
const lines = new Map<string, Promise<void>>();
function inTurn(line: string, work: () => Promise<void>) {
  const mine = (lines.get(line) ?? Promise.resolve()).then(work, work).finally(() => { if (lines.get(line) === mine) lines.delete(line); });
  lines.set(line, mine);
  return mine;
}
/** Saves what somebody has just ticked or chosen in `slot`, with the error at `form`. Who chooses faster than it is saved gets the last one.
 * What was saved shows until the page has asked for how things are after that, and one that is refused goes back to what is so. Whoever
 * signs out takes along what has not been sent yet. Slots that change the same list share a `line`, so that none undoes another. */
export async function choose(slot: string, want: unknown, form: string, save: () => Promise<unknown>, done: () => string, line = slot) {
  const going = choosing.get(slot), mine = going ?? { save: async () => {} }, current = () => choosing.get(slot) === mine;
  mine.save = () => run(form, async () => { await save(); if (current()) accepted.set(slot, want); }, done);
  s.turned.set(slot, want);
  choosing.set(slot, mine);
  draw();
  if (going) return;
  for (let last; mine.save !== last;) {
    await inTurn(line, async () => { if (current()) await (last = mine.save)(); });
    if (!current()) return;
  }
  choosing.delete(slot);
  if (accepted.has(slot)) s.turned.set(slot, accepted.get(slot)); else s.turned.delete(slot);
  draw();
}

/** Saves a form, unless that would replace what somebody else has saved meanwhile. `get` asks the node for what it has at this moment,
 * `learn` takes that into the page, and `work` sends the change and returns what the node has then. The page takes that in too, or a field would show what
 * was there before until the page has asked again. */
export async function sendOver<T>(form: string, get: () => Promise<T>, learn: (x: T) => void, fields: Watched<T>[], work: (now: T) => Promise<T>) {
  const now = await get();
  learn(now);
  if (overtaken(now, fields).length) throw wrong("This is not saved yet. Choose which of the two stays.", `${form}-take`);
  const said = await work(now);
  learn(said);
  return said;
}

export const learnNetwork = (n: Network) => { state.hosted = state.hosted.map(o => o.id === n.id ? n : o); };
export const learnMember = (net: string) => (m: Member) => { const all = members.get(net); if (all) all.list = all.list.map(o => o.address === m.address ? m : o); };

export const memberPath = (net: string, who: string) => `/controller/network/${net}/member/${who}`;

export function networkId(text: string, field: string) {
  const id = tidy(text);
  if (NETWORK_ID.test(id)) return id;
  if (!id) throw wrong("Type the ID of the network.", field);
  if (ADDRESS.test(id)) throw wrong("This is the address of a machine. The ID of a network has 20 characters.", field);
  if (id.length !== 20) throw wrong(`A network ID has 20 characters. This has ${id.length}.`, field);
  throw wrong("This is not a network ID. Those have digits and small letters, but no i, l, o or u.", field);
}

/** Joins a network of our own and lets this machine in, once the node has heard itself ask. */
export async function adopt(id: string) {
  const { address } = s.status();
  await ask("POST", `/network/${id}`, {});
  for (let i = 0; i < 20; i++) {
    const me = (await ask<Member[]>("GET", `/controller/network/${id}/member`)).find(m => m.address === address);
    if (me) { if (!me.authorized) await ask("POST", memberPath(id, address), { authorized: true }); return; }
    await new Promise(r => setTimeout(r, 250));
  }
}

// ---- Who is signed in ----

/** Takes in who is signed in, at the start and after a login. */
function enter(now: Session) {
  const { session } = state;
  // Somebody else does not get to see what the one before was typing.
  if (session && session.user !== now.user) forgetAll();
  else if (session && session.role !== "viewer" && now.role !== "admin" && now.role !== session.role) {
    const lost = unsaved();
    state.demoted = lost.map(id => ({ what: fullLabel(id), text: typed(id) }));
    for (const id of lost) drafts.delete(id);
    s.cells.clear(); state.asking = "";
  } else if (now.role === "admin" && state.demoted && !state.demoted.length) state.demoted = null;
  state.session = now; at.session = performance.now(); state.loginSays = "";
  if (state.problem === "login") state.problem = "";
  if (!onLoginPath()) return;
  const to = wayBack();
  if (to) location.replace(to); else goInstead(fromBefore(arrival.hash) || "/");
}

/** What a field is called, and whose it is. */
export function fullLabel(id: string) {
  const label = labels.get(id) || "Text", n = state.hosted.find(x => id.endsWith(x.id));
  if (n) return `${label}, ${nameOf(n)}`;
  const m = [...members.values()].flatMap(x => x.list).find(x => id.endsWith(x.address));
  return m && !label.includes(whoIs(m)) ? `${label}, ${whoIs(m)}` : label;
}

function forgetAll() {
  Object.assign(state, { status: null, users: null, networks: [], peers: [], arteries: [], hosted: [], peerAt: new Map(), ways: null, asking: "", demoted: null });
  for (const x of [members, drafts, s.began, labels, s.turned, accepted, s.leaving, opened, cameIn, errors, open, s.cells, s.greeted, logs, sights, s.secrets, choosing]) x.clear();
  at.peers = at.ways = at.users = -Infinity;
}

export const signIn = () => {
  if (state.waitUntil > performance.now()) return;
  void run("login", async () => {
    const user = typed("login-user", state.session ? state.session.user : "").trim(), password = typed("login-password");
    if (!user) throw wrong("Type your name.", "login-user");
    if (!password) throw wrong("Type your password.", "login-password");
    const r = await reach("/console/login", { method: "POST", body: JSON.stringify({ user, password }) });
    if (r.status === 429) {
      const wait = Number(r.headers.get("Retry-After"));
      state.waitUntil = performance.now() + Math.min(Math.max(Number.isFinite(wait) ? wait : 0, 1), 3600) * 1000;
      throw wrong("There were too many wrong passwords.", "login-password");
    }
    if (r.status === 401) throw wrong("The name or the password is wrong.", "login-password");
    if (!r.ok) throw wrong((await r.json().catch(() => ({}))).error || "The console cannot sign you in now.", "");
    drafts.delete("login-password");
    state.problem = ""; at.session = -Infinity;
  }, null, ["login-user", "login-password"], "title").then(poll);
};

export async function signOut() {
  state.asking = "";
  try { await askConsole("POST", "logout"); } catch (e) { if (!(e instanceof Stranger)) { say("The console did not answer, so you are still signed in."); return; } }
  epoch++;
  forgetAll();
  Object.assign(state, { session: null, problem: "login", loginSays: "You are signed out.", focusNext: "login-user" });
  draw();
}
