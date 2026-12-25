// The page of the console, for people who manage networks. It keeps no state of its own but what somebody is typing: every two
// seconds it asks the node, and draws again what has changed.
//
// The console has it at /console/, behind a login, and passes on at /api/ what it asks of the node. A viewer sees everything but
// cannot change it.
//
// Names, domains and messages come from other machines. They only ever become text nodes and values of fields, and
// `clean` takes out what could reorder or hide text.
"use strict";
(() => {
const EVERY = 2000;
const app = document.getElementById("app"), note = document.getElementById("note");

// ---- Drawing: a description of the page, and the least that makes the document match it ----

const h = (tag, props, ...kids) => ({ tag, props: props || {}, kids: kids.flat(Infinity).filter(k => k !== null && k !== undefined && k !== false && k !== "") });

function update(node, v) {
  // `once` gives the same description again when nothing in it is new.
  if (node.vnode === v) return;
  node.vnode = v;
  const was = node.drawn || {};
  node.drawn = v.props;
  for (const name in { ...was, ...v.props }) {
    const value = v.props[name];
    if (name === "key") node.key = value;
    else if (name.startsWith("on")) {
      if (!was[name]) node.addEventListener(name.slice(2), e => { const f = node.drawn[name]; if (f) f(e); });
    } else if (name === "value" && v.tag === "select") {
      // It can only have a value once it has its options, below.
    } else if (name === "value" || name === "checked") {
      // Setting a field to what it has would move the cursor.
      if (value !== undefined && node[name] !== value) node[name] = value;
    } else if (name === "open") {
      // The browser folds out by itself, and says so a moment later. What has not changed here is not put back before that.
      if (!was.open !== !value) node.open = !!value;
    } else if (value === undefined || value === null || value === false) node.removeAttribute(name);
    else if (was[name] !== value) node.setAttribute(name, value === true ? "" : value);
  }
  if (v.tag !== "textarea" && v.tag !== "input") patch(node, v.kids);
  if (v.tag === "select" && node.value !== v.props.value) node.value = v.props.value;
}

function patch(parent, kids) {
  const free = [...parent.childNodes];
  const nodes = kids.map(v => {
    const text = typeof v !== "object";
    const i = free.findIndex(n => text ? n.nodeType === 3 : n.nodeType === 1 && n.localName === v.tag && n.key === v.props.key);
    if (i >= 0) return free.splice(i, 1)[0];
    return text ? document.createTextNode("") : document.createElement(v.tag);
  });
  // The leftovers go first. Moving a node would take the focus out of it.
  for (const n of free) n.remove();
  let at = parent.firstChild;
  kids.forEach((v, i) => {
    const n = nodes[i];
    if (n === at) at = at.nextSibling; else parent.insertBefore(n, at);
    if (typeof v === "object") update(n, v); else if (n.data !== String(v)) n.data = String(v);
  });
}

/** What `make` describes, made again only when one of `from` is new. A long list costs little that way. */
const made = new Map();
function once(key, from, make) {
  const old = made.get(key);
  if (old && old.from.every((x, i) => x === from[i])) return old.v;
  const v = make();
  made.set(key, { from, v });
  return v;
}

const ODD = /[\u0000-\u001f\u007f-\u009f\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180f\u200b-\u200f\u2028-\u202e\u2060-\u206f\u3164\ufeff\uffa0\ufff9-\ufffb\u{e0000}-\u{e0fff}]/gu;
/** Text from another machine, fit to be shown. A text of several `lines` keeps them. */
function clean(text, most = 300, lines = false) {
  const t = String(text).replace(ODD, c => lines && (c === "\n" || c === "\t") ? c : "\ufffd");
  return t.length > most ? t.slice(0, most) + "…" : t;
}
/** The name, or nothing if it has no letter that anybody could see. */
const seen = name => name && name.replace(/[\s\p{Cc}\p{Cf}\p{DI}\u2800]/gu, "") ? name : "";
const sentence = t => t && t[0].toUpperCase() + t.slice(1) + (/[.!?]$/.test(t) ? "" : ".");
const named = text => h("bdi", {}, clean(text));
const code = text => h("code", {}, clean(text));
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

// ---- What the page knows ----

let problem = "", heard = false, epoch = 0, focusNext = "", noteTimer = 0;
let status = null, networks = [], peers = [], arteries = [], hosted = [];
let peersAt = -Infinity, peerAt = new Map(); // address -> peer
let ways = null, waysAt = -Infinity;  // how a new machine finds this controller: [{ id, seeds }], or null if unknown
let handed = [], handedAt = -Infinity; // networks that this node controlled until they were handed over
let copies = null, copiesAt = -Infinity; // who gets copies of this controller, or null from an older node
const members = new Map();            // network id -> { mark, at, list }
const links = new Map();              // network id -> { at, says }: how its members reach each other, where the network asks
const drafts = new Map();             // field id -> what was typed
const began = new Map();              // field id -> the saved text that the draft began from
const labels = new Map();             // field id -> what it is called
const turned = new Map();             // boxes that somebody has just ticked, and the node has not heard of yet
const errors = new Map();             // form id -> { text, line }
const busy = new Set(), open = new Set();
const cells = new Set();              // values that are a field now, see `inPlace`
const leaving = new Map();            // the same -> how to save it when somebody goes away
let asking = "";                      // the button that waits for a yes
const opened = new Map();             // network id -> who was in it when this page opened it to everybody
const cameIn = new Map();             // network id -> who had come in when it was closed again
const secrets = new Map();            // network id -> an invite that lets in by itself, for as long as somebody looks at it
const logs = new Map();               // a network id, "all" or "users" -> { at, list }: what was changed there
let demoted = null;                   // what an admin was typing when they became a viewer: [{ what, text }]

/** What this browser remembers of how somebody likes the page. */
const liking = {
  get(name) { try { return localStorage.getItem(`vein-${name}`) || ""; } catch { return ""; } },
  set(name, value) { try { localStorage.setItem(`vein-${name}`, value); } catch { /* Then it lasts until a reload. */ } },
};

// Who is signed in to the console, and the users an admin sees there.
let session = null, sessionAt = -Infinity, users = null, usersAt = -Infinity, loginSays = "", waitUntil = 0;

/** The token may do everything, and not only what the controller does. Older nodes have no other. */
const full = () => status !== null && status.access !== "controller";
const isAdmin = () => session !== null && session.role === "admin";
/** An admin of single networks changes those, and the console shows no others. */
const ofSome = () => session !== null && session.role === "networks";
const mayChange = () => isAdmin() || ofSome();
/** The node has descriptions, last seen, ignoring and the rest. */
const modern = () => status.apiVersion >= 1;
const HERE = "The controller";

// ---- Asking the node ----

class Lost extends Error {}
class Stranger extends Error {}

async function reach(path, options) {
  try {
    return await fetch(path, { cache: "no-store", credentials: "same-origin", redirect: "error", signal: AbortSignal.timeout(10000), ...options });
  } catch { throw new Lost(); }
}

/** Asks the console itself. Its paths are beside the page. */
const askConsole = async (method, path, body) => answerOf(await reach(path, { method, body: body === undefined ? undefined : JSON.stringify(body) }));

/** Asks the node, through the console. */
const ask = async (method, path, body) => {
  const change = method === "POST" ? `${path} ${JSON.stringify(body)}` : "";
  try { return await askConsole(method, `../api${path}`, change && change === agreed ? { ...body, leaveBehind: true } : body); } catch (e) { if (e.leftBehind) e.change = change; throw e; }
};
/** The one change that somebody wants although some members are too old for it, just as it was refused. */
let agreed = "";

async function answerOf(r) {
  if (r.status === 401) throw new Stranger();
  let answer;
  try { answer = await r.json(); } catch { throw new Lost(); }
  // The console is there, and says why it has nothing from the node.
  if ([502, 503, 504].includes(r.status)) { lostSays = String(answer.error || ""); throw new Lost("node"); }
  // Somebody may have made a viewer of this user.
  if (r.status === 403) sessionAt = -Infinity;
  if (!r.ok) throw Object.assign(new Error(answer.error || `The answer has the status ${r.status}.`), { status: r.status, leftBehind: answer.leftBehind });
  return answer;
}

/** The hosted network on the screen, if one is. */
const shownNetwork = () => { const m = /^#hosted\/([0-9a-z]{20})$/.exec(location.hash); return m ? m[1] : ""; };

function fail(e) {
  if (e instanceof Stranger) { problem = "login"; sessionAt = -Infinity; }
  else if (e instanceof Lost) problem = e.message !== "node" ? "gone" : "lost";
  else say(sentence(e.message));
}
let lostSays = "";

/** The new list, with the old objects where they say the same, so that `once` sees what is new. */
function renew(old, list, key) {
  const had = new Map(old.map(x => [x[key], x]));
  return list.map(x => { const o = had.get(x[key]); return o && textOf(o) === textOf(x) ? o : x; });
}
const texts = new WeakMap();
function textOf(x) {
  let t = texts.get(x);
  if (!t) texts.set(x, t = JSON.stringify(x));
  return t;
}
const older = (at, ms) => performance.now() - at > ms;

/** The log of changes that is open on the screen: that of a network, of all of them, or of the users of this console. */
const openLog = () => { const id = viewName() === "users" ? "users" : viewName() && viewName() !== "hosted" ? "" : shownNetwork() || "all"; return open.has(`log-${id}`) ? id : ""; };

async function refreshLog(id, fresh) {
  const had = logs.get(id);
  if (had && !older(had.at, 4000)) return;
  try {
    const list = id === "users" ? await askConsole("GET", "change") : await ask("GET", id === "all" ? "/controller/change" : `/controller/network/${id}/change`);
    if (fresh()) logs.set(id, { at: performance.now(), list });
  } catch (e) {
    // An older node has none.
    if (e.status !== 404) throw e;
    if (fresh()) logs.set(id, { at: performance.now(), list: null });
  }
}

/** What the console says for itself, which it can do without the node. */
async function refreshConsole(fresh) {
  if (older(sessionAt, 60000)) {
    const s = await askConsole("GET", "session");
    if (!fresh()) return;
    enter(s);
  }
  if (viewName() === "users" && isAdmin() && older(usersAt, 10000)) {
    const list = await askConsole("GET", "user");
    if (fresh()) { users = list; usersAt = performance.now(); }
  }
  if (openLog() === "users" && isAdmin()) {
    await refreshLog("users", fresh);
  }
}

async function refresh() {
  const started = ++epoch, fresh = () => started === epoch;
  try {
    await refreshConsole(fresh);
    if (!fresh()) return;
    const s = await ask("GET", "/status"), all = s.access !== "controller";
    // A long list of peers is asked for less often.
    const keepPeers = peers.length > 200 && !older(peersAt, 10000);
    const got = await Promise.all([ask("GET", "/controller/network"), keepPeers ? peers : ofSome() ? [] : ask("GET", "/peer"), all ? ask("GET", "/network") : [], all ? ask("GET", "/artery") : []]);
    const id = shownNetwork(), net = got[0].find(n => n.id === id);
    let list = null, found = null, one = null;
    if (net) {
      // Members report once a minute, and with a thousand of them this is long too.
      if (net.askLinks && (!links.has(id) || older(links.get(id).at, 10000))) one = (await ask("GET", `/controller/network/${id}`)).links || null;
      // A thousand members make a long answer, so ask only when something is new, or it has been a while.
      const old = members.get(id), mark = `${net.revision} ${net.totalMembers} ${net.waitingMembers} ${net.changes}`;
      if (!old || old.mark !== mark || older(old.at, old.list.length > 200 ? 10000 : 4000)) {
        const now = await ask("GET", `/controller/network/${id}/member`);
        list = { mark, at: performance.now(), list: renew(old ? old.list : [], now, "address") };
      }
      if (openLog() === id) await refreshLog(id, fresh);
      if (s.apiVersion >= 1 && !("invite" in net) && older(waysAt, 30000)) found = (await ask("GET", "/controller")).arteries || [];
    }
    if (openLog() === "all" && !ofSome()) await refreshLog("all", fresh);
    const gone = s.apiVersion >= 1 && !id && !ofSome() && older(handedAt, 30000) ? (await ask("GET", "/controller")).handedOver || [] : null;
    let kept = null;
    if (s.apiVersion >= 1 && !id && isAdmin() && !ofSome() && older(copiesAt, 10000)) {
      try { kept = await ask("GET", "/controller/copy"); } catch (e) { if (e.status !== 404) throw e; }
      if (fresh()) { copies = kept; copiesAt = performance.now(); }
    }
    // Something was changed or asked meanwhile, and this may be from before it.
    if (!fresh()) return;
    if (gone) { handed = gone; handedAt = performance.now(); }
    status = s; hosted = renew(hosted, got[0], "id"); [, peers, networks, arteries] = got;
    if (!keepPeers) { peersAt = performance.now(); peerAt = new Map(peers.map(p => [p.address, p])); }
    if (list) members.set(id, list);
    if (one) links.set(id, { at: performance.now(), says: one }); else if (net && !net.askLinks) links.delete(id);
    if (list && net.private && opened.has(id)) {
      const before = opened.get(id), came = list.list.filter(m => m.authorized && !before.has(m.address)).map(m => m.address);
      opened.delete(id);
      if (came.length) cameIn.set(id, came);
    }
    if (found) { ways = found; waysAt = performance.now(); }
    // Before the API said it, the arteries of the node did.
    if (!(s.apiVersion >= 1)) ways = all ? arteries.map(a => ({ id: a.id, seeds: a.hearts.flatMap(r => r.stableEndpoints.map(e => `${r.identity}@${e}`)) })) : null;
    problem = ""; heard = true;
    // Whatever began before the last save has not come this far.
    unsettled.clear();
  } catch (e) { if (!fresh()) return; fail(e); }
  draw();
}

/** Goes to another view, and comes back when it is there. */
const go = hash => new Promise(there => {
  if (location.hash === hash) { there(); return; }
  addEventListener("hashchange", there, { once: true });
  location.hash = hash;
});

let timer = 0;
async function poll() {
  clearTimeout(timer);
  if (!document.hidden) await refresh();
  clearTimeout(timer);
  // Nothing is new until somebody signs in.
  if (problem !== "login") timer = setTimeout(poll, EVERY);
}

/** Carries out what a button or form asks for: once at a time, with its error beside it. `focus` says where to go on, and
 * null that it stays where it is, also after an error. */
async function run(form, work, done, fields = [], focus = "") {
  if (busy.has(form)) return;
  // Somebody who has gone on meanwhile is not called back, and keeps what they have typed since.
  const sent = fields.map(f => drafts.get(f)), from = document.activeElement, stayed = () => [from, document.body, null].includes(document.activeElement);
  busy.add(form); errors.delete(form); epoch++; draw();
  try {
    const said = await work();
    fields.forEach((f, i) => { if (drafts.get(f) === sent[i]) drafts.delete(f); });
    // Another question may be open by now.
    if (asking === form) asking = "";
    for (const m of members.values()) m.mark = "";
    for (const l of logs.values()) l.at = -Infinity;
    usersAt = copiesAt = -Infinity;
    for (const f of fields) unsettled.add(f);
    if (done) say(typeof done === "function" ? done(said) : done);
    await refresh();
    // What was typed since then began from what was just saved.
    for (const f of fields) began.delete(f);
    if (focus && stayed()) focusNext = focus;
  } catch (e) {
    if (e instanceof Lost || e instanceof Stranger) {
      fail(e);
      errors.set(form, { text: e instanceof Stranger ? "Your login had ended, so this was not done. Try again." : `The ${e.message !== "node" ? "console" : "node"} did not answer, so this may not have been done. Try again when it is back.` });
    } else {
      const m = /^line (\d+): (.*)$/s.exec(e.message);
      const field = e.field || (fields.length === 1 ? fields[0] : "");
      const again = e.leftBehind && (() => { agreed = e.change; run(form, work, done, fields, focus).finally(() => { agreed = ""; }); });
      errors.set(form, { text: m ? m[2] : again ? `${e.message}.` : sentence(e.message), line: m ? Number(m[1]) : 0, field: again ? "" : field, again });
      if (focus !== null && stayed()) focusNext = again ? `${form}-behind-no` : field;
    }
  }
  busy.delete(form);
  draw();
  // Who has gone on to another view does not see the field.
  const e = errors.get(form);
  if (e && !problem && !document.getElementById(`${form}-error`)) say(`Not done: ${clean(e.text)}`);
}

/** An error the page finds by itself, at the field that has it. */
function wrong(text, field) { const e = new Error(text); e.field = field; return e; }

function say(text) {
  note.textContent = text;
  clearTimeout(noteTimer);
  noteTimer = setTimeout(() => { note.textContent = ""; }, 7000);
}

// ---- Parts ----

const typed = (id, saved = "") => drafts.has(id) ? drafts.get(id) : saved;
/** Fields that were saved, until the page has asked for how things are after that. Another question may overtake the one of the save. */
const unsettled = new Set();
const unsure = (form, id) => busy.has(form) || unsettled.has(id);
const keep = (id, saved, form = "") => e => {
  if (!drafts.has(id) || !began.has(id)) began.set(id, saved);
  // `saved` may still be what was there before, and then this is news. `field` sorts that out as soon as it is known.
  if (e.target.value === saved && !unsure(form, id)) drafts.delete(id); else drafts.set(id, e.target.value);
  draw();
};

/** What nobody would miss: searches, choices, and passwords, which are not kept anywhere. */
const LOOSE = /^(ticket-many-|find-|login-|sure-|own-|pass-|rights-|user-password$|user-role$|user-nets$|new-self$|new-start$)/;
const unsaved = () => [...drafts.keys()].filter(id => !LOOSE.test(id));
const losing = () => unsaved().length > 0 || (demoted !== null && demoted.length > 0);

/** Those of `fields` that somebody else has changed since a draft of them was begun. `x` is what the node has now, and
 * `of` takes the text of the field out of it. */
const overtaken = (x, fields) => fields.filter(f => drafts.has(f.id) && began.has(f.id) && ![drafts.get(f.id), began.get(f.id)].includes(f.of(x)));

/** Saves a form, unless that would replace what somebody else has saved meanwhile. `get` asks the node for what it has at
 * this moment, `learn` takes that into the page, and `work` sends the change. */
async function sendOver(form, get, learn, fields, work) {
  const now = await get();
  learn(now);
  if (overtaken(now, fields).length) throw wrong("This is not saved yet. Choose which of the two stays.", `${form}-take`);
  return work(now);
}

/** Shows what somebody else has saved while a draft was open, and asks which one stays. */
function meanwhile(form, x, fields, send) {
  const list = overtaken(x, fields);
  if (!list.length) return null;
  const take = () => { for (const f of list) drafts.delete(f.id); errors.delete(form); focusNext = list[0].id; draw(); };
  const mine = () => { for (const f of list) began.set(f.id, f.of(x)); send(); };
  return h("div", { key: "meanwhile", class: "notice meanwhile", role: "group", "aria-label": "Changed by somebody else" },
    h("p", { role: "status" }, h("strong", {}, "Somebody else has changed this while you were typing. "), "Yours is above, and not saved. The node has this now:"),
    list.map(f => h("div", { key: f.id, class: "stack" }, fields.length > 1 && h("p", { class: "soft" }, f.label), f.of(x) ? h("pre", { tabindex: "0", "aria-label": `${f.label}, as the node has it now` }, clean(f.of(x), 1e5, true)) : h("p", {}, "Nothing"))),
    h("div", { class: "row" }, button("Take the new one", take, { id: `${form}-take` }), button("Replace it with mine", mine, { id: `${form}-mine`, class: "danger", busy: busy.has(form) })));
}

const learnNetwork = n => { hosted = hosted.map(o => o.id === n.id ? n : o); };
const learnMember = net => m => { const all = members.get(net); if (all) all.list = all.list.map(o => o.address === m.address ? m : o); };

function errorLine(form) {
  const e = errors.get(form);
  if (e?.again) return h("div", { key: `${form}-error`, class: "ask stack", id: `${form}-error`, role: "group", "aria-label": "Members that are too old" },
    h("p", { role: "alert" }, clean(e.text)),
    h("div", { class: "row" }, button("Leave them behind", e.again, { id: `${form}-behind`, class: "danger" }), button("Cancel", () => { errors.delete(form); draw(); }, { id: `${form}-behind-no` })));
  return e && h("p", { key: `${form}-error`, class: "error", id: `${form}-error`, role: "alert" }, e.line ? `Line ${e.line}: ` : "", clean(e.text));
}

function field(form, id, label, o = {}) {
  const saved = o.saved || "", e = errors.get(form);
  const about = [o.hint && `${id}-hint`, e && `${form}-error`].filter(Boolean).join(" ");
  labels.set(id, label);
  if (!unsure(form, id) && drafts.get(id) === saved) drafts.delete(id);
  const both = { id, value: typed(id, saved), "aria-describedby": about, "aria-invalid": e && e.field === id ? "true" : undefined, oninput: keep(id, saved, form) };
  return h("div", { key: id, class: o.wide ? "field wide" : o.narrow ? "field narrow" : "field" },
    h("label", { for: id }, label),
    o.lines ? h("textarea", { ...both, autocomplete: "off", rows: String(Math.min(Math.max(both.value.split("\n").reduce((n, line) => n + Math.max(1, Math.ceil(line.length / 40)), 0), 2), 8)) }) : h("input", {
      ...both, type: o.secret ? "password" : o.day ? "date" : "text", class: o.mono && "mono", placeholder: o.example, list: o.list, autocomplete: o.fill || "off", inputmode: o.digits && "numeric", spellcheck: "false", autocapitalize: "off",
    }),
    o.hint && h("p", { class: "hint", id: `${id}-hint` }, o.hint));
}

const button = (label, press, o = {}) => h("button", {
  key: o.id || label, id: o.id, type: "button", class: o.class, "aria-label": o.about ? `${label} ${o.about}` : undefined, "aria-disabled": o.busy ? "true" : undefined, "aria-expanded": o.expanded === undefined ? undefined : String(o.expanded), onclick: press,
}, label);
// Where there are many forms, only one with something to send stands out.
const submit = (form, label, while_, ready = true) => h("button", { key: "submit", type: "submit", class: ready ? "main" : undefined, "aria-disabled": busy.has(form) ? "true" : undefined }, busy.has(form) ? while_ : label);
const form = (id, send, ...kids) => h("form", { key: id, id: `${id}-form`, novalidate: true, onsubmit: e => { e.preventDefault(); send(); } }, kids, errorLine(id));

/** A button that asks once more, and its question, which goes below the row of the button. So nothing in that row moves. */
function careful(id, label, why, yes, doing, act, about, o = {}) {
  const on = asking === id;
  return [button(label, () => { if (on) asking = ""; else { asking = id; focusNext = `${id}-no`; } errors.delete(id); draw(); }, { ...o, id, about, expanded: on }),
    on ? question(id, label, why, yes, doing, act) : errorLine(id)];
}

/** `why` says what will happen. */
function question(id, label, why, yes, doing, act) {
  const stop = () => { asking = ""; errors.delete(id); focusNext = id; draw(); };
  return h("div", { key: `${id}-ask`, class: "ask stack", role: "group", "aria-label": label, onkeydown: e => { if (e.key === "Escape") stop(); } },
    h("p", {}, why),
    h("div", { class: "row" }, button(busy.has(id) ? doing : yes, act, { id: `${id}-yes`, class: "danger", busy: busy.has(id) }), button("Cancel", stop, { id: `${id}-no` })),
    errorLine(id));
}

/** The question or error of a row in a table, in a row of its own below it. */
const belowRow = (id, columns, ...parts) => parts.some(Boolean) && h("tr", { key: `${id}-below`, class: "below", role: "row" }, h("td", { colspan: String(columns), role: "cell" }, parts));

/** A box that saves itself. Of a `group` only one is on, and `ask` stops for a question before anything is saved. `not`
 * says that this time there is nothing to save. */
function tick(id, label, hint, on, save, done, o = {}) {
  const slot = o.group || id, now = turned.has(slot) ? turned.get(slot) === (o.group ? id : true) : on;
  return h("div", { key: id, class: "tick" },
    h("input", { type: o.group ? "radio" : "checkbox", id, name: o.group, checked: now, "aria-describedby": hint ? `${id}-hint` : undefined, onchange: e => {
      if (o.ask) { asking = id; errors.delete(id); focusNext = `${id}-no`; draw(); return; }
      if (o.not?.()) { draw(); return; }
      const want = e.target.checked;
      turned.set(slot, o.group ? id : want);
      run(id, () => save(want), () => done(want)).then(() => { turned.delete(slot); draw(); });
    } }),
    h("label", { for: id }, label),
    hint && h("p", { class: "hint", id: `${id}-hint` }, hint),
    asking !== id && errors.has(id) && h("div", { class: "hint" }, errorLine(id)));
}

function copy(text, what, id = `copy-${what.replace(/\W/g, "-")}-${text.slice(0, 24)}`) {
  return button("Copy", async () => {
    try { await putOnClipboard(text); say(`Copied the ${what}.`); }
    catch { say(`This browser does not let the page copy. The ${what} is ${text}`); }
  }, { id, class: "small", about: `the ${what}` });
}

/** Over plain HTTP from another machine a browser has only the old way. */
async function putOnClipboard(text) {
  if (navigator.clipboard) return navigator.clipboard.writeText(text);
  const area = document.createElement("textarea"), back = document.activeElement;
  area.value = text; area.className = "unseen";
  document.body.append(area);
  area.select();
  const done = document.execCommand("copy");
  area.remove();
  if (back) back.focus();
  if (!done) throw new Error();
}
const copied = (text, what) => h("span", { key: text, class: "row" }, code(text), copy(text, what));

const BRAND = () => h("p", { class: "brand" }, h("img", { src: "mark.svg", alt: "Vein" }));
const state = (kind, word) => h("span", { class: `state ${kind}` }, word);
/** One that holds only as long as somebody answers. */
const live = (kind, word) => problem ? state("off", "Not known now") : state(kind, word);
const fact = (name, ...value) => [h("dt", { key: `${name}-name` }, name), h("dd", { key: name }, value)];

function since(ms) {
  const s = Math.max(0, Math.round(((status ? status.clock : Date.now()) - ms) / 1000));
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return `${plural(Math.floor(s / 86400), "day", "days")} ago`;
}

/** The same, with the whole date for who points at it. */
function when(ms) {
  if (!(ms > 0 && ms < 8e15)) return "–";
  const d = new Date(ms);
  return h("time", { datetime: d.toISOString(), title: d.toLocaleString() }, since(ms));
}

function amount(bytes) {
  const units = ["B", "kB", "MB", "GB", "TB"];
  let i = 0;
  while (bytes >= 1000 && i < units.length - 1) { bytes /= 1000; i++; }
  return `${i && bytes < 10 ? bytes.toFixed(1) : Math.round(bytes)} ${units[i]}`;
}

const delay = p => p.latency < 0 ? "–" : `${p.latency < 10 ? p.latency.toFixed(1) : Math.round(p.latency)} ms`;

function pathOf(p, more) {
  if (!p.online) return live("out", "Not reachable now");
  if (p.paths.length) return h("div", { class: "stack" }, h("span", {}, live("good", p.paths[0].tcp ? "Direct, over TCP" : "Direct"), more), h("code", { class: "soft" }, p.paths[0].address));
  return p.relayed ? h("span", {}, live("wait", "Through a heart"), more) : live("off", "No path yet");
}

/** What is not as it should be with the second key exchange, or nothing. A path that is safe says nothing about it. */
function quantumOf(p) {
  if (p.quantumSafe === "waiting") return h("span", { class: "soft" }, "Waits for a second key, against quantum computers");
  if (p.quantumSafe === "no") return h("span", { class: "soft" }, "Older Vein: not safe from later quantum computers");
  if (p.quantumSafe === "lost") return live("out", "Went back to an older Vein: no longer safe from later quantum computers");
  return false;
}

const table = (label, head, rows, kind) => h("table", { role: "table", "aria-label": label, class: kind },
  h("thead", { role: "rowgroup" }, h("tr", { role: "row" }, head.map(t => t.tag ? t : h("th", { scope: "col", role: "columnheader" }, t || h("span", { class: "unseen" }, "Actions"))))),
  h("tbody", { role: "rowgroup" }, rows));
const cell = (label, ...kids) => h("td", { role: "cell", "data-label": label || undefined }, label ? h("div", {}, kids) : kids);

// ---- Networks this machine has joined ----

const NETWORK_ID = /^[0-9a-hjkmnp-tv-z]{20}$/, ADDRESS = /^[0-9a-hjkmnp-tv-z]{16}$/;
const tidy = text => text.trim().toLowerCase();

function networkId(text, at) {
  const id = tidy(text);
  if (NETWORK_ID.test(id)) return id;
  if (!id) throw wrong("Type the ID of the network.", at);
  if (ADDRESS.test(id)) throw wrong("This is the address of a machine. The ID of a network has 20 characters.", at);
  if (id.length !== 20) throw wrong(`A network ID has 20 characters. This has ${id.length}.`, at);
  throw wrong("This is not a network ID. They have digits and small letters, but no i, l, o or u.", at);
}

const labelOf = n => seen(n.name) ? named(n.name) : n.name ? n.id : "Network without a name yet";
const nameOf = n => seen(n.name) ? clean(n.name) : n.id;

function networkState(n) {
  switch (n.status) {
    case "OK": return n.portError ? live("wait", "Connected, with a problem") : live("good", "Connected");
    case "AUTHORIZATION_PENDING": return live("wait", "Waiting for approval");
    case "ACCESS_DENIED": return live("bad", "Refused");
    case "REQUESTING_CONFIGURATION": return live("wait", "Looking for the network");
    case "ENDED": return live("bad", "The time here is over");
    case "VEIN_TOO_OLD": return live("bad", "Needs a newer Vein");
    case "OUT_OF_TOUCH": return live("bad", "Off, out of touch");
    case "PORT_STARTING": return live("wait", "Setting up the interface");
    case "PORT_ERROR": return live("bad", "No interface");
    default: return live("off", clean(n.status));
  }
}

function networkHelp(n) {
  const own = hosted.find(x => x.id === n.id);
  if (n.status === "AUTHORIZATION_PENDING" && own && mayChange()) return h("div", { class: "notice" },
    h("p", {}, "You run this network from this machine, so you can let it in."),
    h("div", { class: "row" }, button("Let this machine in", () => run(`own-${n.id}`, () => ask("POST", memberPath(n.id, status.address), { authorized: true }), "This machine is on the network."), { class: "main", busy: busy.has(`own-${n.id}`) })), errorLine(`own-${n.id}`));
  if (n.status === "AUTHORIZATION_PENDING") return h("div", { class: "notice" },
    h("p", {}, "Whoever runs this network has to let this machine in. Send them its address:"), copied(status.address, "address of this machine"));
  if (n.status === "ACCESS_DENIED") return h("p", { class: "notice bad" }, "The network does not take this machine. Ask whoever runs it to check that the network is not full, and that no other machine has a copy of this one's identity file.");
  if (n.status === "REQUESTING_CONFIGURATION") return h("p", { class: "notice" }, status.online
    ? "The machine that runs this network has not answered yet. Check the ID, and that this machine is on and connected. The page changes by itself when it answers."
    : "This machine has no connection to a heart, so it cannot find the network. See the problem at the top.");
  if (n.status === "ENDED") return h("p", { class: "notice bad" }, "This machine had an end date in this network, and that has come. Ask whoever runs the network for a later one.");
  if (n.status === "VEIN_TOO_OLD") return h("p", { class: "notice bad" }, "This network has a setting that the Vein on this machine is too old for, so it is off here. Update Vein, and it comes back by itself.");
  if (n.status === "OUT_OF_TOUCH") return h("p", { class: "notice bad" }, "This machine has heard from nobody on this network for longer than the network allows, so it is off here. It comes back by itself when the controller answers, or another member that has news. If it does not, check the date and time of this machine.");
  if (n.portError) return h("p", { class: n.status === "PORT_ERROR" ? "notice bad" : "notice" }, clean(sentence(n.portError)));
  return null;
}

function permissions(n) {
  const allow = (setting, label, hint) => tick(`${setting}-${n.id}`, label, hint, n[setting], on => ask("POST", `/network/${n.id}`, { [setting]: on }), on => on ? "Allowed." : "No longer allowed.");
  const now = [n.allowManaged && "addresses", n.allowGlobal && "public ranges", n.allowDefault && "all internet traffic", n.allowDNS && "names"].filter(Boolean);
  const id = `may-${n.id}`;
  return h("details", { key: "may", open: open.has(id), ontoggle: e => { if (e.target.open) open.add(id); else open.delete(id); } },
    h("summary", {}, "What it may do to this machine: ", now.length ? now.join(", ") : "nothing"),
    h("fieldset", { class: "ticks" }, h("legend", { class: "unseen" }, "What the network may do to this machine"),
      allow("allowManaged", "Set an address and routes in private ranges", "Without this, this machine has no IPv4 address on the network."),
      allow("allowGlobal", "Also use ranges on the public internet", "Whoever runs the network could then draw in traffic for public addresses they pick. Allow it only if you trust them with that."),
      allow("allowDefault", "Send all internet traffic through the network", n.routes.some(r => r.target.endsWith("/0")) || !n.allowDefault
        ? "Works if the network has a way out. The machine there sees where your traffic goes." : "The network has no way out now, so your traffic goes where it went before."),
      allow("allowDNS", "Look up names of the network", n.dns.domain
        ? ["Names that end in ", named(n.dns.domain), n.dns.builtIn ? " then lead to the machines on the network. This machine answers for them itself." : [" are then looked up at ", n.dns.servers.join(", "), "."]] : "The network has no names now.")));
}

function joinedItem(n) {
  const leave = `leave-${n.id}`, [press, asks] = careful(leave, "Leave", `This machine loses its connection to ${nameOf(n)}. To come back you need the network ID.`, "Leave the network", "Leaving…",
    () => run(leave, () => ask("DELETE", `/network/${n.id}`), `Left ${nameOf(n)}.`, [], "join-id"), nameOf(n));
  return h("li", { key: n.id },
    h("div", { class: "row apart" }, h("div", { class: "stack" }, h("h2", { class: "name" }, labelOf(n)), networkState(n))),
    networkHelp(n),
    h("dl", { class: "facts" },
      fact("Network ID", copied(n.id, "network ID")),
      n.assignedAddresses.length > 0 && fact(n.assignedAddresses.length === 1 ? "Address here" : "Addresses here", h("div", { class: "stack" }, n.assignedAddresses.map(a => copied(a.split("/")[0], "IP address")))),
      n.portDeviceName && n.status === "OK" && fact("Interface", code(n.portDeviceName)),
      n.members > 0 && fact("Members", String(n.members)),
      n.routes.length > 0 && fact("Routes used", h("div", { class: "stack" }, n.routes.map(r => h("span", {}, code(r.target), r.via ? [" through ", code(r.via)] : " on the network")))),
      n.askLinks && fact("Connections", `The network asks its members whom they talk to and how. This machine ${n.tellsLinks ? "tells it" : "does not tell it"}`)),
    mayChange() && permissions(n),
    mayChange() && [h("div", { class: "row" }, press), asks]);
}

function networksView() {
  return [
    h("div", { class: "head" }, h("h1", { id: "title", tabindex: "-1" }, "Networks"), h("p", { class: "soft" }, "Networks the controller has joined itself. Machines on the same network reach each other wherever they are.")),
    mayChange() && form("join", () => run("join", async () => { const id = networkId(typed("join-id"), "join-id"); await ask("POST", `/network/${id}`, {}); return id; }, () => "Joined. The network appears below.", ["join-id"], "join-id"),
      h("div", { class: "fields" }, field("join", "join-id", "Join a network by its ID", { mono: true, wide: true, hint: "20 characters. You get it from whoever runs the network." })),
      submit("join", "Join", "Joining…")),
    networks.length ? h("section", {}, h("h2", { class: "unseen" }, "Joined networks"), h("ul", { class: "items" }, networks.map(joinedItem)))
      : h("div", { class: "blank" }, h("h2", {}, "This machine is not on a network yet"),
        h("p", {}, "If somebody gave you a network ID, type it above. To connect machines of your own, make a network first, then join it from each of them."),
        h("a", { href: "#hosted" }, "Make a network")),
  ];
}

// ---- Networks this node controls ----

const memberPath = (net, who) => `/controller/network/${net}/member/${who}`;

/** The addresses that `10.1.2.0/24` stands for, or null. */
function cidr(text) {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})\/(\d{1,2})$/.exec(String(text).trim());
  if (!m || m.slice(1, 5).some(x => x > 255) || m[5] > 32) return null;
  const size = 2 ** (32 - m[5]), at = m.slice(1, 5).reduce((n, x) => n * 256 + Number(x), 0);
  return { at: at - at % size, size };
}
const overlap = (a, b) => a !== null && b !== null && a.at < b.at + b.size && b.at < a.at + a.size;

/** Networks other than `id` whose range has addresses of this one. A machine on both could reach only one of them. */
function sharing(range, id = "") {
  const mine = cidr(range);
  return mine === null ? [] : [...hosted.filter(n => n.id !== id && overlap(mine, cidr(n.subnet))),
    ...networks.filter(n => n.id !== id && !hosted.some(x => x.id === n.id) && n.assignedAddresses.some(a => overlap(mine, cidr(a))))];
}
const listed = nets => nets.slice(0, 3).map((n, i) => [i > 0 && ", ", "“", labelOf(n), "”"]);

let proposal = "";
/** A private range that nothing we know of uses. */
function freeRange() {
  const taken = r => sharing(r).length > 0 || hosted.some(n => n.routes.some(x => !x.target.endsWith("/0") && overlap(cidr(r), cidr(x.target))));
  for (let i = 0; !proposal || (i < 500 && taken(proposal)); i++) {
    const [a, b] = crypto.getRandomValues(new Uint8Array(2));
    proposal = `10.${a}.${b}.0/24`;
  }
  return proposal;
}

/** Joins a network of our own and lets this machine in, once the node has heard itself ask. */
async function adopt(id) {
  await ask("POST", `/network/${id}`, {});
  for (let i = 0; i < 20; i++) {
    const me = (await ask("GET", `/controller/network/${id}/member`)).find(m => m.address === status.address);
    if (me) { if (!me.authorized) await ask("POST", memberPath(id, status.address), { authorized: true }); return; }
    await new Promise(r => setTimeout(r, 250));
  }
}

function createForm() {
  const with_ = drafts.has("new-self") ? drafts.get("new-self") : true, closed = drafts.get("new-start") === "closed", range = freeRange(), clash = sharing(typed("new-range", range));
  return form("new", () => run("new", async () => {
    const name = typed("new-name").trim(), about = typed("new-about").trim();
    if (!name) throw wrong("Give the network a name.", "new-name");
    const made = await ask("POST", "/controller/network", { name, subnet: typed("new-range", range).trim(), private: true, ...about && { description: about }, ...closed && { rules: ["drop"] } });
    if (full() && with_) await adopt(made.id);
    await go(`#hosted/${made.id}`);
  }, "The network is there. Give its invite to the machines that should join.", ["new-name", "new-about", "new-range", "new-self", "new-start"], "title"),
    h("div", { class: "fields" },
      field("new", "new-name", "Name", { example: "home", hint: "Members see it." }),
      field("new", "new-range", "IPv4 range", { mono: true, saved: range, hint: "Members get their addresses from it. Pick one that no network around you uses." }),
      modern() && field("new", "new-about", "Description", { lines: true, hint: "Only you see it. You can leave it empty." })),
    clash.length > 0 && h("p", { key: "clash", class: "notice", role: "status" }, "This range overlaps with that of ", listed(clash), ". A machine that is on both can reach only one of them there."),
    full() && h("div", { key: "self", class: "tick" }, h("input", { type: "checkbox", id: "new-self", checked: with_, onchange: e => { drafts.set("new-self", e.target.checked); draw(); } }), h("label", { for: "new-self" }, "Put the controller on it too")),
    modern() && startPart("new-start", "Who reaches whom", closed, on => { if (on) drafts.set("new-start", "closed"); else drafts.delete("new-start"); draw(); }),
    submit("new", "Make the network", "Making it…"));
}

function hostedView() {
  const word = tidy(typed("find-net")), collate = names.compare;
  const list = hosted.filter(n => !word || `${n.name} ${n.id} ${n.subnet} ${n.description || ""}`.toLowerCase().includes(word)).sort((a, b) => collate(a.name, b.name));
  return [
    h("div", { class: "head" }, h("h1", { id: "title", tabindex: "-1" }, "Networks"),
      h("p", { class: "soft" }, ofSome() ? "The networks that you manage. There may be others here, which you do not see." : "The networks of this controller. It decides who is on them. While it is off they keep working, but nobody can be let in or put out.")),
    hosted.length > 10 && h("div", { class: "fields" }, field("find", "find-net", "Find a network", { hint: `${list.length} of ${hosted.length} match.` })),
    list.length > 0 && h("div", { key: "nets", class: "sized" }, table("Networks", ["Name", "Network ID", "Range", "Members", "Who gets in"], list.map(n => h("tr", { key: n.id, role: "row" },
      cell("", h("div", { class: "stack" }, h("a", { href: `#hosted/${n.id}` }, labelOf(n)), n.description && h("p", { class: "note soft" }, clean(n.description, 500, true)))),
      cell("Network ID", copied(n.id, "network ID")), cell("Range", code(n.subnet), sharing(n.subnet, n.id).length > 0 && h("p", { class: "clash" }, "Overlaps with another")),
      cell("Members", h("span", { class: "row num" }, `${n.authorizedMembers} in`, n.waitingMembers > 0 && h("span", { class: "count new" }, `${n.waitingMembers} waiting`))),
      cell("Who gets in", getsIn(n)))), "nets")),
    !hosted.length && h("div", { class: "blank" }, h("h2", {}, "No networks yet"),
      h("p", {}, ofSome() ? "An admin chooses the networks that you manage." : mayChange() ? "Make one below. It gets an invite that you give to other machines. Each of them asks to join, and you let it in here." : "An admin can make one here.")),
    handed.length > 0 && h("section", { key: "handed" }, h("h2", {}, "Handed over"),
      h("p", {}, "Another node controls these now. This one leads on whoever still asks here, so keep it running until all members have followed. The page of the new controller says who has not."),
      table("Handed over", ["Name", "Network ID", "Controller"], handed.map(n => h("tr", { key: n.id, role: "row" },
        cell("", labelOf(n)), cell("Network ID", copied(n.id, "network ID")), cell("Controller", copied(n.controller, "address of the controller"))))),
    ),
    isAdmin() && h("section", {}, h("h2", {}, "Make a network"), createForm()),
    copiesPart(),
    !ofSome() && logPart("all", "Changes", "Who changed what in all networks, also in those that are deleted."),
  ];
}

// ---- The members of a network ----

const names = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });
const whoIs = m => seen(m.name) ? clean(m.name) : m.address;
const isWaiting = m => !m.authorized && !m.ignored && !m.ipAssignments.length;
const isAway = m => !m.authorized && !isWaiting(m);

/** What a machine says about itself, or nothing. Anybody can say anything, so this never stands where the name does. */
function says(m) {
  const name = seen(m.claimedName), runs = [seen(m.claimedSystem), seen(m.claimedVersion) && `Vein ${m.claimedVersion}`].filter(Boolean).map(x => clean(x)).join(", ");
  if (!name) return runs && ["Says it runs ", h("bdi", {}, runs)];
  return ["Says it is ", named(name), runs && [" (", h("bdi", {}, runs), ")"]];
}

const isOver = m => m.until > 0 && m.until <= status.clock;
/** An end date in words, with the time if it is not the end of a day. */
const untilWords = ms => endOf(dayOf(ms)) === ms ? inWords(ms) : new Date(ms).toLocaleString(undefined, { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" });

/** What the network uses that the Vein of a machine is too old for, or nothing. */
const oldFor = m => m.tooOldFor?.length > 0 && `Its Vein is too old for ${m.tooOldFor.map(x => clean(x)).join(" and ")}. ${m.cutOff ? "The network is off there until somebody updates it" : "It cannot reach the members who have that until somebody updates it"}.`;
/** For one that says it has an older version than others. The words are also what finds it. */
const agedText = m => `Vein ${m.claimedVersion}, older than others`;

/** Lets it in. One without a name gets the one that the person saw it say, unless somebody has named it meanwhile, or another member
 * has that name. */
async function letIn(path, m, more) {
  const claim = !seen(m.name) && seen(m.claimedName), free = claim && !seen((await ask("GET", path)).name), bare = { authorized: true, ...more };
  if (!free) return ask("POST", path, bare);
  try { return await ask("POST", path, { ...bare, name: claim }); } catch (e) { if (e.status !== 409 || e.leftBehind) throw e; return ask("POST", path, bare); }
}

/** Two machines take turns with one key, as when a disk was copied. */
const isTwice = m => Array.isArray(m.usedTwice) && m.usedTwice.length === 2;
const twicePlace = at => at ? code(at) : "behind a heart";

/** How a member is doing: a word for it, where it is, and when it was last heard from. */
function howIs(m) {
  const p = peerAt.get(m.address), up = p && p.online, last = Math.max(m.lastSeen || 0, (p && p.lastReceive) || 0);
  const at = (up && p.paths.length && p.paths[0].address) || m.physicalAddress || "";
  if (problem) return { kind: "off", word: m.expected ? "Not here yet" : "Not known now", more: "", at, rank: m.address === status.address ? 3e15 : up || m.online ? 2e15 : last };
  if (m.address === status.address) return { kind: "good", word: HERE, more: "", at: "", rank: 3e15 };
  if (m.notFollowed) return { kind: "wait", word: "Has not followed yet", more: "", at, rank: last };
  if (m.authorized && m.cutOff) return { kind: "bad", word: "Its Vein is too old", more: "", at, rank: up || m.online ? 2e15 : last };
  if (isTwice(m)) return { kind: "out", word: "Two machines have its key", more: "", at, rank: 2e15 };
  if (up && p.paths.length) return { kind: "good", word: p.paths[0].tcp ? "Direct, over TCP" : "Direct", more: "", at, rank: 2e15 };
  if (up && p.relayed) return { kind: "wait", word: "Through a heart", more: "", at, rank: 2e15 };
  if (m.online || up) return { kind: "good", word: "Online", more: "", at, rank: 2e15 };
  if (m.expected) return { kind: "off", word: "Not here yet", more: "", at, rank: 0 };
  return { kind: "out", word: "Offline", more: last > 0 ? since(last) : "lastSeen" in m ? "never seen" : "", at, rank: last };
}

/** A value that becomes a field where it stands. Enter saves it, and so does leaving the field. Escape puts it back. `now`
 * asks the node for the value of this moment. */
function inPlace(id, what, saved, shown, o, now, save) {
  const e = errors.get(id);
  if (!cells.has(id)) return h("button", {
    key: "show", id: `${id}-show`, type: "button", class: o.mono ? "place mono" : "place", "aria-label": `${shown || o.none}, change ${what}`,
    onclick: () => { cells.add(id); errors.delete(id); focusNext = id; draw(); },
  }, shown ? h("bdi", {}, shown) : h("span", { class: "soft" }, o.none));
  const end = back => { cells.delete(id); drafts.delete(id); errors.delete(id); if (back) focusNext = `${id}-show`; draw(); };
  const send = byKey => {
    const want = typed(id, saved).trim();
    if (busy.has(id)) return;
    if (want === saved) { end(byKey); return; }
    // Who left the field is somewhere else by now, and stays there.
    run(id, async () => {
      const at = await now();
      if (began.has(id) && ![began.get(id), want].includes(at)) throw wrong(`Somebody else has changed it to “${clean(at) || "nothing"}”. Yours is not saved.`, `${id}-take`);
      if (at !== want) await save(want);
      cells.delete(id);
    }, "Saved.", [id], byKey ? `${id}-show` : null);
  };
  leaving.set(id, () => send(false)); labels.set(id, sentence(what).slice(0, -1));
  const newer = overtaken(saved, [{ id, of: x => x }]).length > 0;
  return h("div", { key: "field", class: "stack", id: `${id}-place` },
    h("label", { for: id, class: "unseen" }, labels.get(id)),
    h("input", {
      id, type: "text", class: o.mono ? "place mono" : "place", value: typed(id, saved), autocomplete: "off", spellcheck: "false", autocapitalize: "off", "aria-busy": busy.has(id) ? "true" : undefined,
      "aria-describedby": e && `${id}-error`, "aria-invalid": e ? "true" : undefined, oninput: keep(id, saved, id),
      onkeydown: k => { if (k.key === "Enter" && !k.isComposing) { k.preventDefault(); send(true); } else if (k.key === "Escape") { k.preventDefault(); end(true); } },
      // Another window or our own drawing can take the focus too.
      onblur: k => { if (!drawing && document.hasFocus() && cells.has(id) && !document.getElementById(`${id}-place`)?.contains(k.relatedTarget)) send(false); },
    }), newer && !e && h("p", { class: "hint", role: "status" }, "Somebody else has changed it to “", h("bdi", {}, clean(saved) || "nothing"), "”. Yours is not saved."), errorLine(id),
    newer && h("div", { class: "row" }, button("Take the new one", () => end(true), { id: `${id}-take`, class: "small" }), button("Replace it", () => { began.set(id, saved); send(true); }, { id: `${id}-mine`, class: "small" })));
}

/** This open network has filled up quickly, and asks for approval by itself until somebody has looked. */
const isHolding = n => !n.private && n.approvalSince > 0;
/** Whoever is new waits. */
const asksFirst = n => n.private || isHolding(n);
const getsIn = n => n.private ? "By approval" : isHolding(n) ? "By approval for now" : "Anyone with the ID";

function rushPart(n, list) {
  if (!isHolding(n)) return null;
  const id = `over-${n.id}`, newest = `newest-${n.id}`, wait = n.waitingMembers;
  const [over, asks] = careful(id, "Let newcomers in again", `${wait ? `${plural(wait, "machine waits", "machines wait")} now, and ${wait === 1 ? "gets" : "get"} in within a minute, like every other that has the ID.` : "Every machine that has the ID gets in at once again."} If strangers go on coming, the network asks again when they have taken half of what is left.`, "Let them in", "Letting them in…",
    () => run(id, () => ask("POST", `/controller/network/${n.id}`, { approvalSince: 0 }), "Anyone with the ID now gets in again.", [], "members"));
  return h("section", { key: "rush" }, h("div", { class: "notice bad" },
    h("p", {}, h("strong", {}, `This network began to ask for approval by itself ${since(n.approvalSince)}.`), " Strangers took half of its free places within a day. Whoever is new has to wait now, also those you know. Members stay in."),
    mayChange() && h("p", {}, "Look at who came. If you know them, let newcomers in again. If not, choose “Machines you approve” below, and put out whom you do not want."),
    h("div", { class: "row" }, list && button("See who came", () => { open.add(newest); focusNext = "members"; draw(); }, { id: `see-${n.id}` }), mayChange() && over), mayChange() && asks));
}

/** Somebody has to look at who comes into this open network: strangers from one place hold their share, or were turned away today. */
const isCrowded = n => !asksFirst(n) && (n.fullShares > 0 || (n.turnedAway > 0 && status.clock - n.lastTurnedAway < 86400000));

/** Who was turned away is not on any list, so this is all there is to see of them. */
function crowdPart(n) {
  if (!isCrowded(n)) return null;
  const strong = text => h("strong", {}, text), away = n.turnedAway > 0, hold = `Strangers from ${plural(n.fullShares, "internet address", "internet addresses")} hold all that one address can have in an open network.`;
  return h("section", { key: "crowd" }, h("div", { class: "notice bad" },
    h("p", {}, away && [strong(`${plural(n.turnedAway, "machine was", "machines were")} turned away, the last one ${since(n.lastTurnedAway)}.`), " "],
      n.fullShares > 0 ? [away ? hold : strong(hold), " The next one from there has to wait."] : "Strangers from one internet address can hold only a part of an open network. There is room again now."),
    mayChange() && h("p", {}, "If you know such a machine, let it in by its address, under “Add a machine”. If you do not know who comes, choose “Machines you approve” below.")));
}

function waitingPart(n, list) {
  // Who asks last comes last, or anybody who knows the ID could move the rows under a pointer.
  const wait = list.filter(isWaiting).sort((a, b) => a.creationTime - b.creationTime || (a.address < b.address ? -1 : 1)), whole = `waiting-all-${n.id}`, shown = open.has(whole) ? wait : wait.slice(0, 100);
  if (!wait.length) return asksFirst(n) && h("section", { key: "wait" }, h("h2", { id: "waiting", tabindex: "-1" }, "Nobody is waiting"),
    h("p", { class: "soft" }, mayChange() ? "When a machine joins with the invite, it appears here until you let it in." : "When a machine joins with the invite, it appears here until an admin lets it in."));
  const row = m => {
    const id = `allow-${m.address}`, path = memberPath(n.id, m.address);
    return h("tr", { key: m.address, role: "row" },
      cell("", h("span", { class: "stack" }, seen(m.name) && named(m.name), code(m.address), says(m) && h("span", { class: "soft" }, says(m)), oldFor(m) && h("span", {}, oldFor(m)), m.address === status.address && h("span", { class: "soft" }, HERE))), cell("Asked", when(m.creationTime)),
      mayChange() && h("td", { class: "act", role: "cell" }, h("div", { class: "row" },
        button(busy.has(id) ? "Letting it in…" : "Allow", () => run(id, () => letIn(path, m),
          x => `Let ${m.address} in as ${x.ipAssignments[0]}. ${seen(x.name) ? `It is called ${clean(x.name)} now. You can change that below.` : "You can name it below."}`, [], "members"), { id, class: "main", about: m.address, busy: busy.has(id) }),
        // Older nodes can only forget that it asked.
        "ignored" in m ? button("Ignore", () => run(id, () => ask("POST", path, { ignored: true }), "Ignored. You find it below under “Put out and ignored”.", [], "waiting"), { about: m.address, busy: busy.has(id) })
          : button("Dismiss", () => run(id, () => ask("DELETE", path), "Dismissed. If the machine still wants in, it asks again within a minute.", [], "waiting"), { about: m.address, busy: busy.has(id) })), errorLine(id)));
  };
  return h("section", { key: "wait", class: "waiting" },
    h("div", { class: "head" }, h("h2", { id: "waiting", tabindex: "-1" }, wait.length === 1 ? "One machine waits for approval" : `${wait.length} machines wait for approval`),
      h("p", { class: "soft" }, "Anyone who has the ID can ask, and can say any name. Compare the address with the one that the machine itself shows.")),
    table("Machines that wait for approval", ["Address", "Asked", ...mayChange() ? [""] : []], shown.map(row)),
    wait.length > shown.length && h("div", { class: "row" }, h("p", { class: "soft" }, `These are the first 100 of ${wait.length} to ask.`), button("Show all", () => { open.add(whole); draw(); }, { id: whole })));
}

/** Another key for a member: a stolen or lost one, or a new computer. The new machine gets all that the old one has here. */
function replacePart(n, m) {
  const id = `replace-${m.address}`, to = `replace-by-${m.address}`, who = whoIs(m), on = open.has(id), waits = (members.get(n.id)?.list || []).filter(isWaiting).slice(0, 100);
  const stop = () => { open.delete(id); drafts.delete(to); errors.delete(id); focusNext = id; draw(); };
  const swap = () => run(id, async () => {
    const want = tidy(typed(to));
    if (!ADDRESS.test(want)) throw wrong("Type the address of the new machine, 16 letters and digits.", to);
    if (want === m.address) throw wrong("This is the address that it has now. A new key comes with a new address.", to);
    await ask("POST", memberPath(n.id, m.address), { replacedBy: want });
    open.delete(id); open.delete(`more-${m.address}`);
  }, `${who} has a new key. The old one is out.`, [to], "members");
  return [button("Replace the key", () => { if (on) stop(); else { open.add(id); focusNext = to; draw(); } }, { id, about: `of ${who}`, expanded: on }),
    on && h("div", { key: `${id}-ask`, class: "ask stack", role: "group", "aria-label": `Replace the key of ${who}`, onkeydown: e => { if (e.key === "Escape") stop(); } },
      form(id, swap,
        h("p", {}, `For a key that was stolen or lost, or a new computer. The old key loses the network now and stays out. The new machine gets the name, the IPv4 address, the rights, the groups, the owner, the last day and the note of ${who}. Its IPv6 address is a new one, since that comes from the key.`),
        h("div", { class: "fields" }, field(id, to, "Address of the new machine", { mono: true, list: `${id}-list`, hint: waits.length ? "Pick one that waits for approval, or type what the Vein app or “vein id” shows there." : "The Vein app or “vein id” shows it there. If it has not asked to join yet, it gets in as soon as it does." })),
        h("datalist", { id: `${id}-list` }, waits.map(x => h("option", { value: x.address }, clean(seen(x.claimedName) ? x.claimedName : x.name)))),
        h("div", { class: "row" }, h("button", { key: "submit", type: "submit", class: "danger", "aria-disabled": busy.has(id) ? "true" : undefined }, busy.has(id) ? "Replacing it…" : "Replace it"), button("Cancel", stop, { id: `${id}-no` }))))];
}

/** What is known of a member and what can be done with it, in a row of its own below it. */
function moreRow(n, m, how) {
  const id = `more-${m.address}`, note = `note-${m.address}`, noteForm = `notes-${m.address}`, out = `out-${m.address}`, forget = `forget-${m.address}`, who = whoIs(m), path = memberPath(n.id, m.address);
  // Older nodes do not know it. They have no reason to know who has not asked, so that tells them apart.
  const [swapButton, swapForm] = "expected" in m && m.address !== status.address ? replacePart(n, m) : [];
  const p = peerAt.get(m.address), fields = [{ id: note, label: "Private note", of: x => x.description }];
  const owner = `owner-${m.address}`, ownerForm = `owners-${m.address}`, owners = [{ id: owner, label: "Owner", of: x => x.owner || "" }];
  const saveOwner = () => run(ownerForm, () => sendOver(ownerForm, () => ask("GET", path), learnMember(n.id), owners, () => ask("POST", path, { owner: typed(owner, m.owner).trim() })), x => seen(x.owner) ? `${clean(x.owner)} answers for ${who} now.` : `Nobody answers for ${who} now.`, [owner]);
  const known = [...new Set((members.get(n.id)?.list || []).map(x => x.owner).filter(seen))].slice(0, 100);
  const last = `until-${m.address}`, lastForm = `untils-${m.address}`, days = [{ id: last, label: "Last day", of: x => dayOf(x.until) }];
  const saveLast = () => run(lastForm, () => sendOver(lastForm, () => ask("GET", path), learnMember(n.id), days, () => {
    const day = typed(last, dayOf(m.until));
    if (day && !/^\d{4}-\d\d-\d\d$/.test(day)) throw wrong("This is not a day.", last);
    return ask("POST", path, { until: day ? endOf(day) : 0 });
  }), x => x.until ? `${who} is a member until ${untilWords(x.until)}.` : `${who} has no end date.`, [last]);
  const saveNote = () => run(noteForm, () => sendOver(noteForm, () => ask("GET", path), learnMember(n.id), fields, () => ask("POST", path, { description: typed(note, m.description).trim() })), "The note is saved.", [note]);
  const [outButton, outAsks] = m.expected ? [] : careful(out, "Put out", `${who} loses the network now and stays out, also from an open network. It keeps its name and address for when you let it back in.`, "Put it out", "Putting it out…",
    () => run(out, async () => { await ask("POST", path, { authorized: false }); open.delete(id); }, `${who} is off the network. You find it under “Put out and ignored”.`, [], "members"), who);
  const [forgetButton, forgetAsks] = careful(forget, "Forget", `${who} loses the network, its name and its address. ${asksFirst(n) ? "If it still wants in, it waits for approval again." : "This network is open, so it can come straight back. To keep it out, put it out instead."}`, "Forget it", "Forgetting it…",
    () => run(forget, async () => { await ask("DELETE", path); open.delete(id); }, `${who} is forgotten.`, [], "members"), who);
  return h("tr", { key: id, class: "edit", role: "row" }, h("td", { colspan: "6", role: "cell" },
    isTwice(m) && !problem && h("div", { key: "twice", class: "notice bad" }, h("p", {}, h("strong", {}, "Two machines use this key. "), "One is ", m.usedTwice[0] && "at ", twicePlace(m.usedTwice[0]), " and one ", m.usedTwice[1] && "at ", twicePlace(m.usedTwice[1]), ". Connections to them break again and again."),
      h("p", {}, "If one is a copy of the other, such as from a disk image or a container volume, stop it, remove the file ", h("code", {}, "identity"), " from its state directory, and start it again. Then it has a key of its own and asks to join."),
      h("p", {}, "If you know of only one, somebody may have stolen the key. Put it out, and give the machine a new key.")),
    h("dl", { class: "facts" },
      fact("Address", copied(m.address, "address")),
      m.ipAssignments.length > 0 && fact("IPv4 address", copied(m.ipAssignments[0], "IPv4 address")),
      m.ipv6 && fact("IPv6 address", copied(m.ipv6, "IPv6 address")),
      m.dnsName && fact("Name for programs", copied(m.dnsName, "name for programs")),
      m.dnsNameShared && fact("Name for programs", "None. Another member has the same name, so neither is found by it. Rename one of them"),
      how.at && fact(["off", "out"].includes(how.kind) ? "Was last at" : "Is at", code(how.at)),
      p && p.online && p.latency >= 0 && fact("Round trip", h("span", { class: "num" }, `${delay(p)} from the controller`)),
      m.creationTime > 0 && fact("First asked", when(m.creationTime)),
      says(m) && fact("Itself", says(m)),
      oldFor(m) && fact("Needs an update", oldFor(m)),
      m.invitedBy && fact("Let in by", "An invite, made by ", named(m.invitedBy)),
      m.stranger && fact("Let in by", "Nobody. The network was open when it came"),
      m.identity && fact("Key", code(m.identity)),
      !mayChange() && m.groups?.length > 0 && fact("Groups", m.groups.map(g => `@${g}`).join(" ")),
      !mayChange() && seen(m.owner) && fact("Owner", named(m.owner)),
      m.until > 0 && fact("Member until", untilWords(m.until)),
      !mayChange() && m.activeBridge && fact("Bridge", "It may bring in machines behind it"),
      !mayChange() && m.description && fact("Note", h("p", { class: "lines" }, clean(m.description, 500, true)))),
    mayChange() && [
      "owner" in m && form(ownerForm, saveOwner,
        h("div", { class: "fields" }, field(ownerForm, owner, "Owner", { saved: m.owner, list: `${owner}-known`, hint: "Who answers for this machine. Only people who control the network see it." })),
        h("datalist", { id: `${owner}-known` }, known.map(x => h("option", { key: x, value: x }))), meanwhile(ownerForm, m, owners, saveOwner), submit(ownerForm, "Save owner", "Saving…", drafts.has(owner))),
      "until" in m && form(lastForm, saveLast,
        h("div", { class: "fields" }, field(lastForm, last, "Last day", { day: true, saved: dayOf(m.until), hint: "It loses the network at the end of this day by itself. Leave it empty for no end." })),
        meanwhile(lastForm, m, days, saveLast), submit(lastForm, "Save last day", "Saving…", drafts.has(last))),
      "description" in m && form(noteForm, saveNote,
        h("div", { class: "fields" }, field(noteForm, note, "Private note", { saved: m.description, lines: true, wide: true, hint: "Only people who control the network see it." })), meanwhile(noteForm, m, fields, saveNote), submit(noteForm, "Save note", "Saving…", drafts.has(note))),
      tick(`bridge-${m.address}`, "Bridge", "It may bring in machines behind it that do not run Vein, such as a whole LAN.", m.activeBridge, on => ask("POST", path, { activeBridge: on }), on => on ? `${who} is a bridge now.` : `${who} is no bridge any more.`),
      groupTicks(n, m),
      h("div", { class: "row" }, swapButton, outButton, forgetButton), swapForm, outAsks, forgetAsks]));
}

function memberRows(n, m) {
  const more = `more-${m.address}`, name = `name-${m.address}`, ip = `ip-${m.address}`, how = howIs(m), who = whoIs(m), edits = mayChange(), shown = open.has(more);
  const make = () => {
    const toggle = () => { if (open.has(more)) open.delete(more); else open.add(more); asking = ""; draw(); };
    const path = memberPath(n.id, m.address), save = change => ask("POST", path, change), now = of => async () => { const x = await ask("GET", path); learnMember(n.id)(x); return of(x); }, v4 = m.ipAssignments[0] || "";
    return h("tr", { key: m.address, role: "row", class: shown ? "shown" : undefined },
      h("td", { role: "cell", class: "m-name" },
        edits ? inPlace(name, seen(m.name) ? "the name" : `the name of ${m.address}`, m.name, seen(m.name) && clean(m.name), { none: "No name" }, now(x => x.name), x => save({ name: x }))
          : seen(m.name) ? named(m.name) : h("span", { class: "soft" }, "No name"),
        m.groups?.length > 0 && h("p", { class: "note soft" }, m.groups.map(g => `@${g}`).join(" ")),
        seen(m.owner) && h("p", { class: "note soft" }, "Owner: ", named(m.owner)),
        m.description && h("p", { class: "note soft" }, clean(m.description, 500, true))),
      h("td", { role: "cell", class: "m-id" }, h("code", {}, m.address), seen(m.claimedName) && m.claimedName !== m.name && h("p", { class: "note soft" }, "Says it is ", named(m.claimedName)), m.behind && !m.cutOff && h("p", { class: "note soft" }, clean(agedText(m)))),
      h("td", { role: "cell", class: "m-ip" }, edits ? inPlace(ip, `the IPv4 address of ${who}`, v4, v4, { mono: true, none: "–" }, now(x => x.ipAssignments[0] || ""), x => { if (!x) throw wrong(`Type an address in ${n.subnet}.`, ip); return save({ ipAssignments: [x] }); }) : h("code", {}, v4 || "–")),
      h("td", { role: "cell", class: "m-how" }, state(how.kind, how.word), how.more && h("span", { class: "soft" }, ", ", how.more), m.activeBridge && h("p", { class: "soft" }, "Bridge"), m.until > 0 && h("p", { class: "soft m-until" }, `Until ${untilWords(m.until)}`)),
      h("td", { role: "cell", class: "m-at" }, how.at ? h("code", { class: "soft" }, clean(how.at)) : h("span", { class: "soft" }, "–")),
      h("td", { role: "cell", class: "act" }, h("button", { key: "more", id: more, type: "button", class: "small", "aria-expanded": shown ? "true" : "false", "aria-label": `More about ${who}`, onclick: toggle }, shown ? "Less" : "More")));
  };
  // What somebody works on is drawn each time. All others only when they change.
  const calm = !cells.has(name) && !cells.has(ip);
  const row = calm ? once(more, [m, n.id, n.subnet, edits, shown, how.word, how.more, how.at], make) : make();
  return shown ? [row, moreRow(n, m, how)] : [row];
}

const SORTS = [["name", "Name"], ["address", "Address"], ["ip", "IPv4 address"], ["seen", "Status"]];
let sorting = liking.get("sort");
if (!SORTS.some(([x]) => x === sorting.replace("-", ""))) sorting = "name";
const sortBy = how => { sorting = how; liking.set("sort", how); draw(); };

function inOrder(list) {
  const by = sorting.replace("-", ""), up = sorting.startsWith("-") ? -1 : 1, rank = new Map();
  if (by === "seen") for (const m of list) rank.set(m, howIs(m).rank);
  if (by === "ip") for (const m of list) rank.set(m, (cidr(`${m.ipAssignments[0]}/32`) || { at: 2 ** 33 }).at);
  const byName = (a, b) => !a.name !== !b.name ? (a.name ? -1 : 1) : names.compare(a.name, b.name);
  return [...list].sort((a, b) => up * (by === "name" ? byName(a, b) : by === "address" ? 0 : by === "seen" ? rank.get(b) - rank.get(a) : rank.get(a) - rank.get(b)) || (a.address < b.address ? -1 : 1) * (by === "address" ? up : 1));
}

let placed = { key: "", at: new Map() };
/** Sorted as the person wants it. Nothing jumps while they are typing in a row. */
function arranged(key, list, order = inOrder) {
  if (placed.key === key && (cells.size || asking)) {
    const at = m => placed.at.has(m.address) ? placed.at.get(m.address) : 1e9;
    return [...list].sort((a, b) => at(a) - at(b));
  }
  const now = order(list);
  placed = { key, at: new Map(now.map((m, i) => [m.address, i])) };
  return now;
}

const lastFirst = list => [...list].sort((a, b) => b.creationTime - a.creationTime || (a.address < b.address ? -1 : 1));

const SOME = 200;
function membersPart(n, list) {
  // Only those that an open network let in by itself, for who wants to see who came.
  const newest = `newest-${n.id}`, came = open.has(newest);
  const all = list.filter(m => m.authorized && (!came || m.stranger)), filter = `find-${n.id}`, word = tidy(typed(filter)), whole = `all-${n.id}`;
  const found = word ? all.filter(m => `${m.name} ${m.claimedName || ""} ${m.address} ${m.ipAssignments} ${(m.groups || []).map(g => `@${g}`).join(" ")} ${m.description || ""} ${m.owner || ""} ${howIs(m).at} ${m.behind ? agedText(m) : ""}`.toLowerCase().includes(word)) : all;
  const rows = arranged(`${n.id} ${came ? "came" : sorting} ${word}`, found, came ? lastFirst : inOrder), shown = open.has(whole) ? rows : rows.slice(0, SOME);
  const self = `self-${n.id}`, here = networks.some(x => x.id === n.id), by = came ? "" : sorting.replace("-", ""), down = sorting.startsWith("-");
  const head = SORTS.map(([x, label]) => h("th", { key: x, scope: "col", role: "columnheader", "aria-sort": x !== by ? undefined : down ? "descending" : "ascending" },
    h("button", { type: "button", class: "sort", title: x === "seen" ? "Sort by when it was last seen" : `Sort by ${label === "Name" ? "name" : label}`, onclick: () => { open.delete(newest); sortBy(x === by && !down ? `-${x}` : x); } }, label)));
  return h("section", { key: "members", class: "members" },
    h("div", { class: "row apart tools" }, h("h2", { id: "members", tabindex: "-1" }, "Members"),
      !came && all.length > 1 && h("div", { class: "row order" }, h("label", { for: "sort-by" }, "Sort by"),
        h("select", { id: "sort-by", value: sorting, onchange: e => sortBy(e.target.value) },
          SORTS.flatMap(([x, label]) => [h("option", { key: x, value: x }, x === "seen" ? "Last seen" : label), h("option", { key: `-${x}`, value: `-${x}` }, x === "seen" ? "Last seen, longest ago first" : `${label}, backwards`)]))),
      all.length > 5 && h("div", { class: "row find" }, h("label", { for: filter, class: "unseen" }, "Find a member"),
        h("input", { id: filter, type: "search", placeholder: "Find by name, address, owner or note", autocomplete: "off", spellcheck: "false", autocapitalize: "off", value: typed(filter), oninput: keep(filter, ""), "aria-describedby": `${filter}-found` }),
        h("span", { id: `${filter}-found`, class: "soft num", role: "status" }, word ? `${found.length} of ${all.length}` : `${all.length}`))),
    came && h("div", { class: "row" }, h("p", { class: "soft" }, all.length ? "These got in by themselves, the last one first." : "Nobody who got in by itself is left."), button("Show all members", () => { open.delete(newest); focusNext = "members"; draw(); }, { id: newest })),
    !came && n.behindMembers > 0 && h("div", { key: "behind", class: "row" }, h("p", {}, `${plural(n.behindMembers, "member has", "members have")} an older Vein than ${clean(n.newestVersion)}, by what they say. Whoever runs those machines can update them.`),
      all.length > 5 && !word && button("Show them", () => { drafts.set(filter, "older than others"); draw(); }, { id: `behind-${n.id}` })),
    shown.length > 0 && table("Members", [...head, "Reached at", ""], shown.map(m => memberRows(n, m)).flat(), "people"),
    word && !found.length && h("p", { class: "soft" }, "No member has that in its name, address, groups, owner or note."),
    rows.length > shown.length && h("div", { class: "row" }, h("p", { class: "soft" }, `These are the first ${SOME} of ${rows.length}.`), button("Show all", () => { open.add(whole); draw(); }, { id: whole })),
    !all.length && !came && h("div", { class: "blank" }, h("p", {}, n.private ? "No members yet. “Add a machine” has the invite for them." : "No members yet. “Add a machine” has the invite for them.")),
    full() && mayChange() && !here && h("div", { class: "row" }, h("p", { class: "soft" }, `${HERE} runs the network but is not on it.`),
      button(busy.has(self) ? "Joining…" : "Put it on the network", () => run(self, () => adopt(n.id), `${HERE} is on the network.`), { id: self, busy: busy.has(self) }), errorLine(self)));
}

const REACHED = { DIRECT: ["good", "Direct"], RELAYED: ["wait", "Through a heart"], NONE: ["out", "Not connected"], MIXED: ["wait", "The two do not agree"] };
const reached = path => live(...REACHED[path] || ["off", clean(path)]);
const SOME_PAIRS = 25;

/** How the members reach each other, as they say. Only where the network asks them. Pairs with a trouble come first. */
function linksPart(n) {
  if (!n.askLinks) return null;
  const v = links.get(n.id)?.says, filter = `find-links-${n.id}`, word = tidy(typed(filter)), whole = `links-all-${n.id}`;
  const about = h("div", { class: "head" }, h("h2", { id: "links", tabindex: "-1" }, "Connections"),
    h("p", { class: "soft" }, "Once a minute the members say whom they have just talked to, and how. Each speaks for itself, so the two ends of a pair can say different things."));
  if (!v) return h("section", { key: "links" }, about, h("p", { class: "soft" }, problem ? "Not known now." : "Asking…"));
  const who = (p, i) => p.names[i] === p.members[i] ? code(p.members[i]) : named(p.names[i]);
  const total = v.direct + v.relayed + v.unconnected + v.mixed;
  const found = word ? v.pairs.filter(p => `${p.names.join(" ")} ${p.members.join(" ")}`.toLowerCase().includes(word)) : v.pairs, shown = open.has(whole) ? found : found.slice(0, SOME_PAIRS);
  const counts = [[v.direct, "directly"], [v.relayed, "through a heart"], [v.unconnected, "without a connection"], [v.mixed, "where the two do not agree"]].filter(([k]) => k > 0).map(([k, how]) => `${k} ${how}`);
  const row = p => {
    const told = p.says.map((s, i) => s && { ...s, i }).filter(Boolean), alone = told.length === 1 && told[0].i, why = [...new Set(told.map(s => s.reason).filter(Boolean))];
    const times = [...new Set(told.filter(s => s.latency !== null).sort((a, b) => a.latency - b.latency).map(delay))], asked = told.reduce((k, s) => k + s.asked, 0), lost = told.reduce((k, s) => k + s.lost, 0);
    const from = s => [who(p, s.i), " says: "];
    return h("tr", { key: p.members.join(), role: "row" },
      cell("", h("div", { class: "stack" }, h("span", {}, who(p, 0)), h("span", {}, who(p, 1)))),
      cell("Path", h("div", { class: "stack" }, h("span", {}, reached(p.path)),
        p.path === "MIXED" ? told.map(s => h("p", { key: s.i, class: "soft" }, from(s), (REACHED[s.path] || ["", clean(s.path)])[1].toLowerCase(), ". ", clean(s.reason)))
          : why.length > 1 ? told.filter(s => s.reason).map(s => h("p", { key: s.i, class: "soft" }, from(s), clean(s.reason))) : why.map(t => h("p", { key: "why", class: "soft" }, clean(t))),
        alone !== false && h("p", { key: "alone", class: "soft" }, "Only ", who(p, alone), " says so. What the other sees is not known."))),
      cell("Round trip", times.length ? h("span", { class: "num" }, times.length > 1 ? `${times[0]} to ${times.at(-1)}` : times[0]) : state("off", "Not known")),
      // Below that it can be chance: one of 64 questions is more than 1 %.
      cell("Lost", asked ? h("span", { class: "num" }, asked >= 20 && lost * 20 >= asked ? live("wait", `${lost} of ${asked}`) : `${lost} of ${asked}`) : state("off", "Not known")));
  };
  return h("section", { key: "links" }, about,
    h("p", {}, total ? `${plural(total, "pair talks", "pairs talk")} now: ${counts.join(", ")}.` : v.telling ? "No two members talk to each other now, as far as they say." : "No member has said anything yet. It can take a minute."),
    v.pairs.length > 10 && h("div", { class: "fields" }, field("find", filter, "Find a connection", { hint: `By the name or address of a member. ${found.length} of ${v.pairs.length} match.` })),
    shown.length > 0 && table("Connections", ["Between", "Path", "Round trip", "Lost"], shown.map(row), "pairs"),
    found.length > shown.length && h("div", { class: "row" }, h("p", { class: "soft" }, `These are the first ${SOME_PAIRS} of ${found.length}${word ? "" : ". Those with a trouble come first"}.`), button("Show all", () => { open.add(whole); draw(); }, { id: whole })),
    total > v.pairs.length && h("p", { key: "cut", class: "soft" }, `${total - v.pairs.length} more pairs are only counted.`),
    v.unnamed > 0 && h("p", { key: "unnamed", class: "soft" }, `Members have left out ${v.unnamed} others, because each names at most 64.`),
    v.silent > 0 && h("p", { key: "silent", class: "soft" }, `Of ${plural(v.silent, "member that is online it is", "members that are online it is")} not known. They may have an older Vein, or somebody who does not want it told, or have only just come.`),
    asLost(v));
}
/** The same in a few words for the head of the page, since a long list of members can stand before it. */
function linksGlance(n) {
  const v = n.askLinks && links.get(n.id)?.says;
  if (!v || problem) return null;
  const total = v.direct + v.relayed + v.unconnected + v.mixed, far = total - v.direct;
  return h("div", { key: "Connections" }, h("dt", {}, "Connections"), h("dd", {}, !total ? "None now" : button(far ? `${far} of ${total} not direct` : "All direct", () => { focusNext = "links"; draw(); }, { id: `to-links-${n.id}`, class: "small", about: "in the list below" })));
}
/** What "Lost" means, once there is a number. */
const asLost = v => v.pairs.some(p => p.says.some(s => s && s.asked)) && h("p", { key: "lost", class: "soft" }, "“Lost” counts small questions along the direct path, one every five seconds while the two talk, whose answer never came. One or two say little.");

/** How long a machine may be away before somebody should ask whether it is still needed. */
const LONG_AWAY = 90 * 86400000;
/** When we last heard of a member, or when it came if that is not known. */
const lastOf = m => Math.max(m.lastSeen || 0, peerAt.get(m.address)?.lastReceive || 0) || m.creationTime;

/** Members that nobody has heard of for so long, the longest first. Each could be a machine that was sold or lost. */
function silentPart(n, list) {
  const away = list.filter(m => "lastSeen" in m && m.authorized && !m.expected && m.address !== status.address && lastOf(m) > 0 && status.clock - lastOf(m) > LONG_AWAY).sort((a, b) => lastOf(a) - lastOf(b)), id = `silent-${n.id}`;
  if (!away.length) return null;
  const row = m => {
    const out = `silent-out-${m.address}`, who = whoIs(m);
    const [press, asks] = careful(out, "Put out", `${who} stays out until you let it back in. It keeps its name and address for that.`, "Put it out", "Putting it out…",
      () => run(out, () => ask("POST", memberPath(n.id, m.address), { authorized: false }), `${who} is off the network. You find it under “Put out and ignored”.`, [], "members"), who), below = mayChange() && belowRow(`silent-${m.address}`, 4, asks);
    return [h("tr", { key: m.address, role: "row", class: below ? "shown" : undefined }, cell("", h("div", { class: "stack" }, seen(m.name) && named(m.name), h("code", { class: seen(m.name) ? "soft" : undefined }, m.address))),
      cell("Owner", seen(m.owner) ? named(m.owner) : "–"), cell("Last seen", m.lastSeen > 0 ? when(m.lastSeen) : "Never"), mayChange() && h("td", { class: "act", role: "cell" }, h("div", { class: "row" }, press))), below];
  };
  return h("section", { key: "silent" }, h("details", { open: open.has(id), ontoggle: e => { if (e.target.open === open.has(id)) return; if (e.target.open) open.add(id); else open.delete(id); draw(); } },
    h("summary", {}, `Not seen for 90 days (${away.length})`),
    open.has(id) && [h("p", { class: "soft" }, "They can still come back at any time. Put out those that nobody needs any more."), table("Not seen for 90 days", ["Machine", "Owner", "Last seen", ...mayChange() ? [""] : []], away.slice(0, SOME).flatMap(row).filter(Boolean)),
      away.length > SOME && h("p", { class: "soft" }, `These are the first ${SOME} of ${away.length}.`)]));
}

/** Who was put out or is ignored, out of the way, and how to take that back. */
function awayPart(n, list) {
  const away = list.filter(isAway), id = `away-${n.id}`;
  if (!away.length) return null;
  const row = m => {
    const back = `back-${m.address}`, forget = `forget-${m.address}`, path = memberPath(n.id, m.address), who = whoIs(m);
    const [press, asks] = careful(forget, "Forget", `${who} loses its name and address here. ${asksFirst(n) ? "If it still wants in, it waits for approval again." : "This network is open, so it can come straight back in."}`, "Forget it", "Forgetting it…",
      () => run(forget, () => ask("DELETE", path), `${who} is forgotten.`, [], "members"), who), below = mayChange() && belowRow(m.address, 4, asks, errorLine(back));
    return [h("tr", { key: m.address, role: "row", class: below ? "shown" : undefined }, cell("", h("div", { class: "stack" }, seen(m.name) && named(m.name), h("code", { class: seen(m.name) ? "soft" : undefined }, m.address), says(m) && h("span", { class: "soft" }, says(m)), m.description && h("p", { class: "note soft" }, clean(m.description, 500, true)))),
      cell("State", m.ignored ? state("off", "Ignored") : isOver(m) ? h("div", { class: "stack" }, state("bad", "Ended"), h("span", { class: "soft" }, untilWords(m.until))) : state("bad", "Put out")), cell("Last seen", "lastSeen" in m ? when(m.lastSeen) : "–"),
      mayChange() && h("td", { class: "act", role: "cell" }, h("div", { class: "row" },
        button(m.ignored ? "Let in" : "Let back in", () => run(back, () => letIn(path, m, { ...m.ignored && { ignored: false }, ...isOver(m) && { until: 0 } }), `${who} is on the network${isOver(m) ? ", without an end date" : ""}.`, [], "members"), { about: who, busy: busy.has(back) }),
        m.ignored && button("Stop ignoring", () => run(back, () => ask("POST", path, { ignored: false }), `${who} waits for approval again.`, [], "waiting"), { about: who, busy: busy.has(back) }), press))), below];
  };
  return h("section", { key: "away" }, h("details", { open: open.has(id), ontoggle: e => { if (e.target.open === open.has(id)) return; if (e.target.open) open.add(id); else open.delete(id); draw(); } },
    h("summary", {}, `Put out and ignored (${away.length})`),
    open.has(id) && table("Put out and ignored", ["Machine", "State", "Last seen", ...mayChange() ? [""] : []], away.slice(0, SOME).flatMap(row).filter(Boolean)),
    open.has(id) && away.length > SOME && h("p", { class: "soft" }, `These are the first ${SOME} of ${away.length}.`)));
}

// ---- A new machine ----

const SYSTEMS = {
  linux: { name: "Linux", install: "sudo apt install ./vein*.deb", hint: ["On Debian and Ubuntu. A server needs only the file that starts with vein_. Elsewhere unpack the .tar.gz and run ", code("sudo ./install.sh"), "."], sudo: "sudo " },
  mac: { name: "macOS", install: "sudo installer -pkg vein-*.pkg -target /", hint: "In the Terminal.", sudo: "sudo " },
  windows: { name: "Windows", install: "powershell -ExecutionPolicy Bypass -File install.ps1", hint: "Unpack the .zip first. All of this needs a PowerShell that you opened with “Run as administrator”.", sudo: "" },
};
let system = liking.get("system");
if (!Object.hasOwn(SYSTEMS, system)) system = "linux";

/** People paste this into a shell as root, so it has to look exactly like what it should be. */
const isSeed = t => /^[0-9A-Za-z+/=_-]{16,200}@[0-9A-Za-z.:[\]-]{1,253}:\d{1,5}$/.test(t);
const isInvite = t => /^(?:vein1|vein2(?=.*\/[0-9a-z]{103}\/$))\/[0-9a-z]{20}\/(aorta\/[0-9a-z]{16}|[0-9a-z]{16}\/[0-9a-z]{16,200}@[0-9A-Za-z.:[\]-]{1,253}:\d{1,5})\/([0-9a-z]{103}\/)?$/.test(t);
const isSecret = t => /^vein[12]-secret\/[0-9a-z]{20}\/[0-9a-z]{26}\//.test(t) && isInvite(t.replace(/^(vein[12])-secret(\/[0-9a-z]{20})\/[0-9a-z]{26}\//, "$1$2/"));
const command = (id, text, what = "command") => h("div", { class: "command" }, h("code", {}, text), copy(text, what, id));

/** Why there is no invite, and how to change that. */
const noInvite = () => h("div", { class: "notice" }, h("p", {}, h("strong", {}, "There is no invite yet, because this controller has no list of hearts. "),
  "A new machine has to know a heart that the controller knows too. Without one the two never find each other."), arterySteps());

/** For a node from before invites. */
function graftStep(sudo) {
  if (ways === null) return h("p", {}, modern() ? "Asking the node how…" : "The node is too old to say how. Graft the new machine to the same artery as this controller.");
  const good = ways.filter(w => ADDRESS.test(w.id)).map(w => ({ id: w.id, seed: w.seeds.find(isSeed) })).filter(w => w.seed);
  if (!good.length) return noInvite();
  return good.map((w, i) => h("div", { key: w.id, class: "stack" }, i > 0 && h("p", { class: "soft" }, "Or this one. One of them is enough."), command(`copy-graft-${w.id}`, `${sudo}vein graft ${w.id} ${w.seed}`)));
}

/** How to get an artery. Its key belongs into a safe place and not into a browser, so this page cannot make one. */
function arterySteps() {
  const step = (text, line, hint, id) => h("li", {}, h("p", {}, text), id ? command(id, line) : h("pre", { tabindex: "0", "aria-label": "Command" }, line), hint && h("p", { class: "hint" }, hint));
  return h("details", { key: "artery", class: "how", open: open.has("artery"), ontoggle: e => { if (e.target.open) open.add("artery"); else open.delete("artery"); } }, h("summary", {}, "How to get a heart"),
    h("h3", {}, "This controller is a heart itself"),
    h("p", {}, "If the machine it runs on has a public address, put that into the file ", h("code", {}, ".env"), " beside ", h("code", {}, "compose.yaml"), ", and start the container again. Port 9797 has to be open there for UDP and TCP."),
    h("ol", { class: "steps" }, step("The address, as other machines reach it.", "VEIN_HEART=PUBLIC-ADDRESS:9797"), step("Start again.", "docker compose up -d", "This page goes on by itself after that.", "copy-artery-up")),
    h("h3", {}, "A server of its own is the heart"),
    h("p", {}, "Do this on a Linux server that has a public address and runs Vein, with the same port open. Then somebody who breaks into the heart cannot change your networks."),
    h("ol", { class: "steps" },
      step("Make the artery. Put the public address of the server here.", "sudo vein artery init PUBLIC-ADDRESS:9797", ["It writes ", h("code", {}, "artery.json"), ", your list of hearts, and ", h("code", {}, "artery-next.json"), ", the key that signs the next version of it. Copy the two to safe places, not the same one, and delete them here when you are done."]),
      step("Sign it. This prints the ID of the artery, and the command for all other machines.", "sudo vein artery sign artery.json", null, "copy-artery-sign"),
      step("Put the signed file where the server looks for it.", "sudo mv *.artery /var/lib/vein/arteries.d/", null, "copy-artery-move"),
      step("Let the server use it, with the ID that you got.", "sudo vein graft ID"),
      step("Tell this controller, with the command that signing printed.", "docker compose exec node vein graft ID KEY@PUBLIC-ADDRESS:9797", "This page goes on by itself after that.")));
}

/** Invites that let a machine in without anybody's click. What makes one good is said only once. */
function secretPart(n, sudo) {
  if (!mayChange() || !("tickets" in n)) return null;
  const id = `ticket-${n.id}`, path = `/controller/network/${n.id}/ticket`, name = `ticket-name-${n.id}`, many = `ticket-many-${n.id}`, once = !drafts.get(many), made = secrets.get(n.id);
  const pick = (value, label, hint) => h("div", { key: label, class: "tick" }, h("input", { type: "radio", name: many, id: `${many}-${value}`, checked: once !== value, "aria-describedby": `${many}-${value}-hint`, onchange: () => { drafts.set(many, value); draw(); } }),
    h("label", { for: `${many}-${value}` }, label), h("p", { class: "hint", id: `${many}-${value}-hint` }, hint));
  const make = () => run(id, async () => {
    const called = typed(name).trim(), t = await ask("POST", path, once ? { once, ...called && { name: called } } : { once });
    if (!isSecret(t.invite)) throw wrong("The node gave an invite that makes no sense.", "");
    secrets.set(n.id, t);
  }, "The invite is there. Copy it now.", [name, many], `copy-secret-${n.id}`);
  const gone = `ticket-gone-${n.id}`, back = t => run(gone, () => ask("DELETE", `${path}/${t.id}`), "Taken back. Nobody gets in with it any more.", [], `${id}-title`);
  return h("div", { key: "secret", class: "stack secret-invites" }, h("h3", { id: `${id}-title`, tabindex: "-1" }, "Or give it an invite that lets it in by itself"),
    h("p", { class: "soft" }, "For a machine that nobody sits at. This one is a secret: whoever has it gets into the network, without asking anybody."),
    made ? h("div", { class: "notice", role: "group", "aria-label": "The secret invite" },
      h("p", { role: "status" }, h("strong", {}, "Keep this secret. "), `${made.once ? "The first machine that uses it" : "Every machine that uses it"} is in, until ${new Date(made.until).toLocaleString()}. It is not shown again.`),
      command(`copy-secret-${n.id}`, made.invite, "secret invite"), h("p", {}, "Paste it into the app, or run this on a server:"), command(`copy-secret-join-${n.id}`, `${sudo}vein join ${made.invite}`),
      h("div", { class: "row" }, button("I have it", () => { secrets.delete(n.id); focusNext = `${id}-title`; draw(); }, { id: `${id}-close`, about: ", hide the invite" })))
      : form(id, make, h("fieldset", { class: "ticks" }, h("legend", { class: "unseen" }, "Who it is for"), pick(false, "One machine", "It works once, within 7 days."), pick(true, "All that come within an hour", "For setting up many at once.")),
        once && h("div", { class: "fields" }, field(id, name, "Name for the machine", { hint: "All members see it. You can leave it empty." })),
        h("div", { class: "row" }, h("button", { key: "submit", type: "submit", "aria-disabled": busy.has(id) ? "true" : undefined }, busy.has(id) ? "Making it…" : "Make a secret invite"))),
    n.tickets.length > 0 && table("Secret invites that still work", ["For", "Works until", "Made by", ""], n.tickets.map(t => h("tr", { key: t.id, role: "row" },
      cell("For", t.once ? seen(t.name) ? named(t.name) : "One machine" : `All that come. ${plural(t.used, "machine", "machines")} so far`), cell("Works until", new Date(t.until).toLocaleString()), cell("Made by", named(t.by)),
      h("td", { class: "act", role: "cell" }, button("Take back", () => back(t), { class: "small", busy: busy.has(gone), about: `the invite for ${t.once ? seen(t.name) ? clean(t.name) : "one machine" : "all that come"}` }))))),
    errorLine(gone));
}

const greeted = new Set();
const addId = n => `add-${n.id}`;
function addPart(n, list) {
  const id = addId(n), early = `early-${n.id}`, who = `early-address-${n.id}`, name = `early-name-${n.id}`, s = SYSTEMS[system];
  // A network with nobody on it needs this first.
  if (!greeted.has(n.id) && list) { greeted.add(n.id); if (!list.some(m => m.address !== status.address)) open.add(id); }
  if (!open.has(id)) return null;
  return h("section", { key: "add", id, class: "add" }, h("h2", { id: `${id}-title`, tabindex: "-1" }, "Add a machine"),
    h("fieldset", { class: "row systems" }, h("legend", { class: "unseen" }, "System of the new machine"), Object.entries(SYSTEMS).map(([key, x]) => h("span", { key, class: "pick" },
      h("input", { type: "radio", name: "system", id: `system-${key}`, checked: key === system, onchange: () => { system = key; liking.set("system", key); draw(); } }), h("label", { for: `system-${key}` }, x.name)))),
    h("ol", { class: "steps" },
      h("li", {}, h("p", {}, "Install Vein on it, if it is not there yet."), command("copy-install", s.install), h("p", { class: "hint" }, s.hint)),
      "invite" in n ? h("li", {}, isInvite(n.invite) ? [h("p", {}, "Give it this invite. On that machine, click the Vein icon, then ", h("strong", {}, "Join a network"), ", and paste it."), command("copy-invite", n.invite, "invite"),
        h("p", { class: "hint" }, "It is the same for every machine, and no secret."), h("details", { key: "terminal", class: "how", open: open.has("terminal"), ontoggle: e => { if (e.target.open) open.add("terminal"); else open.delete("terminal"); } },
          h("summary", {}, "Without the icon, on a server"), command("copy-join", `${s.sudo}vein join ${n.invite}`))] : noInvite())
        : [h("li", { key: "graft" }, h("p", {}, "Tell it how to find this controller. Once for each machine."), graftStep(s.sudo)), h("li", { key: "join" }, h("p", {}, "Join the network."), command("copy-join", `${s.sudo}vein join ${n.id}`))],
      h("li", {}, h("p", {}, !asksFirst(n) ? "It gets in at once, and appears below." : mayChange() ? "It appears on this page within a minute. Let it in." : "It waits on this page until an admin lets it in."))),
    secretPart(n, s.sudo),
    mayChange() && modern() && (asksFirst(n) || isCrowded(n)) && form(early, () => run(early, async () => {
      const at = tidy(typed(who)), called = typed(name).trim();
      if (!ADDRESS.test(at)) throw wrong(!at ? "Type the address of the machine." : at.length === 20 ? "This is the ID of a network. The address of a machine has 16 characters." : at.length === 16 ? "This is not an address. They have digits and small letters, but no i, l, o or u." : `An address has 16 characters. This has ${at.length}.`, who);
      if (list && list.some(m => m.address === at && m.authorized)) throw wrong("This machine is a member already.", who);
      return ask("POST", memberPath(n.id, at), { authorized: true, ...called && { name: called } });
    }, x => `${x.name ? clean(x.name) : x.address} can join now, and gets ${x.ipAssignments[0]}.`, [who, name], who),
      h("h3", {}, "Or let it in before it asks"),
      h("div", { class: "fields" }, field(early, who, "Address of the machine", { mono: true, hint: ["16 characters. The menu of its icon has it, and so does ", h("code", {}, "vein id"), "."] }), field(early, name, "Name for it", { hint: "All members see it. You can leave it empty." })),
      submit(early, "Let it in", "Letting it in…", drafts.has(who))));
}

function addButton(n) {
  const id = addId(n), on = open.has(id);
  return button("Add a machine", () => { if (on) open.delete(id); else { open.add(id); focusNext = `${id}-title`; } draw(); }, { id: `${id}-button`, class: on ? undefined : "main", expanded: on });
}

// ---- The settings of a network ----

/** How long a silent stranger keeps its place, in hours. 0 is for ever. */
const STAYS = [24, 168, 720, 2160, 8760, 0];
const stayText = hours => !hours ? "for ever" : hours % 24 ? `for ${plural(hours, "hour", "hours")}` : `for ${plural(hours / 24, "day", "days")}`;

function stayPart(n, path) {
  if (n.private || !("strangerHours" in n)) return null;
  const id = `stay-${n.id}`, now = turned.has(id) ? turned.get(id) : n.strangerHours, all = STAYS.includes(now) ? STAYS : [now, ...STAYS];
  // The arrow keys choose one after the other, faster than they are saved. The last one counts.
  const save = async () => {
    const want = turned.get(id);
    await run(id, () => ask("POST", path, { strangerHours: want }), `A machine that goes silent keeps its place ${stayText(want)}.`);
    if (turned.get(id) !== want) return save();
    turned.delete(id); draw();
  };
  return h("div", { key: id, class: "field" }, h("label", { for: id }, "Keep the place of a machine that is silent"),
    h("select", { id, value: String(now), "aria-describedby": `${id}-hint`, onchange: e => { turned.set(id, Number(e.target.value)); if (!busy.has(id)) save(); } }, all.map(x => h("option", { key: String(x), value: String(x) }, sentence(stayText(x)).slice(0, -1)))),
    h("p", { class: "hint", id: `${id}-hint` }, "This is about machines that got in by themselves. One that you name, or give a note or an address, stays."), errorLine(id));
}

const rushText = on => on ? "The network asks for approval by itself when it fills up quickly." : "The network does not ask for approval by itself.";
const rushTick = (n, path) => !n.private && "approvalInRush" in n && tick(`rush-${n.id}`, "Ask for approval when it fills up quickly", "When strangers have taken half of the free places within a day, whoever is new waits on this page until you have looked. Honest newcomers wait then too.",
  n.approvalInRush, on => ask("POST", path, { approvalInRush: on }), rushText);

function aboutPart(n) {
  const path = `/controller/network/${n.id}`, id = `rename-${n.id}`, title = `title-${n.id}`, about = `about-${n.id}`, mtu = `mtu-${n.id}`;
  const free = `free-${n.id}`, wait = n.waitingMembers, came = cameIn.get(n.id);
  const who = (value, label, hint) => tick(value ? `ask-${n.id}` : free, label, hint, (n.private && asking !== free) === value, () => ask("POST", path, { private: true }),
    () => opened.has(n.id) || cameIn.has(n.id) ? "New machines now wait for approval." : "New machines now wait for approval. Who came in before stays a member.", { group: `access-${n.id}`, ask: !value, not: () => {
      // While it is being opened this would come before that, and be lost. While that is only a question, this is a no.
      const only = asking === free;
      if (only && !busy.has(free)) asking = "";
      return only || busy.has(free);
    } });
  const openUp = () => run(free, async () => {
    const before = await ask("GET", `${path}/member`);
    await ask("POST", path, { private: false });
    opened.set(n.id, new Set(before.filter(m => m.authorized).map(m => m.address))); cameIn.delete(n.id);
  }, "Anyone with the ID now gets in.", [], free);
  if (!mayChange()) return h("section", { key: "access", class: "rail" }, h("h2", {}, "Settings"), h("dl", { class: "facts" },
    !n.private && "strangerHours" in n && fact("Silent machines", sentence(`Those that got in by themselves keep their place ${stayText(n.strangerHours)}`).slice(0, -1)),
    !n.private && "approvalInRush" in n && fact("When it fills up quickly", n.approvalInRush ? "New machines wait for approval" : "Anyone with the ID still gets in"),
    fact("Broadcasts", n.enableBroadcast ? "Pass to all members" : "Do not pass, other than ARP"),
    "askLinks" in n && fact("Connections", n.askLinks ? "Members are asked how they reach each other" : "Members are not asked how they reach each other"), "requireQuantumSafe" in n && fact("Quantum-safe keys", n.requireQuantumSafe ? "Required" : "Used by members that can"), fact("MTU", h("span", { class: "num" }, String(n.mtu)))));
  const fields = [{ id: title, label: "Name of the network", of: x => x.name }, { id: about, label: "Description", of: x => x.description || "" }, { id: mtu, label: "MTU", of: x => String(x.mtu) }];
  const save = () => run(id, () => sendOver(id, () => ask("GET", path), learnNetwork, fields, async now => {
    const name = typed(title, now.name).trim(), change = {}, size = typed(mtu, String(now.mtu)).trim(), text = typed(about, now.description || "").trim();
    if (!name) throw wrong("Give the network a name.", title);
    if (name !== now.name) change.name = name;
    if ("description" in now && text !== now.description) change.description = text;
    if (size !== String(now.mtu)) { if (!/^\d{1,5}$/.test(size)) throw wrong("Type a number of bytes, such as 1320.", mtu); change.mtu = Number(size); }
    if (Object.keys(change).length) await ask("POST", path, change);
  }), "Saved.", [title, about, mtu]);
  return h("section", { key: "access", class: "rail" }, h("h2", {}, "Access and name"),
    form(id, save,
      h("div", { class: "fields" }, field(id, title, "Name of the network", { saved: n.name, hint: "Members see it." }),
        modern() && field(id, about, "Description", { saved: n.description, lines: true, wide: true, hint: "Only people who control the network see it." }),
        modern() && field(id, mtu, "MTU", { saved: String(n.mtu), digits: true, narrow: true, hint: "In bytes." })),
      meanwhile(id, n, fields, save),
      submit(id, "Save", "Saving…", drafts.has(title) || drafts.has(about) || drafts.has(mtu))),
    h("fieldset", { class: "ticks" }, h("legend", {}, "Who gets in"),
      who(true, "Machines you approve", "Each new machine waits on this page until you let it in."),
      who(false, "Anyone with the network ID", "They get in at once. Machines you put out stay out."),
      rushTick(n, path),
      stayPart(n, path),
      asking === free && question(free, "Anyone with the network ID", `${wait ? `${plural(wait, "machine waits", "machines wait")} for approval now, and ${wait === 1 ? "gets" : "get"} in at once, like every other that has the ID.` : "Nobody waits for approval now, but every machine that has the ID gets in at once."} Whoever came in stays a member when you switch back.`, "Open the network", "Opening it…", openUp),
      came && h("div", { key: "came", class: "notice", role: "status" }, h("p", {}, h("strong", {}, `${plural(came.length, "machine", "machines")} became ${came.length === 1 ? "a member" : "members"} while the network was open: `),
        came.slice(0, 20).map((a, i) => { const m = members.get(n.id)?.list.find(x => x.address === a); return [i > 0 && ", ", m && seen(m.name) ? [named(m.name), " ", code(a)] : code(a)]; }), came.length > 20 && ` and ${came.length - 20} more`, ". Each stays in until you put it out."),
        h("div", { class: "row" }, button("Close", () => { cameIn.delete(n.id); focusNext = `ask-${n.id}`; draw(); }, { id: `came-${n.id}`, about: "this notice" })))),
    h("fieldset", { class: "ticks" }, h("legend", {}, "Broadcasts"),
      tick(`broadcast-${n.id}`, "Pass broadcasts to all members", "Some programs find each other with them, such as games and printers. Without them there is less traffic. Finding addresses with ARP always works.",
        n.enableBroadcast, on => ask("POST", path, { enableBroadcast: on }), on => on ? "Broadcasts pass." : "Broadcasts are stopped.")),
    "askLinks" in n && h("fieldset", { class: "ticks" }, h("legend", {}, "Connections"),
      tick(`ask-links-${n.id}`, "Ask members how they reach each other", "Once a minute each then says whom it has talked to, which way and how well that works, and why a pair needs a heart. You see who talks to whom. Every member can see that you ask, and each machine can refuse.",
        n.askLinks, on => ask("POST", path, { askLinks: on }), on => on ? "Members are asked. Their answers come within a minute or two." : "Members are not asked any more.")),
    "requireQuantumSafe" in n && h("fieldset", { class: "ticks" }, h("legend", {}, "Recorded traffic"),
      tick(`quantum-${n.id}`, "Require quantum-safe keys", "Members make them by themselves, against somebody who records traffic now and has a quantum computer later. When they are required, the network is off on a machine whose Vein is too old for them.",
        n.requireQuantumSafe, on => ask("POST", path, { requireQuantumSafe: on }), on => on ? "Quantum-safe keys are required now." : "Members with an older Vein can talk again.")),
    limitPart(n, path));
}

/** After how long without news a member stops. */
const LIMITS = [0, 24, 168, 720], limitText = hours => !hours ? "Never" : hours % 24 ? plural(hours, "hour", "hours") : plural(hours / 24, "day", "days");
function limitPart(n, path) {
  if (!("limitHours" in n)) return null;
  const id = `limit-${n.id}`, now = turned.has(id) ? turned.get(id) : n.limitHours, all = LIMITS.includes(now) ? LIMITS : [...LIMITS, now].sort((a, b) => a - b);
  // As above: the last one that the arrow keys choose counts. One that is refused goes back to what is so.
  const save = async () => {
    const want = turned.get(id);
    await run(id, () => ask("POST", path, { limitHours: want }), want ? `A machine that hears nothing for ${limitText(want)} leaves the network until it does.` : "No machine leaves the network because it hears nothing.");
    if (turned.get(id) !== want) return save();
    turned.delete(id); draw();
  };
  return h("fieldset", { class: "ticks" }, h("legend", {}, "Machines that hear nothing"),
    h("div", { class: "field" }, h("label", { for: id }, "Leave the network after"),
      h("select", { id, value: String(now), "aria-describedby": `${id}-hint`, onchange: e => { turned.set(id, Number(e.target.value)); if (!busy.has(id)) save(); } }, all.map(x => h("option", { key: String(x), value: String(x) }, limitText(x)))),
      h("p", { class: "hint", id: `${id}-hint` }, "A machine that reaches neither this controller nor another member with news does not hear whom you put out. With a limit it stops after that time. While this controller is off for longer, all machines do. Their clocks have to be right."),
      errorLine(id)));
}

const looks = new Map();              // network id -> { range, says }: what the node says that another range would change
const KIND = { member: "Member", expected: "Not here yet", away: "Put out", route: "Route", nameServer: "Name server", rule: "Rule" };

/** Another range moves every member at once, so the node says first what will change, and then does that and nothing else. */
function rangePart(n) {
  if (!mayChange() || !modern()) return null;
  const path = `/controller/network/${n.id}`, id = `range-${n.id}`, to = `range-to-${n.id}`, title = `range-look-${n.id}`, go = `range-go-${n.id}`, whole = `range-all-${n.id}`;
  const want = typed(to, n.subnet).trim(), look = looks.get(n.id), v = look && look.range === want ? look.says : null;
  const see = () => run(id, async () => {
    if (!cidr(want)) throw wrong("Type a range such as 10.1.2.0/24.", to);
    if (want === n.subnet) throw wrong("This is the range that the network has.", to);
    errors.delete(go);
    looks.set(n.id, { range: want, says: await ask("POST", `${path}/subnet`, { subnet: want }) });
  }, null, [], title);
  const stop = () => { looks.delete(n.id); drafts.delete(to); errors.delete(go); focusNext = to; draw(); };
  const move = () => run(go, async () => { await ask("POST", path, { subnet: v.to, plan: v.plan }); looks.delete(n.id); }, `The network has the range ${v.to} now.`, [to], to);
  const answer = () => {
    const old = v.revision !== n.revision, again = old || errors.has(go), clash = sharing(v.to, n.id), shown = open.has(whole) ? v.changes : v.changes.slice(0, SOME);
    const since = old && h("p", { key: "old", role: "status" }, "Something in the network has changed since. Look again before you go on."), look = button("Look again", see, { id: `${go}-again`, busy: busy.has(id) });
    if (v.problems.length) return h("div", { key: "look", class: "notice bad" }, h("h3", { id: title, tabindex: "-1" }, "This cannot be done yet"),
      h("ul", {}, v.problems.slice(0, 50).map(p => h("li", {}, sentence(clean(p, 500))))), v.problems.length > 50 && h("p", {}, `And ${v.problems.length - 50} more.`),
      since, old && h("div", { class: "row" }, look));
    return h("div", { key: "look", class: "look" }, h("h3", { id: title, tabindex: "-1" }, `What ${v.to} changes`),
      h("p", {}, `This is for revision ${v.revision} of the network. Members that are on have their new address within seconds, and the old one is gone then. The IPv6 addresses stay, so the machines remain reachable.`),
      clash.length > 0 && h("p", { key: "clash", class: "notice", role: "status" }, "This range overlaps with that of ", listed(clash), ". A machine that is on both can reach only one of them there."),
      shown.length ? table("What changes", ["What", "Now", "Then"], shown.map((c, i) => h("tr", { key: String(i), role: "row" }, cell("", h("div", { class: "stack" }, c.address ? seen(c.name) ? named(c.name) : code(c.address) : KIND[c.kind], c.address && c.kind !== "member" && h("span", { class: "soft" }, KIND[c.kind]))),
        cell("Now", code(c.from)), cell("Then", code(c.to))))) : h("p", {}, "Nobody gets another address."),
      v.changes.length > shown.length && h("div", { class: "row" }, h("p", { class: "soft" }, `These are the first ${SOME} of ${v.changes.length}.`), button("Show all", () => { open.add(whole); draw(); }, { id: whole })),
      since,
      h("div", { class: "row" }, again ? look : button(busy.has(go) ? "Changing it…" : "Change the range", move, { id: go, class: "danger", busy: busy.has(go) }), button("Cancel", stop, { id: `${go}-no` })), errorLine(go));
  };
  return h("section", { key: "range", class: "rail" }, h("div", { class: "head" }, h("h2", {}, "IPv4 range"),
      h("p", { class: "soft" }, "Change it when another network has the same one, or when it is full. Each member keeps the last part of its address. You see what changes first.")),
    form(id, see, h("div", { class: "fields" }, field(id, to, "IPv4 range", { mono: true, saved: n.subnet, hint: "Pick one that no network around the members uses." })),
      submit(id, "See what changes", "Looking…", want !== n.subnet && !v)),
    v && answer());
}

function routesPart(n, list) {
  const path = `/controller/network/${n.id}`, id = `route-${n.id}`, to = `to-${n.id}`, via = `via-${n.id}`;
  if (!mayChange() && !n.routes.length) return null;
  // The list as it is at this moment, because somebody else may have added a route too.
  const change = f => ask("GET", path).then(now => ask("POST", path, { routes: f(now.routes) }));
  // What the gateways say of themselves. Older nodes do not know.
  const tells = "gateways" in n, forwards = new Map((n.gateways || []).map(g => [g.via, g.forwards])), all = problem ? [] : [...forwards.values()];
  const does = via => ({ true: live("good", "Forwards"), false: live("bad", "Does not forward") })[forwards.get(via)] || live("off", "Forwarding not known");
  return h("section", { key: "routes", class: "rail" }, h("div", { class: "head" }, h("h2", { id: "routes", tabindex: "-1" }, "Routes"),
      h("p", { class: "soft" }, "A route tells members which one of them leads to other addresses, such as the LAN of an office. Each member decides what it takes: public ranges and 0.0.0.0/0 only where its user allows them.")),
    n.routes.length > 0 && table("Routes", ["To", "Through", ...mayChange() ? [""] : []], n.routes.map(r => h("tr", { key: r.target, role: "row" }, cell("To", code(r.target)), cell("Through", r.via ? h("div", { class: "stack" }, h("span", {}, code(r.via), memberAt(list, r.via)), tells && does(r.via)) : "The network itself"),
      mayChange() && h("td", { class: "act", role: "cell" }, button("Remove", () => run(id, () => change(list => list.filter(x => x.target !== r.target)), `The route to ${r.target} is gone.`, [], "routes"), { about: `the route to ${r.target}`, busy: busy.has(id) }))))),
    all.includes(false) && h("p", { key: "stuck" }, "A machine that does not forward drops all that comes for these addresses. ", h("code", {}, "vein status"), " on that machine says how to turn it on."),
    all.includes(null) && h("p", { key: "unknown", class: "soft" }, "Where it is not known, no member with that address has said it in the last three minutes. The machine may be off, have an older Vein, or not want to say. One behind a bridge never says it."),
    mayChange() && form(id, () => run(id, async () => {
      const target = typed(to).trim(), through = typed(via).trim();
      if (!target) throw wrong("Type the range that the route leads to, such as 192.168.50.0/24.", to);
      await change(list => [...list, { target, via: through || null }]);
    }, "Members get the new route now.", [to, via], to),
      h("div", { class: "fields" }, field(id, to, "To", { mono: true, example: "192.168.50.0/24", hint: "A range of addresses." }),
        field(id, via, "Through", { mono: true, list: `ips-${n.id}`, hint: "The IPv4 address of the member that leads there." })),
      h("datalist", { id: `ips-${n.id}` }, list.filter(m => m.authorized && m.ipAssignments.length).slice(0, 200).map(m => h("option", { value: m.ipAssignments[0] }, clean(m.name)))),
      submit(id, "Add route", "Adding…", drafts.has(to))));
}
const memberAt = (list, ip) => { const m = list.find(x => x.ipAssignments[0] === ip); return m && seen(m.name) ? h("span", { class: "soft" }, " ", named(m.name)) : null; };

/** The name servers that somebody runs. */
const theirs = n => n.dns.builtIn ? "" : n.dns.servers.join(", ");

function dnsPart(n, list) {
  const path = `/controller/network/${n.id}`, id = `dns-${n.id}`, domain = `domain-${n.id}`, servers = `servers-${n.id}`, off = `dnsoff-${n.id}`;
  if (!mayChange()) return n.dns.domain && h("section", { key: "dns", class: "rail" }, h("h2", {}, "Names"), h("dl", { class: "facts" }, fact("Domain", code(n.dns.domain)), fact("Name servers", n.dns.builtIn ? "None needed. Each machine answers itself" : code(n.dns.servers.join(", ")))));
  const fields = [{ id: domain, label: "Domain", of: x => x.dns.domain }, { id: servers, label: "Name servers", of: x => theirs(x) }];
  const save = () => run(id, () => sendOver(id, () => ask("GET", path), learnNetwork, fields, async now => {
    const d = typed(domain, now.dns.domain).trim(), s = typed(servers, theirs(now)).split(/[\s,]+/).filter(Boolean);
    if (!d) throw wrong("Type the domain, such as lab.example.", domain);
    await ask("POST", path, { dns: { domain: d, servers: s } });
  }), "Saved. Members use these names where it is allowed.", [domain, servers]);
  const example = list.find(m => m.dnsName), shared = list.filter(m => m.dnsNameShared).map(m => clean(m.name));
  return h("section", { key: "dns", class: "rail" }, h("div", { class: "head" }, h("h2", {}, "Names"), h("p", { class: "soft" }, "A member called nas is found as nas and the domain, on machines that allow it. They look up nothing else here.",
      example && [" Here that is, for one, ", h("code", {}, example.dnsName), "."])),
    shared.length > 0 && h("p", { class: "notice" }, "More than one member has the name ", named(shared[0]), ", so none of them is found by it. Rename all but one."),
    form(id, save,
      h("div", { class: "fields" }, field(id, domain, "Domain", { mono: true, saved: n.dns.domain, example: "home.internal", hint: "One that ends in .internal is nobody's on the internet." }), field(id, servers, "Name servers", { mono: true, saved: theirs(n), hint: "Leave this empty, and each machine answers for the names of members itself. For a name server of your own, 1 to 4 IP addresses with commas between them." })),
      meanwhile(id, n, fields, save),
      h("div", { class: "row" }, submit(id, "Save names", "Saving…", drafts.has(domain) || drafts.has(servers)),
        n.dns.domain && button("Turn off", () => run(id, () => ask("POST", path, { dns: { domain: "", servers: [] } }), "The network has no names now.", [domain, servers]), { id: off, about: "names", busy: busy.has(id) }))));
}

const RULES = `# Laptops may open connections to the web servers, and ping them
accept tcp from @laptops to @servers dport 443
accept icmp from @laptops to @servers

# A machine that is in no group may do nothing
drop from @none

# Nobody may use telnet
drop tcp dport 23`;
const GRAMMAR = `accept|drop [arp|ipv4|ipv6|ethertype 0xNNNN] [tcp|udp|icmp|icmp6|proto N] [syn]
            [from @GROUP] [from RANGE] [to @GROUP] [to RANGE] [sport A[-B]] [dport A[-B]]`;

const ruleOf = line => line.replace(/#.*/, "").trim().split(/\s+/).join(" ");
/** Whether there is a bare `drop`. It fits everything, so it ends the list, and only what a rule before it allows passes. */
const closes = text => text.split("\n").some(x => ruleOf(x) === "drop");
/** The same rules, for a network where nobody reaches anybody by default, or everybody does. */
function started(text, closed) {
  if (closed === closes(text)) return text;
  return closed ? [text.trimEnd(), "drop"].filter(Boolean).join("\n") : text.split("\n").filter(x => ruleOf(x) !== "drop").join("\n").trimEnd();
}
const STARTS = [[false, "Everybody reaches everybody", "Rules say what does not pass."],
  [true, "Nobody reaches anybody until a rule allows it", "Rules say what passes. Answers come back by themselves, and machines still find each other. Update Vein on every machine first, since an older one lets no answers back."]];
const startPart = (name, legend, closed, pick) => h("fieldset", { class: "ticks" }, h("legend", {}, legend), STARTS.map(([on, label, hint]) => h("div", { key: String(on), class: "tick" },
  h("input", { type: "radio", id: `${name}-${on ? "closed" : "open"}`, name, checked: closed === on, "aria-describedby": `${name}-${on}-hint`, onchange: () => pick(on) }),
  h("label", { for: `${name}-${on ? "closed" : "open"}` }, label), h("p", { class: "hint", id: `${name}-${on}-hint` }, hint))));

function groupsPart(n, list) {
  if (!n.groups || (!mayChange() && !n.groups.length)) return null;
  const path = `/controller/network/${n.id}`, id = `group-${n.id}`, name = `new-group-${n.id}`;
  // The list as it is at this moment, because somebody else may have added a group too.
  const change = f => ask("GET", path).then(now => ask("POST", path, { groups: f(now.groups.map(g => g.name)) }));
  const row = g => {
    const cellId = `group-name-${n.id}-${g.name}`, gone = `group-gone-${n.id}-${g.name}`, inside = list.filter(m => m.groups?.includes(g.name));
    const [press, asks] = careful(gone, "Remove", `${g.members ? `${plural(g.members, "machine is", "machines are")} in @${g.name}, and ${g.members === 1 ? "loses" : "lose"} it.` : `Nobody is in @${g.name}.`} The machines stay on the network.`, "Remove the group", "Removing it…",
      () => run(gone, () => change(all => all.filter(x => x !== g.name)), `The group @${g.name} is gone.`, [], "groups"), `the group ${g.name}`), below = mayChange() && belowRow(gone, 3, asks);
    return [h("tr", { key: g.name, role: "row", class: below ? "shown" : undefined },
      cell("Group", mayChange() ? inPlace(cellId, `the name of the group ${g.name}`, g.name, `@${g.name}`, { mono: true }, async () => (await ask("GET", path)).groups.some(x => x.name === g.name) ? g.name : "", to => ask("POST", path, { renameGroup: { name: g.name, to } })) : code(`@${g.name}`)),
      cell("Machines", inside.length ? h("span", {}, inside.slice(0, 5).map((m, i) => [i > 0 && ", ", seen(m.name) ? named(m.name) : code(m.address)]), inside.length > 5 && ` and ${inside.length - 5} more`) : "Nobody"),
      mayChange() && h("td", { class: "act", role: "cell" }, press)), below];
  };
  return h("section", { key: "groups", class: "rail" }, h("div", { class: "head" }, h("h2", { id: "groups", tabindex: "-1" }, "Groups"),
      h("p", { class: "soft" }, "Rules can name a group, so a machine that comes into it needs no rule of its own. You put a machine into groups under “More” in the list of members.")),
    n.groups.length > 0 && table("Groups", ["Group", "Machines", ...mayChange() ? [""] : []], n.groups.flatMap(row).filter(Boolean)),
    mayChange() && form(id, () => run(id, async () => {
      const x = typed(name).trim().replace(/^@/, "").toLowerCase();
      if (!x) throw wrong("Type a name, such as laptops.", name);
      if (n.groups.some(g => g.name === x)) throw wrong("There is such a group already.", name);
      await change(all => [...all, x]);
    }, "The group is there. Put machines into it under “More” in the list of members.", [name], name),
      h("div", { class: "fields" }, field(id, name, "New group", { mono: true, example: "laptops", hint: "Small letters, digits, - and _." })),
      submit(id, "Add group", "Adding…", drafts.has(name))));
}

/** The groups of one member, each a box. */
function groupTicks(n, m) {
  if (!m.groups || !n.groups?.length) return null;
  const path = memberPath(n.id, m.address), who = whoIs(m);
  return h("fieldset", { key: "groups", class: "ticks" }, h("legend", {}, "Groups"), n.groups.map(g => tick(`in-${m.address}-${g.name}`, `@${g.name}`, "", m.groups.includes(g.name),
    async on => { const now = await ask("GET", path); return ask("POST", path, { groups: on ? [...now.groups, g.name] : now.groups.filter(x => x !== g.name) }); },
    on => on ? `${who} is in @${g.name} now.` : `${who} is not in @${g.name} any more.`)));
}

const tried = new Map();              // network id -> { asked, results }: what became of a rule that somebody tried out

/** May one machine open something to another? It goes by the rules in the box, saved or not. */
function tryPart(n, list, text, draft) {
  if (!mayChange() || !n.groups) return null;
  const id = `try-${n.id}`, at = x => `find-try-${x}-${n.id}`, kind = typed(at("kind"), "tcp"), all = list.filter(m => m.authorized && m.identity), lines = text.split("\n");
  const asked = JSON.stringify([typed(at("from")), typed(at("to")), kind, kind === "ping" ? "" : typed(at("port")), text]), last = tried.get(n.id), results = last && last.asked === asked ? last.results : null;
  // Lines without a rule are not counted by the node.
  const lineOf = number => lines.map((x, i) => ruleOf(x) && i + 1).filter(Boolean)[number - 1];
  const find = x => {
    const word = typed(at(x)).trim(), found = all.filter(m => [m.name, clean(m.name), m.address, m.ipAssignments[0]].includes(word));
    if (!word) throw wrong(x === "from" ? "Say which machine begins." : "Say which machine it wants to reach.", at(x));
    if (found.length !== 1) throw wrong(found.length ? "More than one machine has this name. Type its address." : "No member has this name or address.", at(x));
    return found[0].address;
  };
  const go = () => run(id, async () => {
    const body = { from: find("from"), to: find("to"), protocol: kind }, port = typed(at("port")).trim();
    if (kind !== "ping") { if (!/^\d{1,5}$/.test(port) || port < 1 || port > 65535) throw wrong("Type a port from 1 to 65535.", at("port")); body.port = Number(port); }
    const says = await ask("POST", `/controller/network/${n.id}/test`, { ...body, ...draft && { rules: lines } });
    tried.set(n.id, { asked, results: says.results });
  }, null, [], null);
  const why = (number, rule) => number ? [`Line ${lineOf(number)} decides: `, code(clean(rule))] : "No rule is about it";
  return h("div", { key: "try", class: "stack" }, h("h3", {}, "Try it out"), h("p", { class: "soft" }, "May one machine open this to another? Nothing is sent. ", draft && "It goes by the rules above, which are not saved yet."),
    form(id, go,
      h("div", { class: "fields" }, field(id, at("from"), "From machine", { list: at("who"), hint: "The name or address of a member." }), field(id, at("to"), "To machine", { list: at("who") }),
        h("div", { key: "kind", class: "field narrow" }, h("label", { for: at("kind") }, "What"), h("select", { id: at("kind"), value: kind, onchange: e => { drafts.set(at("kind"), e.target.value); draw(); } }, [["tcp", "TCP"], ["udp", "UDP"], ["ping", "Ping"]].map(([x, label]) => h("option", { key: x, value: x }, label)))),
        kind !== "ping" && field(id, at("port"), "Port", { digits: true, narrow: true })),
      h("datalist", { id: at("who") }, all.slice(0, 200).map(m => h("option", { key: m.address, value: seen(m.name) ? clean(m.name) : m.address }))),
      submit(id, "Try it", "Trying…", !results)),
    results && h("dl", { key: "said", class: "facts", role: "status" }, results.map(r => fact(r.ip, h("div", { class: "stack" }, h("strong", {}, r.passes ? r.answered ? "Yes" : "It arrives, but no answer comes back" : "No"),
      h("span", {}, why(r.rule, r.text)), r.passes && !r.answered && h("span", {}, "For the answer: ", why(r.answerRule, r.answerText)))))));
}

function rulesPart(n, list) {
  const path = `/controller/network/${n.id}`, id = `rules-${n.id}`, box = `text-${n.id}`, saved = n.rules.join("\n"), text = typed(box, saved);
  const count = text.split("\n").length, bad = errors.get(id), line = bad && bad.line && bad.line <= count ? bad.line : 0, closed = closes(text);
  if (!mayChange()) return n.rules.length > 0 && h("section", { key: "rules", class: "rail" }, h("h2", {}, "Rules"), closed && h("p", {}, "Only what a rule allows passes, and the answers to it."), h("pre", { tabindex: "0", "aria-label": "Rules" }, n.rules.map(r => clean(r)).join("\n")));
  const fields = [{ id: box, label: "Rules", of: x => x.rules.join("\n") }];
  labels.set(box, "Rules");
  const save = () => run(id, () => sendOver(id, () => ask("GET", path), learnNetwork, fields, now => ask("POST", path, { rules: typed(box, now.rules.join("\n")).split("\n") })), r => !r.rules.length ? "No rules: everything passes." : r.closed && r.rules.length === 1 ? "Nobody reaches anybody now." : `${plural(r.rules.length, "rule is", "rules are")} in force.`, [box]).then(() => {
    const e = errors.get(id), area = document.getElementById(box);
    if (!e || !e.line || !area) return;
    const lines = area.value.split("\n"), from = lines.slice(0, e.line - 1).join("\n").length + (e.line > 1 ? 1 : 0);
    area.focus();
    area.setSelectionRange(from, from + (lines[e.line - 1] || "").length);
  });
  return h("section", { key: "rules", class: "rail" }, h("div", { class: "head" }, h("h2", {}, "Rules"), h("p", { class: "soft" }, "What may pass between members, one rule on each line. The first one that fits decides. ", closed ? ["What fits none before the line with only ", h("code", {}, "drop"), " does not pass."] : "What fits none passes.")),
    n.groups && startPart(`start-${n.id}`, "Without a rule", closed, on => { errors.delete(id); keep(box, saved, id)({ target: { value: started(text, on) } }); }),
    form(id, save,
      h("label", { for: box, class: "unseen" }, "Rules, one on each line"),
      h("div", { class: "rules" },
        h("div", { class: "gutter", "aria-hidden": "true" }, Array.from({ length: Math.max(count, 5) }, (_, i) => h("span", { class: i + 1 === line ? "wrong" : undefined }, String(i + 1)))),
        h("div", { class: "paper" }, line > 0 && h("div", { key: "stripe", class: "stripe", "data-line": String(line) }),
          h("textarea", { key: "text", id: box, rows: String(Math.max(count, 5)), wrap: "off", spellcheck: "false", autocapitalize: "off", autocomplete: "off", value: text, placeholder: "drop tcp dport 23",
            "aria-invalid": bad ? "true" : undefined, "aria-describedby": bad ? `${id}-error` : undefined, oninput: e => { errors.delete(id); keep(box, saved, id)(e); } }))),
      meanwhile(id, n, fields, save),
      h("div", { class: "row" }, submit(id, "Save rules", "Saving…", drafts.has(box)), drafts.has(box) && button("Undo changes", () => { drafts.delete(box); errors.delete(id); focusNext = box; draw(); }), h("span", { class: "hint" }, "Comments are not kept."))),
    h("details", { open: open.has("grammar"), ontoggle: e => { if (e.target.open) open.add("grammar"); else open.delete("grammar"); } }, h("summary", {}, "How to write rules"),
      h("div", { class: "stack" }, h("pre", { tabindex: "0", "aria-label": "An example" }, RULES), h("p", {}, "All words that a rule may have, in this order. A group is about the machine that sends or gets something, whatever address it uses, and what is behind a bridge counts as the bridge. ", h("code", {}, "@none"), " stands for all that are in no group. ", h("code", {}, "syn"), " fits the first packet of a TCP connection."), h("pre", { tabindex: "0", "aria-label": "The grammar" }, GRAMMAR))),
    tryPart(n, list, text, drafts.has(box)));
}

/** Who changed what, the newest first. `id` is a network, or "all" or "users". The words come from the node or the console. */
function logPart(id, title, about) {
  const key = `log-${id}`, whole = `${key}-all`, log = logs.get(id), list = log && log.list, shown = open.has(whole) ? list : list && list.slice(0, 50);
  const who = r => r.from === "user" ? named(r.by) : r.from === "invite" ? h("span", { class: "soft" }, "An invite of ", named(r.by)) : h("span", { class: "soft" }, { command: "The command line", date: "Its end date" }[r.from] || "A program");
  const where = r => hosted.some(n => n.id === r.network) ? h("a", { href: `#hosted/${r.network}` }, seen(r.networkName) ? named(r.networkName) : r.network) : seen(r.networkName) ? named(r.networkName) : code(r.network);
  return h("section", { key: "log", class: "rail" }, h("div", { class: "head" }, h("h2", {}, title), h("p", { class: "soft" }, about)),
    h("details", { id: key, open: open.has(key), ontoggle: e => { if (e.target.open === open.has(key)) return; if (e.target.open) { open.add(key); draw(); refresh(); } else { open.delete(key); draw(); } } },
      h("summary", {}, "Show who changed what"),
      open.has(key) && (!log ? h("p", { class: "soft" }, problem ? "It appears when there is an answer again." : "Asking for it…")
        : !list ? h("p", {}, "The node is too old to keep a log of changes. Update Vein there.")
          : !list.length ? h("p", { class: "soft" }, "Nothing has been changed since there is a log.")
            : [table(title, ["When", "Who", ...id === "all" ? ["Network"] : [], "What"], shown.map((r, i) => h("tr", { key: `${list.length - i}-${r.at}`, role: "row" },
              cell("When", when(r.at)), cell("Who", who(r)), id === "all" && cell("Network", where(r)), cell("What", h("p", { class: "lines" }, clean(r.text, 1000, true))))), "log"),
            list.length > shown.length && h("div", { class: "row" }, h("p", { class: "soft" }, `These are the last 50 of ${list.length} changes.`), button("Show all", () => { open.add(whole); draw(); }, { id: whole }))])));
}

/** Deleting is for good, so it takes the name of the network and not only a second click. */
/** Who may give the network another controller. Without a key for that, a stolen or lost controller is the end of it. */
function reignPart(n) {
  if (!("handoverKey" in n)) return null;
  const id = `heir-${n.id}`, line = `heir-key-${n.id}`, sudo = system === "windows" ? "" : "sudo ";
  const save = () => run(id, async () => {
    const want = typed(line).replace(/\s/g, "");
    if (!/^vein-key1\/[0-9a-z]+\/$/i.test(want)) throw wrong("Paste the whole line. It starts with vein-key1/ and ends with a slash.", line);
    await ask("POST", `/controller/network/${n.id}/handover`, { key: want });
  }, "The network has a handover key. Keep handover.json safe.", [line]);
  return h("section", { key: "reign", class: "rail" }, h("div", { class: "head" }, h("h2", {}, "If this controller is lost or stolen"),
      h("p", { class: "soft" }, "A handover key gives the network another controller. Its ID stays, and members follow by themselves.")),
    n.handoverKey ? h("div", { class: "stack" },
      h("dl", { class: "facts" }, fact("Handover key", copied(n.handoverKey, "handover key")), n.handovers > 0 && fact("Handed over", n.handovers === 1 ? "Once" : `${n.handovers} times`)),
      isAdmin() && h("p", {}, "To use it, pick a member that is to be the controller, and run this there. It says how to go on:"),
      isAdmin() && command(`copy-take-${n.id}`, `${sudo}vein net take ${n.id}`))
    : h("div", { class: "stack" },
      h("p", {}, h("strong", {}, "This network has no handover key."), " If the key of this controller is lost or stolen, every machine has to join a new network.", !isAdmin() && " Only an admin of all networks can set one."),
      isAdmin() && h("p", {}, "Make one on another machine, never on this controller. This writes the file handover.json, which you keep secret and safe, and prints a line to paste here:"),
      isAdmin() && command(`copy-heir-${n.id}`, "vein handover init"),
      isAdmin() && form(id, save, h("div", { class: "fields" }, field(id, line, "Line with the handover key", { mono: true, wide: true, hint: "It cannot be changed later, because members keep to the first one." })),
        submit(id, "Set the handover key", "Setting it…", drafts.has(line)))));
}

/** Two controllers with one key: this one has heard that the other is ahead, and waits to be told how to go on. */
function rivalPart(n) {
  if (!n.rival) return null;
  const go = (with_, label, why, done) => careful(`rival-${with_}`, label, why, "Yes, go on", "Going on…", () => run(`rival-${with_}`, () => ask("POST", `/controller/network/${n.id}/rival`, { with: with_ }), done, [], "title"));
  return h("div", { key: "rival", class: "notice stack" },
    h("p", {}, h("strong", {}, "Another controller has the same key as this one, and has signed something newer."), " That was ", when(n.rival.signed), ". Nothing can be changed here until you say how to go on. Members stay on the network meanwhile, with what the other one signed."),
    n.rival.known && n.rival.changes.length > 0 && [h("p", {}, "With that, this would be different here:"), h("ul", {}, n.rival.changes.map((c, i) => h("li", { key: String(i) }, clean(c, 1000, true))))],
    n.rival.known && !n.rival.changes.length && h("p", {}, "It says the same as this one has."),
    !n.rival.known && h("p", {}, "No member has said yet what is in it. That takes a minute after one of them is on."),
    !isAdmin() ? h("p", {}, "Only an admin of all networks can go on here.") : [
      h("p", {}, "Stop the other controller first. Only one of the two may run."),
      n.rival.known && h("div", { key: "theirs" }, go("theirs", "Go on with what the other one has", "This controller takes over all of it. Notes and expected machines that only this one knows stay.", "This controller goes on, with all that the other one had.")),
      h("div", { key: "ours" }, go("ours", "Go on with what this one has", "Members go back to what this controller has. Whoever the other one let in has to be let in again, and whom it put out comes back.", "This controller goes on with what it had."))]);
}

/** A copy says when it was made, as long as nobody knows whether something is missing. */
const copiedPart = n => n.copiedAt > 0 && !n.rival && h("div", { key: "copied", class: "notice" }, h("p", {},
  h("strong", {}, "This network comes from a copy that was made ", when(n.copiedAt), ". "), "No member has said yet that it knows nothing newer. What was changed after the copy may be missing here."));

/** Sends the file and the key for it. The node checks both, and starts again as the controller in the copy. */
async function putBack() {
  const file = document.getElementById("restore-file")?.files[0], key = typed("restore-key").trim(), piece = 131072;
  if (!file) throw wrong("Choose the file with the copy.", "restore-file");
  if (!/^AGE-SECRET-KEY-1[0-9A-Z]{58}$/i.test(key)) throw wrong("Paste the last line of copy.key. It starts with AGE-SECRET-KEY-1.", "restore-key");
  const all = new Uint8Array(await file.arrayBuffer());
  for (let at = 0; at < all.length; at += piece) await ask("POST", "/controller/restore/piece", { at, data: btoa(all.subarray(at, at + piece).reduce((s, b) => s + String.fromCharCode(b), "")) });
  const v = await ask("POST", "/controller/restore", { key });
  return `This is controller ${v.address} in a moment, with ${plural(v.networks, "network", "networks")}, as it was on ${new Date(v.made).toLocaleString()}. Never run the old one beside it.${v.notJoined?.length ? ` The old machine was on ${plural(v.notJoined.length, "network", "networks")} itself. If this one has to be as well, run vein join there.` : ""}`;
}

/** Fetches the newest copy in pieces, and gives it to the browser as a file. */
async function takeCopy() {
  const parts = [];
  let name = "", at = 0, size = 1;
  while (at < size) {
    const p = await ask("GET", `/controller/copy/piece/${at}`), text = atob(p.data);
    if (!text.length || name && p.name !== name) throw wrong("The copy changed while it came. Try again.", "");
    name = p.name; size = p.size; at += text.length;
    parts.push(Uint8Array.from(text, c => c.charCodeAt(0)));
  }
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob(parts, { type: "application/octet-stream" }));
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
}

function copiesPart() {
  if (!copies || !isAdmin() || ofSome()) return null;
  const c = copies, id = "copies", save = () => run(id, async () => {
    const hours = Number(typed("copy-hours", String(c.hours)));
    if (!Number.isInteger(hours) || hours < 1 || hours > 8760) throw wrong("Say how many hours, from 1 to 8760.", "copy-hours");
    await ask("POST", "/controller/copy", { hours });
  }, "Saved.", ["copy-hours"]);
  // Whoever names the key can read the copies, and the page cannot know that it is the owner who clicks.
  const name = word => [command(`copy-name-${word}`, `docker compose exec node vein copy key ${word}`), h("p", { class: "hint" }, "Without the container, run ", h("code", {}, `${system === "windows" ? "" : "sudo "}vein copy key ${word}`), " there.")];
  return h("section", { key: "copies", class: "rail" }, h("div", { class: "head" }, h("h2", {}, "Copies of this controller"),
      h("p", { class: "soft" }, "If this controller breaks, another machine goes on from a copy, and members do nothing for it.")),
    h("div", { class: "stack" },
      c.key ? h("dl", { class: "facts" }, fact("Last copy", c.last ? when(c.last) : "None yet"), fact("Kept in", code(c.folder)), fact("Encrypted for", copied(c.key, "public key")))
        : h("p", {}, h("strong", {}, "No copies are made."), " When the disk of this controller breaks, its networks cannot be changed any more."),
      c.problem && h("p", { class: "notice" }, `The last try failed: ${clean(c.problem)}`),
      !c.key && h("p", {}, "Make a key on another machine, never on this controller. This writes the file copy.key, which you keep secret and safe, and prints a public key:"),
      !c.key && command("copy-init", "vein copy init"),
      !c.key && h("p", {}, "Then name that key where this controller runs, in place of age1… The page cannot do it, because whoever names the key can read the copies:"),
      !c.key && name("age1…"),
      c.key && form(id, save, h("div", { class: "fields" }, field(id, "copy-hours", "Hours between two copies", { digits: true, narrow: true, saved: String(c.hours) })),
        submit(id, "Save", "Saving…", drafts.has("copy-hours"))),
      c.key && h("div", { class: "row" }, button("Make a copy now", () => run("copy-now", () => ask("POST", "/controller/copy/now"), "A copy is being made."), { id: "copy-now", busy: busy.has("copy-now") }),
        c.last > 0 && button("Download the last copy", () => run("copy-get", takeCopy, "The copy is in your downloads."), { id: "copy-get", busy: busy.has("copy-get") })),
      errorLine("copy-now"), errorLine("copy-get"),
      c.key && h("p", { class: "soft" }, "They are on the disk of the controller until you take them elsewhere, or name another directory in vein.conf."),
      c.key && h("details", { open: open.has("copy-other"), ontoggle: e => { if (e.target.open === open.has("copy-other")) return; if (e.target.open) open.add("copy-other"); else open.delete("copy-other"); draw(); } }, h("summary", {}, "Another key, or no more copies"),
        open.has("copy-other") && h("p", {}, "Only an administrator of the machine can do that, with the new key in place of off:"),
        open.has("copy-other") && name("off")),
      c.mayRestore && h("details", { open: open.has("restore"), ontoggle: e => { if (e.target.open === open.has("restore")) return; if (e.target.open) open.add("restore"); else open.delete("restore"); draw(); } }, h("summary", {}, "Put a copy back"),
        open.has("restore") && form("restore", () => run("restore", putBack, said => said, ["restore-key"]),
          h("p", {}, "This node becomes the controller that is in the copy. The key that you paste goes to the console and the node, so do this on the machine itself or over HTTPS, and take it out of your clipboard."),
          h("div", { class: "fields" }, h("div", { key: "restore-file", class: "field" }, h("label", { for: "restore-file" }, "File with the copy"), h("input", { type: "file", id: "restore-file", accept: ".age" })),
            field("restore", "restore-key", "Secret key", { mono: true, wide: true, secret: true, hint: "The last line of copy.key." })),
          submit("restore", "Put it back", "Putting it back…", drafts.has("restore-key"))))));
}

/** After a handover: who still goes by the controller before. */
const followPart = n => n.notFollowed > 0 && h("div", { key: "follow", class: "notice" }, h("p", {},
  h("strong", {}, `${plural(n.notFollowed, "member has", "members have")} not followed yet. `),
  `This controller took the network over. ${n.notFollowed === 1 ? "It goes" : "They go"} on with the one before until this one reaches ${n.notFollowed === 1 ? "it" : "them"}, which it tries again and again. A machine that is off follows when it is back. One with an older Vein has to be updated.`));

function deletePart(n) {
  // A name that nobody can see is not one to type.
  const id = `delete-${n.id}`, sure = `sure-${n.id}`, byName = Boolean(seen(n.name)), stop = () => { asking = ""; drafts.delete(sure); errors.delete(id); focusNext = id; draw(); };
  return h("section", { key: "end", class: "rail" }, h("h2", {}, "Delete the network"),
    asking !== id ? h("div", { class: "row" }, button("Delete this network", () => { asking = id; errors.delete(id); focusNext = sure; draw(); }, { id }))
      : h("div", { class: "ask", role: "group", "aria-label": "Delete this network", onkeydown: e => { if (e.key === "Escape") stop(); } },
        form(id, () => run(id, async () => {
          const said = typed(sure).trim();
          if (byName ? said !== n.name.trim() && said !== clean(n.name).trim() : tidy(said) !== n.id) throw wrong(`${said ? "That is not" : "Type"} the ${byName ? "name" : "ID"} of this network${said ? "" : " first"}.`, sure);
          await ask("DELETE", `/controller/network/${n.id}`);
          await go("#hosted");
        }, `${nameOf(n)} is deleted.`, [sure], "title"),
          h("p", {}, "Nobody can be let into it or put out of it any more, and it does not come back. Members lose it at once. One that is off now loses it when it comes back, if this controller still answers it then."),
          h("div", { class: "fields" }, field(id, sure, `${byName ? "Name" : "ID"} of the network to delete`, { hint: ["Type ", h("strong", {}, labelOf(n)), " to go on."] })),
          h("div", { class: "row" }, h("button", { key: "submit", type: "submit", class: "danger", "aria-disabled": busy.has(id) ? "true" : undefined }, busy.has(id) ? "Deleting…" : "Delete it for good"), button("Cancel", stop, { id: `${id}-no` })))));
}

function networkView(id) {
  const n = hosted.find(x => x.id === id), m = members.get(id);
  const back = h("p", {}, h("a", { href: "#hosted" }, "All networks"));
  if (!n) return [back, h("div", { class: "blank" }, h("h1", { id: "title", tabindex: "-1" }, "This network is not here"), h("p", {}, ofSome() ? "It is not one that you manage, or it has been deleted." : `${HERE} does not run a network with this ID. It may have been deleted.`))];
  const list = m ? m.list : null, on = list ? list.filter(x => x.authorized && howIs(x).rank >= 2e15).length : 0, clash = sharing(n.subnet, id);
  const glance = (name, ...value) => h("div", { key: name }, h("dt", {}, name), h("dd", {}, value));
  // Before the button that says whether it is open.
  const adding = addPart(n, list);
  return [
    h("div", { class: "head" }, back, h("div", { class: "row apart" }, h("h1", { id: "title", tabindex: "-1", class: "name" }, labelOf(n)), addButton(n)), n.description && h("p", { class: "soft lines" }, clean(n.description, 500, true))),
    h("dl", { class: "glance" }, glance("Network ID", copied(n.id, "network ID")), glance("Range", code(n.subnet)), glance("Who gets in", getsIn(n)),
      glance("Members", h("span", { class: "num" }, `${n.authorizedMembers} in${list && !problem ? `, ${on} online` : ""}`)), linksGlance(n)),
    clash.length > 0 && h("p", { class: "notice" }, "The range overlaps with that of ", listed(clash), ". A machine that is on both can reach only one of them there.", mayChange() && modern() && " You can change it below."),
    rivalPart(n), copiedPart(n),
    followPart(n),
    adding,
    rushPart(n, list),
    crowdPart(n),
    list ? [waitingPart(n, list), membersPart(n, list), silentPart(n, list), awayPart(n, list), linksPart(n)] : h("p", { class: "soft" }, problem ? "The members appear when the node answers again." : "Asking for the members…"),
    aboutPart(n), rangePart(n), routesPart(n, list || []), dnsPart(n, list || []), groupsPart(n, list || []), rulesPart(n, list || []), reignPart(n), logPart(n.id, "Changes", "Who let a machine in, put it out or changed something here, and when."), isAdmin() && deletePart(n),
  ];
}

// ---- Peers ----

const ROLES = { AORTA: "Heart of the aorta", ARTERY: "Heart of an artery", HEART: "Heart set by hand", NODE: "Not on a network with us" };

function peersView() {
  const hearts = peers.filter(p => p.role !== "NODE"), others = peers.filter(p => p.member || p.role === "NODE").sort((a, b) => b.online - a.online || a.name.localeCompare(b.name) || a.address.localeCompare(b.address));
  // A machine can be both, and is then in both lists.
  const rows = (list, asHeart) => list.slice(0, 300).map((p, i) => h("tr", { key: p.address || `new-${i}`, role: "row" },
    cell("", h("div", { class: "stack" }, seen(p.name) && named(p.name), asHeart || !p.member ? h("span", {}, ROLES[p.role]) : !seen(p.name) && h("span", { class: "soft" }, "No name"), h("code", { class: "soft" }, p.address || "Address not known yet"))),
    cell("IPv4 address", p.ipAssignments.length ? p.ipAssignments.map(a => h("div", {}, code(a))) : "–"), cell("Path", h("div", { class: "stack" }, pathOf(p), quantumOf(p))), cell("Round trip", h("span", { class: "num" }, p.online ? delay(p) : "–")),
    cell("Traffic", h("span", { class: "num" }, `${amount(p.rxBytes)} in, ${amount(p.txBytes)} out`))));
  const head = ["Name", "IPv4 address", "Path", "Round trip", "Traffic"];
  return [
    h("div", { class: "head" }, h("h1", { id: "title", tabindex: "-1" }, "Peers"),
      h("p", { class: "soft" }, "Machines the controller talks to. A direct path is the fastest. When routers in between do not allow one, traffic goes through a heart, which cannot read it.")),
    h("section", {}, h("h2", {}, "Machines"), others.length ? table("Machines", head, rows(others, false))
      : h("div", { class: "blank" }, h("p", {}, !full() ? "The controller talks to no other machine now." : networks.some(n => n.status === "OK") ? "Nobody else is on your networks yet. Send a network ID to another machine and join there." : "Other machines appear here once this one is on a network with them."),
        full() && !networks.length && h("a", { href: "#networks" }, "Join a network"))),
    h("section", {}, h("h2", {}, "Hearts"), hearts.length ? table("Hearts", head, rows(hearts, true))
      : h("div", { class: "blank" }, h("p", {}, status.isHeart ? `${HERE} is a heart itself, and knows no other.` : `${HERE} knows no heart. Hearts are servers that introduce machines to each other, so it needs at least one.`), !status.isHeart && full() && h("a", { href: "#arteries" }, "Add hearts with an artery"))),
  ];
}

// ---- Arteries ----

function arteriesView() {
  return [
    h("div", { class: "head" }, h("h1", { id: "title", tabindex: "-1" }, "Arteries"),
      h("p", { class: "soft" }, "An artery is a list of hearts that somebody runs, perhaps you. Hearts are servers that introduce machines to each other. A machine grafted to an artery uses its hearts beside those it has.")),
    mayChange() && form("graft", () => run("graft", async () => {
      let id = tidy(typed("graft-id")), seed = typed("graft-seed").trim();
      if (!ADDRESS.test(id)) throw wrong(id ? `The ID of an artery has 16 characters. This ${id.length === 16 ? "has one that no ID has" : `has ${id.length}`}.` : "Type the ID of the artery.", "graft-id");
      return ask("POST", `/artery/${id}`, seed ? { seed } : {});
    }, m => m.waiting ? "Asking for the artery. It appears below when it arrives." : "This machine is grafted to the artery now.", ["graft-id", "graft-seed"], "graft-id"),
      h("div", { class: "fields" }, field("graft", "graft-id", "Artery ID", { mono: true, hint: "16 characters." }),
        field("graft", "graft-seed", "Where to get it", { mono: true, wide: true, example: "KEY@HOST:PORT", hint: ["One of its hearts, as ", code("KEY@HOST:PORT"), ". If this machine has a heart already, the address of the artery's heart is enough. Leave it empty if you put the file into arteries.d."] })),
      submit("graft", "Graft", "Asking…")),
    arteries.length ? h("section", {}, h("h2", { class: "unseen" }, "Arteries of this machine"), h("ul", { class: "items" }, arteries.map(m => {
      const id = `sever-${m.id}`, [press, asks] = careful(id, "Stop using it", "This machine forgets the artery and its hearts. Without another heart it cannot find other machines.", "Stop using it", "Stopping…", () => run(id, () => ask("DELETE", `/artery/${m.id}`), "This machine is no longer grafted to the artery.", [], "graft-id"), `artery ${m.id}`);
      return h("li", { key: m.id }, h("div", { class: "stack" }, h("h2", {}, "Artery ", code(m.id)), m.waiting ? live("wait", "Has not arrived yet") : live("good", "In use")),
        m.waiting && h("p", { class: "notice" }, m.seed ? ["Asking ", code(m.seed), " for it. Check that this machine is on, that UDP reaches it, and that it is grafted to the artery itself."] : "Nobody has been named to get it from. Name one of its hearts above."),
        m.hearts.length > 0 && table(`Hearts of artery ${m.id}`, ["Heart", "Where", "Answers"], m.hearts.map(r => {
          const p = peers.find(x => x.address === r.address);
          return h("tr", { key: r.address, role: "row" }, cell("", code(r.address)), cell("Where", r.stableEndpoints.map(e => h("div", {}, code(e)))),
            cell("Answers", problem ? "Not known now" : r.address === status.address ? HERE : p && p.online ? h("span", { class: "num" }, `Yes, in ${delay(p)}`) : "Not now"));
        })),
        mayChange() && [h("div", { class: "row" }, press), asks]);
    }))) : h("div", { class: "blank" }, h("h2", {}, "No arteries"), h("p", {}, "If somebody runs hearts for you, they give you an ID and a place to get the artery from. You can also make one of your own."), arterySteps()),
  ];
}

// ---- This machine ----

function machineView() {
  return [
    h("div", { class: "head" }, h("h1", { id: "title", tabindex: "-1" }, HERE), online()),
    h("dl", { class: "facts" },
      fact("Address", copied(status.address, "address of the controller"), h("p", { class: "hint" }, "The ID of every network it runs starts with it.")),
      fact("Key", copied(status.publicIdentity, "key"), h("p", { class: "hint" }, "Others need it, with a public address and the port, to use it as a heart: ", code("KEY@HOST:PORT"), ".")),
      fact("Hearts", status.isHeart ? `${HERE} is a heart. ` : "", status.hearts ? `${status.heartsOnline} of ${status.hearts} answer` : status.isHeart ? "" : "None"),
      fact("Members reached", `${status.direct} directly, ${status.relayed} through a heart`),
      fact("Port", `${status.port}, UDP. Other machines reach it better if the router forwards it.`),
      fact("Router", status.mappedEndpoint ? `Forwards ${status.mappedEndpoint} to the controller.` : status.portMapping === "off" ? "Not asked to forward the port, because vein.conf says so." : `The port is not forwarded: ${clean(status.portMapping)}.`),
      status.tcpFallbackActive && fact("UDP", `Blocked here. ${HERE} reaches its hearts over TCP, which is slower.`),
      // A node from before this has no `newer`, and one that has heard nothing has no `newest`.
      fact("Version", status.version, status.newer?.newest && h("p", { class: "hint" }, sentence(clean(status.newer.line, 300))))),
  ];
}
const online = () => problem ? state("off", "No answer") : status.online ? state("good", status.isHeart ? "Online, serves as a heart" : "Online") : status.hearts ? state("bad", "Offline: no heart answers") : state("wait", "Has no heart");

// ---- Who may use the console ----

/** Takes in who is signed in, at the start and after a login. */
function enter(s) {
  // Somebody else does not get to see what the one before was typing.
  if (session && session.user !== s.user) forgetAll();
  else if (session && session.role !== "viewer" && s.role !== "admin" && s.role !== session.role) {
    const lost = unsaved();
    demoted = lost.map(id => ({ what: fullLabel(id), text: drafts.get(id) }));
    for (const id of lost) drafts.delete(id);
    cells.clear(); asking = "";
  } else if (s.role === "admin" && demoted && !demoted.length) demoted = null;
  session = s; sessionAt = performance.now(); loginSays = "";
  if (problem === "login") problem = "";
  if (!onLoginPath()) return;
  const to = wayBack();
  if (to) location.replace(to); else history.replaceState(null, "", `./${location.hash}`);
}

/** What a field is called, and whose it is. */
function fullLabel(id) {
  const label = labels.get(id) || "Text", n = hosted.find(x => id.endsWith(x.id));
  if (n) return `${label}, ${nameOf(n)}`;
  const m = [...members.values()].flatMap(x => x.list).find(x => id.endsWith(x.address));
  return m && !label.includes(whoIs(m)) ? `${label}, ${whoIs(m)}` : label;
}

function forgetAll() {
  status = null; users = null; networks = []; peers = []; arteries = []; hosted = []; peerAt = new Map(); ways = null; asking = ""; demoted = null;
  for (const x of [members, drafts, began, labels, turned, leaving, opened, cameIn, errors, open, cells, made, greeted, logs, secrets]) x.clear();
  peersAt = waysAt = usersAt = -Infinity;
}

const onLoginPath = () => /\/login$/.test(location.pathname);

/** Where the login was asked for, if that is a place on this site. Anybody can put anything into a link. */
function wayBack() {
  const to = new URLSearchParams(location.search).get("to");
  // Somebody opened the login itself.
  if (to === null) return location.hash ? "" : new URL("../", location.href).href;
  if (!/^\/(?![/\\])[\x21-\x7e]*$/.test(to)) return "";
  const at = new URL(to, location.origin);
  // The browser keeps what follows the # to itself when it is sent here.
  if (!at.hash) at.hash = location.hash;
  // As a whole address, because a path may start with two slashes once its dots are worked out.
  return at.origin === location.origin && !/\/login$/.test(at.pathname) ? at.href : "";
}

function signIn() {
  if (waitUntil > performance.now()) return;
  run("login", async () => {
    const user = typed("login-user", session ? session.user : "").trim(), password = typed("login-password");
    if (!user) throw wrong("Type your name.", "login-user");
    if (!password) throw wrong("Type your password.", "login-password");
    const r = await reach("login", { method: "POST", body: JSON.stringify({ user, password }) });
    if (r.status === 429) {
      const s = Number(r.headers.get("Retry-After"));
      waitUntil = performance.now() + Math.min(Math.max(Number.isFinite(s) ? s : 0, 1), 3600) * 1000;
      throw wrong("There were too many wrong passwords.", "login-password");
    }
    if (r.status === 401) throw wrong("The name or the password is wrong.", "login-password");
    if (!r.ok) throw wrong((await r.json().catch(() => ({}))).error || "The console cannot take a login now.", "");
    drafts.delete("login-password");
    problem = ""; sessionAt = -Infinity;
  }, null, ["login-user", "login-password"], "title").then(poll);
}

let waitTimer = 0;
/** Vessels that grow from the right edge behind the login. They say nothing, so a screen reader does not hear of them. */
function growVeins(canvas) {
  const pen = canvas.getContext("2d"), still = matchMedia("(prefers-reduced-motion: reduce)");
  let tips = [], frame = 0;
  const step = () => {
    const more = [];
    for (const t of tips) {
      const x = t.x + Math.cos(t.angle) * 5, y = t.y + Math.sin(t.angle) * 5;
      pen.lineWidth = t.width; pen.beginPath(); pen.moveTo(t.x, t.y); pen.lineTo(x, y); pen.stroke();
      const next = { x, y, width: t.width * 0.9955 - 0.004, angle: t.angle + (Math.random() - 0.5) * 0.36 + Math.sin(Math.PI - t.angle) * 0.02, age: t.age + 1 };
      if (next.width < 0.35 || x < canvas.clientWidth * t.end || y < -20 || y > canvas.clientHeight + 20) continue;
      if (next.age > 14 && Math.random() < 0.075) {
        const side = Math.random() < 0.5 ? -1 : 1, part = 0.55 + Math.random() * 0.25;
        more.push({ ...next, end: t.end, width: next.width * part, angle: next.angle + side * (0.45 + Math.random() * 0.4), age: 0 }, { ...next, end: t.end, width: next.width * 0.93, angle: next.angle - side * 0.16, age: 0 });
      } else more.push({ ...next, end: t.end });
    }
    tips = more.slice(0, 160);
  };
  const run = () => { for (let i = 0; i < 3; i++) step(); if (tips.length && canvas.isConnected) frame = requestAnimationFrame(run); };
  const start = () => {
    cancelAnimationFrame(frame);
    const w = canvas.clientWidth, tall = canvas.clientHeight, sharp = Math.min(devicePixelRatio || 1, 2);
    canvas.width = w * sharp; canvas.height = tall * sharp;
    pen.scale(sharp, sharp); pen.lineCap = "round"; pen.strokeStyle = getComputedStyle(canvas).color;
    // On a narrow screen there is no room beside the form, so they stay below it.
    const narrow = w < 832, end = narrow ? 0.02 : 0.38;
    tips = (narrow ? [0.86, 0.95] : [0.28, 0.62, 0.9]).map((at, i) => ({ x: w + 6, y: tall * at, angle: Math.PI + (i - 1) * 0.12, width: narrow ? 5 : 11 - i * 2, end, age: 0 }));
    if (still.matches) while (tips.length) step(); else run();
  };
  start();
  let wide = canvas.clientWidth;
  // Phones change the height all the time, when the keyboard or the address bar comes.
  new ResizeObserver(() => { if (canvas.clientWidth !== wide) { wide = canvas.clientWidth; start(); } }).observe(canvas);
}

function loginView() {
  const left = Math.ceil((waitUntil - performance.now()) / 1000);
  clearTimeout(waitTimer);
  if (left > 0) waitTimer = setTimeout(draw, 1000);
  return h("div", { class: "door login" }, h("canvas", { key: "veins", "aria-hidden": "true" }), BRAND(), h("h1", { id: "title", tabindex: "-1" }, "Sign in to the console"),
    loginSays ? h("p", { class: "notice", role: "status" }, loginSays) : session && h("p", { class: "notice", role: "status" }, "Your login has ended. What you were typing is still there when you sign in again."),
    form("login", signIn,
      field("login", "login-user", "Name", { saved: session ? session.user : "", fill: "username", wide: true }),
      field("login", "login-password", "Password", { secret: true, fill: "current-password", wide: true }),
      left > 0 ? h("button", { key: "submit", type: "submit", "aria-disabled": "true" }, `Wait ${left < 100 ? plural(left, "second", "seconds") : plural(Math.ceil(left / 60), "minute", "minutes")}`) : submit("login", "Sign in", "Signing in…")),
    h("p", { class: "hint" }, "An admin of this console can give you a name or a new password. Where the container runs, ", h("code", {}, "docker compose exec console vein console user password NAME"), " does it."));
}

async function signOut() {
  asking = "";
  try { await askConsole("POST", "logout"); } catch (e) { if (!(e instanceof Stranger)) { say("The console did not answer, so you are still signed in."); return; } }
  epoch++;
  forgetAll();
  session = null; problem = "login"; loginSays = "You are signed out."; focusNext = "login-user";
  draw();
}

const ROLE = { admin: "Admin", networks: "Admin of single networks", viewer: "Viewer" };
const userPath = name => {
  // A browser takes a path of dots for another path.
  if (!/^[a-z0-9._-]{1,32}$/.test(name) || /^\.+$/.test(name)) throw wrong("The name of a user has up to 32 small letters, digits, dots, dashes and underscores.", "user-name");
  return `user/${name}`;
};
const LETTERS = "abcdefghjkmnpqrstvwxyz23456789";
/** 80 bits, in letters that nobody takes for another. */
const suggestion = () => {
  const all = [];
  while (all.length < 17) for (const x of crypto.getRandomValues(new Uint8Array(32))) if (x < 240 && all.length < 17) all.push(LETTERS[x % 30]);
  return all.join("").replace(/^(.{6})(.{6})(.*)$/, "$1-$2-$3");
};

/** Says to password managers whose password a form is about. People see it above the form. */
const whose = name => h("input", { key: "whose", type: "text", name: "username", autocomplete: "username", value: name, readonly: true, hidden: true });

/** A new password, which can be shown, because somebody may have to pass it on. */
function newPassword(form, id, label, hint) {
  const seen = open.has(`${id}-seen`);
  return h("div", { key: id, class: "stack secret" }, field(form, id, label, { secret: !seen, mono: seen, fill: "new-password", hint }),
    h("div", { class: "row" }, h("div", { class: "tick" }, h("input", { type: "checkbox", id: `${id}-seen`, checked: seen, onchange: e => { if (e.target.checked) open.add(`${id}-seen`); else open.delete(`${id}-seen`); draw(); } }), h("label", { for: `${id}-seen` }, "Show it")),
      button("Suggest one", () => { drafts.set(id, suggestion()); open.add(`${id}-seen`); draw(); }, { id: `${id}-make`, class: "small" })));
}

/** The day on which the time of somebody ends, as a date field has it. That whole day still counts, where the admin sits. */
const dayOf = ms => { if (!ms) return ""; const d = new Date(ms - 1); return `${String(d.getFullYear()).padStart(4, "0")}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const endOf = day => { const [y, m, d] = day.split("-").map(Number); return new Date(y, m - 1, d + 1).getTime(); };
const inWords = ms => new Date(ms - 1).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });

/** The role of a user, the networks that go with it, and an end date. `k` begins the names of the fields, and `u` is what is saved. */
function rightsFields(form, k, u) {
  const role = drafts.get(`${k}-role`) || u.role, mine = drafts.get(`${k}-nets`) || u.networks || [], set = (name, value) => { drafts.set(`${k}-${name}`, value); draw(); };
  const pick = (value, hint) => h("div", { key: value, class: "tick" }, h("input", { type: "radio", name: `${k}-role`, id: `${k}-role-${value}`, checked: role === value, "aria-describedby": `${k}-role-${value}-hint`, onchange: () => set("role", value) }),
    h("label", { for: `${k}-role-${value}` }, ROLE[value]), h("p", { class: "hint", id: `${k}-role-${value}-hint` }, hint));
  const all = [...hosted.map(n => ({ id: n.id, label: labelOf(n) })), ...mine.filter(x => !hosted.some(n => n.id === x)).map(id => ({ id, label: [code(id), ", which is not here now"] }))];
  return [h("fieldset", { key: "role", class: "ticks" }, h("legend", {}, "Role"), pick("viewer", "Sees all networks and members."), pick("networks", "Changes the networks that you choose, and does not see the others."), pick("admin", "Can also change all of them, and the users.")),
    role === "networks" && h("fieldset", { key: "nets", class: "ticks" }, h("legend", {}, "Networks"),
      all.map(n => h("div", { key: n.id, class: "tick" }, h("input", { type: "checkbox", id: `${k}-net-${n.id}`, checked: mine.includes(n.id), onchange: e => set("nets", e.target.checked ? [...mine, n.id] : mine.filter(x => x !== n.id)) }), h("label", { for: `${k}-net-${n.id}` }, n.label))),
      !all.length && h("p", { class: "soft" }, problem ? "The networks appear here when the node answers again." : "There is no network yet.")),
    field(form, `${k}-until`, "Last day", { day: true, saved: dayOf(u.until), hint: "They can sign in until the end of this day. Leave it empty for no end." })];
}

/** What of it is to be sent. */
function rightsOf(k, u) {
  const role = drafts.get(`${k}-role`) || u.role, mine = drafts.get(`${k}-nets`) || u.networks || [], day = typed(`${k}-until`, dayOf(u.until));
  if (role === "networks" && !mine.length) throw wrong("Choose the networks that this user may change.", "");
  if (day && !/^\d{4}-\d\d-\d\d$/.test(day)) throw wrong("This is not a day.", `${k}-until`);
  return { role, ...role === "networks" && { networks: mine }, ...day !== dayOf(u.until) && { until: day ? endOf(day) : 0 } };
}
const rightsDrafts = k => [`${k}-role`, `${k}-nets`, `${k}-until`];

function userRow(u, last) {
  const id = `user-${u.name}`, pass = `pass-${u.name}`, gone = `gone-${u.name}`, me = u.name === session.user, shown = clean(u.name);
  const role = u.role === "admin" ? "viewer" : "admin", set = body => askConsole("POST", userPath(u.name), body), turn = `role-${u.name}`;
  const change = () => run(turn, () => set({ role }), `${shown} is ${role === "admin" ? "an admin" : "a viewer"} now.`, [], turn);
  const [turnButton, turnAsks] = last ? [] : role === "admin" ? careful(turn, "Make admin", `${shown} can then change every network, and add and remove users, including you.`, "Make an admin", "Changing it…", change, `of ${shown}`)
    : me ? careful(turn, "Make viewer", "This is you. You can change nothing after that, and only another admin can undo it.", "Make me a viewer", "Changing it…", change, `of ${shown}`)
      : [button("Make viewer", change, { id: turn, about: `of ${shown}`, busy: busy.has(turn) }), errorLine(turn)];
  const [goneButton, goneAsks] = last ? [] : careful(gone, "Remove", me ? "This is you. You are signed out at once, and only another admin can let you back." : `${shown} is signed out at once and cannot sign in again. The networks stay as they are.`, "Remove the user", "Removing…",
    () => run(gone, () => askConsole("DELETE", userPath(u.name)), `${shown} is removed.`, [], "users"), shown);
  const below = belowRow(u.name, 3, turnAsks, goneAsks), rights = `rights-${u.name}`, over = u.until && u.until <= Date.now();
  const its = (u.networks || []).map(x => hosted.find(n => n.id === x)).filter(Boolean);
  const edit = (key, ...kids) => h("tr", { key: `${key}-edit`, class: "edit", role: "row" }, h("td", { colspan: "3", role: "cell" }, kids));
  const row = h("tr", { key: u.name, role: "row", class: below || open.has(id) || open.has(rights) ? "shown" : undefined }, cell("", h("span", { class: "row" }, named(u.name), me && h("span", { class: "soft" }, "You"))),
    cell("Role", h("div", { class: "stack" }, h("span", {}, ROLE[u.role] || clean(u.role)), its.length > 0 && h("span", { class: "soft" }, its.map((n, i) => [i > 0 && ", ", labelOf(n)])), u.until && (over ? state("bad", `Ended on ${inWords(u.until)}`) : h("span", { class: "soft" }, `Until ${inWords(u.until)}`)))),
    h("td", { class: "act", role: "cell" }, h("div", { class: "row" },
      me ? h("a", { href: "#account" }, "Change your password") : button("New password", () => { if (open.has(id)) open.delete(id); else { open.add(id); focusNext = pass; } draw(); }, { id, about: `for ${shown}`, expanded: open.has(id) }),
      !me && !last && button("Rights", () => { if (open.has(rights)) { open.delete(rights); for (const x of rightsDrafts(rights)) drafts.delete(x); } else { open.add(rights); focusNext = `${rights}-role-${u.role}`; } errors.delete(rights); draw(); }, { id: rights, about: `of ${shown}`, expanded: open.has(rights) }),
      turnButton, goneButton),
      last && h("p", { class: "hint" }, "The only admin. Make another one before you remove this one or make it a viewer.")));
  return [row, below, open.has(rights) && !me && edit(rights, form(rights, () => run(rights, async () => { await set(rightsOf(rights, u)); open.delete(rights); }, `The rights of ${shown} are saved.`, rightsDrafts(rights), rights),
    rightsFields(rights, rights, u), submit(rights, "Save rights", "Saving…", rightsDrafts(rights).some(x => drafts.has(x))))),
  open.has(id) && edit(id, form(id, () => run(id, async () => {
    if (!typed(pass)) throw wrong("Type a new password.", pass);
    await set({ password: typed(pass) });
    open.delete(id); open.delete(`${pass}-seen`);
  }, `${shown} has a new password, and has to sign in with it.`, [pass], id), whose(u.name), newPassword(id, pass, `New password for ${shown}`, "Every session of this user ends."), submit(id, "Set the password", "Setting it…", drafts.has(pass))))];
}

function usersView() {
  const head = h("div", { class: "head" }, h("h1", { id: "title", tabindex: "-1" }, "Users"), h("p", { class: "soft" }, "Who may sign in here. An admin can do everything. A viewer sees everything, and can change nothing but their own password. An admin of single networks sees and changes only those."));
  if (!users) return [head, h("p", { class: "soft" }, "Asking for the users…")];
  const lasting = u => u.role === "admin" && !u.until, admins = users.filter(lasting).length;
  return [head,
    h("section", {}, h("h2", { id: "users", tabindex: "-1", class: "unseen" }, "Who there is"), table("Users", ["Name", "Role", ""], [...users].sort((a, b) => names.compare(a.name, b.name)).flatMap(u => userRow(u, lasting(u) && admins === 1)).filter(Boolean), "accounts")),
    h("section", {}, h("h2", {}, "Add a user"), form("user", () => run("user", async () => {
      const name = typed("user-name").trim(), password = typed("user-password");
      if (!name) throw wrong("Give the user a name.", "user-name");
      // The console would give that user a new password.
      if (users.some(u => u.name === name)) throw wrong("There is a user with this name already.", "user-name");
      if (!password) throw wrong("Type a password for the user.", "user-password");
      await askConsole("POST", userPath(name), { password, ...rightsOf("user", { role: "viewer" }) });
      open.delete("user-password-seen");
      return name;
    }, name => `${clean(name)} can sign in now. Pass on the password in a safe way.`, ["user-name", "user-password", ...rightsDrafts("user")], "user-name"),
      h("div", { class: "fields" }, field("user", "user-name", "Name", { fill: "username" }), newPassword("user", "user-password", "Password", "They can change it when they are signed in.")),
      rightsFields("user", "user", { role: "viewer" }),
      submit("user", "Add the user", "Adding…", drafts.has("user-name")))),
    logPart("users", "Changes", "Who added, removed or changed a user, and when."),
  ];
}

function accountView() {
  return [
    h("div", { class: "head" }, h("h1", { id: "title", tabindex: "-1" }, "Your account"), h("p", { class: "soft" }, "You are signed in as ", h("strong", {}, named(session.user)), isAdmin() ? ", an admin." : ofSome() ? ", an admin of single networks. Another admin chooses which ones." : ", a viewer. You see everything, and an admin can change it.", session.until && ` You can sign in until ${inWords(session.until)}.`)),
    h("section", {}, h("h2", {}, "Change your password"), form("own", () => run("own", async () => {
      const now = typed("own-now"), next = typed("own-next");
      if (!now) throw wrong("Type the password you have now.", "own-now");
      if (!next) throw wrong("Type a new password.", "own-next");
      if (next !== typed("own-again")) throw wrong("The two new passwords are not the same.", "own-again");
      await askConsole("POST", userPath(session.user), { password: next, current: now });
    }, "Your password is changed.", ["own-now", "own-next", "own-again"], "title"),
      whose(session.user),
      field("own", "own-now", "Password you have now", { secret: true, fill: "current-password" }),
      field("own", "own-next", "New password", { secret: true, fill: "new-password", hint: "Other browsers where you are signed in have to sign in again." }),
      field("own", "own-again", "New password again", { secret: true, fill: "new-password" }),
      submit("own", "Change the password", "Changing it…", drafts.has("own-next")))),
  ];
}

// ---- The page around them ----

const waitingNow = () => hosted.reduce((n, x) => n + (x.private ? x.waitingMembers : 0), 0);

/** The views that this token and this user have, the first of them for the start. */
function places() {
  const count = n => n > 0 && h("span", { class: "count" }, String(n)), waiting = waitingNow();
  const run_ = { id: "hosted", label: "Networks", count: waiting ? h("span", { class: "count new" }, `${waiting} waiting`) : count(hosted.length), view: () => shownNetwork() ? networkView(shownNetwork()) : hostedView() };
  const joined = full() && { id: "networks", label: "Networks it is on", count: count(networks.length), view: networksView };
  return [
    run_, joined,
    !ofSome() && { id: "peers", label: "Peers", count: count(peers.filter(p => p.online).length), view: peersView },
    full() && { id: "arteries", label: "Arteries", count: count(arteries.length), view: arteriesView },
    !ofSome() && { id: "machine", label: HERE, view: machineView },
    isAdmin() && { id: "users", label: "Users", view: usersView, alone: true },
    { id: "account", label: "Your account", view: accountView, alone: true },
  ].filter(Boolean);
}
const viewName = () => location.hash.slice(1).split("/")[0];

function troubles() {
  if (problem === "gone") return h("div", { key: "lost", class: "notice bad", role: "alert" }, h("p", {}, h("strong", {}, "The console does not answer. "), "What you see is from before. The page goes on by itself when it is back."));
  // It may name the address where it looked for the node.
  const says = /does not answer/.test(lostSays) ? sentence(clean(lostSays)) : "The node does not answer.";
  if (problem === "lost" && lostSays && !/does not answer/.test(lostSays)) return h("div", { key: "lost", class: "notice bad", role: "alert" }, h("p", {}, h("strong", {}, "Nothing comes from the node. "), sentence(clean(lostSays))));
  if (problem === "lost") return h("div", { key: "lost", class: "notice bad", role: "alert" }, h("p", {}, h("strong", {}, says, " "), status ? "What you see is from before. " : "", "Where the container runs, ", h("code", {}, "docker compose logs node"), " says why. If the node is not in the container, start it with ", h("code", {}, "sudo vein service start"), ", and ", h("code", {}, "node"), " in console.conf has to name its address and port. The page goes on by itself when it is back."));
  // The network on the screen says this itself, with a button.
  const here = hosted.find(n => n.id === shownNetwork() && isHolding(n)), list = status ? status.problems.filter(t => !here || !t.includes(`(${here.id}) has asked for approval by itself`)) : [];
  return list.length > 0 && h("div", { key: "trouble", class: "notice" }, h("ul", {}, list.map(t => h("li", {}, clean(t)))), full() && !status.hearts && !status.isHeart && viewName() !== "arteries" && h("a", { href: "#arteries" }, "Go to arteries"));
}

/** For somebody who may do less than before: that it is so, and what they were typing. */
const demotion = () => demoted && h("div", { key: "demoted", class: "notice", role: "group", "aria-label": "Your role has changed" },
  h("p", { role: "status" }, h("strong", {}, ofSome() ? "You manage single networks now. " : "You are a viewer now. "), ofSome() ? "An admin has changed your role, so you see only those." : "An admin has changed your role, so you cannot save anything here.", demoted.length > 0 && " This is what you were typing. It is not saved, so copy what you need:"),
  demoted.map((d, i) => h("div", { key: `${i}`, class: "stack" }, h("div", { class: "row" }, h("p", { class: "soft" }, d.what), copy(d.text, `text of ${d.what}`, `copy-demoted-${i}`)), h("pre", { tabindex: "0", "aria-label": d.what }, d.text))),
  h("div", { class: "row" }, button("Close", () => { demoted = null; focusNext = "title"; draw(); }, { id: "demoted-close", about: "this notice" })));

function frame() {
  const all = places(), at = all.find(p => p.id === viewName()) || all[0];
  // Without a draft there is nothing to ask about.
  const [out, outAsks] = losing() ? careful("sign-out", "Sign out", ["You have typed something that is not saved. It is gone when you sign out: ", [...new Set([...unsaved().map(fullLabel), ...(demoted || []).map(d => d.what)])].join("; "), "."], "Sign out anyway", "Signing out…", signOut, undefined, { class: "small" }) : [button("Sign out", signOut, { id: "sign-out", class: "small" })];
  return h("div", { class: "frame" },
    h("header", { class: "side" }, h("div", {},
      h("div", { class: "me" }, BRAND(), status ? online() : state("off", "No answer yet"),
        status && h("span", { class: "own" }, h("span", { class: "unseen" }, `Address of the controller `), h("code", { class: "soft" }, status.address))),
      h("nav", { "aria-label": "Parts of this page" }, h("ul", {}, all.map(p => h("li", { key: p.id }, h("a", { href: `#${p.id}`, "aria-current": p === at ? "page" : undefined }, p.label, p.count))))),
      h("div", { class: "user" }, h("span", {}, h("span", { class: "soft" }, "Signed in as "), named(session.user)), out), outAsks)),
    h("main", { id: "content", tabindex: "-1" }, troubles(), demotion(),
      status || at.alone ? at.view() : [h("h1", { id: "title", tabindex: "-1" }, at.label), h("p", { class: "soft" }, problem ? "There is nothing to show until it answers." : "Asking the node…")]));
}

function page() {
  if (problem === "login") return loginView();
  if (session) return frame();
  return h("div", { class: "door" }, BRAND(),
    h("p", { role: "status" }, problem ? `The ${problem === "gone" ? "console" : "node"} does not answer. This page goes on by itself when it is back.` : "Asking the console…"));
}

/** On a phone the list of places is wider than the screen. */
function showPlace() {
  const at = document.querySelector("nav [aria-current]");
  if (!at) return;
  const nav = at.closest("nav"), whole = nav.getBoundingClientRect(), box = at.getBoundingClientRect(), edge = 16;
  if (box.left < whole.left + edge || box.right > whole.right - edge) nav.scrollLeft += box.left - whole.left - edge;
}
addEventListener("resize", showPlace);

const stay = e => e.preventDefault();
let drawing = false;
function draw() {
  const had = document.activeElement, top = scrollY;
  drawing = true;
  patch(app, [page()]);
  const veins = document.querySelector("canvas");
  if (veins && !veins.grown) { veins.grown = true; growVeins(veins); }
  const nav = document.querySelector("nav");
  if (nav && !nav.placed) { nav.placed = true; showPlace(); }
  const stripe = document.querySelector(".stripe");
  if (stripe) stripe.style.top = `${8 + 26 * (stripe.dataset.line - 1)}px`;
  // A row that moved has lost the focus.
  if (had && had !== document.body && had.isConnected && document.activeElement !== had) had.focus({ preventScroll: true });
  const waiting = waitingNow(), inside = session && problem !== "login";
  document.title = waiting && inside ? `(${waiting}) Vein` : "Vein";
  if (focusNext) {
    const target = document.getElementById(focusNext);
    focusNext = "";
    if (target) { target.focus(); if (cells.has(target.id) || target.type === "password") target.select(); }
  }
  drawing = false;
  // The browser asks before it leaves the page with text that is not saved. Without any, it may keep the page for later.
  if (losing()) addEventListener("beforeunload", stay); else removeEventListener("beforeunload", stay);
  // A moment later, when the layout is worked out anyway.
  queueMicrotask(() => { if (scrollY !== top) jumpedAt = performance.now(); });
}

// ---- Clicks that were meant for something else ----

// The page changes by itself, and then another button may lie under the pointer than the one that somebody aims at. So a
// click counts only on a control that has been at that point for a while. This holds for all of them, now and later ones.

const SETTLED = 500;
const CONTROL = "button, a, summary, label, input[type=checkbox], input[type=radio]";
const spots = new WeakMap(); // control -> what it is, where it is, since when, and the part it has covered for longer
let jumpedAt = -Infinity;    // when the page itself last scrolled

const within = (box, x, y) => box !== null && x >= box.left && x < box.right && y >= box.top && y < box.bottom;
const shared = (a, b) => a && b && { left: Math.max(a.left, b.left), top: Math.max(a.top, b.top), right: Math.min(a.right, b.right), bottom: Math.min(a.bottom, b.bottom) };

/** Notes where each control is after the page has changed. */
function survey() {
  const now = performance.now(), dx = scrollX, dy = scrollY;
  for (const e of app.querySelectorAll(CONTROL)) {
    const r = e.getBoundingClientRect(), box = { left: r.left + dx, top: r.top + dy, right: r.right + dx, bottom: r.bottom + dy };
    const what = e.localName === "a" ? e.getAttribute("href") : e.getAttribute("aria-label") || e.textContent, old = spots.get(e);
    if (!old || old.what !== what) spots.set(e, { what, box, since: now, sure: null });
    else if (["left", "top", "right", "bottom"].some(k => Math.abs(old.box[k] - box[k]) > 0.5)) spots.set(e, { what, box, since: now, sure: now - old.since < SETTLED ? shared(old.sure, old.box) : old.box });
  }
}
new MutationObserver(survey).observe(app, { subtree: true, childList: true, characterData: true, attributes: true });

addEventListener("click", e => {
  const control = e.target instanceof Element && app.contains(e.target) ? e.target.closest(CONTROL) : null;
  // A key makes a click without a count. A label passes its click on to its box, with the point where the label is.
  if (!control || e.detail === 0 || !within(control.getBoundingClientRect(), e.clientX, e.clientY)) return;
  const spot = spots.get(control), at = e.timeStamp, again = e.detail > 1;
  const settled = at - jumpedAt >= SETTLED && (!spot || at - spot.since >= SETTLED || within(spot.sure, e.pageX, e.pageY));
  if (settled && !again) return;
  e.preventDefault(); e.stopImmediatePropagation();
  // The second click of a double click is no news to anybody.
  if (!again) say("The page changed there just before your click, so nothing was done.");
}, true);

addEventListener("hashchange", () => {
  asking = ""; made.clear(); secrets.clear(); focusNext = "title"; note.textContent = "";
  // Who goes by a link leaves the field first, which saves it. The Back button does not.
  const left = [...cells].filter(id => drafts.has(id) && document.getElementById(id));
  for (const id of [...cells]) if (!drafts.has(id)) cells.delete(id);
  for (const id of [...errors.keys()]) if (!cells.has(id)) errors.delete(id);
  draw();
  for (const id of left) leaving.get(id)?.();
  showPlace();
  if (scrollY) jumpedAt = performance.now();
  scrollTo(0, 0);
  poll();
});
// Its target is a place in the page, and not one of the views that the address names.
document.querySelector(".skip").addEventListener("click", e => { e.preventDefault(); document.getElementById("content")?.focus(); });
document.addEventListener("visibilitychange", () => { if (!document.hidden) poll(); });
draw();
poll();
})();
