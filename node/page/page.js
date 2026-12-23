// The control page of a Vein node. It keeps no state of its own but what somebody is typing: every two seconds it asks
// the node, and draws again what has changed.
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
  const was = node.drawn || {};
  node.drawn = v.props;
  for (const name in { ...was, ...v.props }) {
    const value = v.props[name];
    if (name === "key") node.key = value;
    else if (name.startsWith("on")) {
      if (!was[name]) node.addEventListener(name.slice(2), e => { const f = node.drawn[name]; if (f) f(e); });
    } else if (name === "value" || name === "checked") {
      // Setting a field to what it has would move the cursor.
      if (value !== undefined && node[name] !== value) node[name] = value;
    } else if (value === undefined || value === null || value === false) node.removeAttribute(name);
    else if (was[name] !== value) node.setAttribute(name, value === true ? "" : value);
  }
  if (v.tag !== "textarea" && v.tag !== "input") patch(node, v.kids);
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

/** Text from another machine, fit to be shown. */
function clean(text) {
  const t = String(text).replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]/g, "\ufffd");
  return t.length > 300 ? t.slice(0, 300) + "…" : t;
}
const sentence = t => t && t[0].toUpperCase() + t.slice(1) + (/[.!?]$/.test(t) ? "" : ".");
const named = text => h("bdi", {}, clean(text));
const code = text => h("code", {}, clean(text));
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

// ---- What the page knows ----

let token = "", problem = "", heard = false, epoch = 0, focusNext = "", noteTimer = 0;
let status = null, networks = [], peers = [], arteries = [], hosted = [];
const members = new Map();            // network id -> { mark, at, list }
const drafts = new Map();             // field id -> what was typed
const errors = new Map();             // form id -> { text, line }
const busy = new Set(), open = new Set();
let asking = "";                      // the button that waits for a yes

const store = {
  get() { try { return sessionStorage.getItem("token") || ""; } catch { return ""; } },
  set(t) { try { if (t) sessionStorage.setItem("token", t); else sessionStorage.removeItem("token"); } catch { /* Then it lasts until a reload. */ } },
};

/** Takes the token out of the address, before anybody can see or copy it. */
function takeToken() {
  if (!location.hash.startsWith("#token=")) return;
  try { token = decodeURIComponent(location.hash.slice(7)); } catch { token = ""; }
  history.replaceState(null, "", "/");
  store.set(token);
}
takeToken();
if (!token) token = store.get();

// ---- Asking the node ----

class Lost extends Error {}
class Stranger extends Error {}

let provenAt = -Infinity;
const hex = bytes => [...new Uint8Array(bytes)].map(b => b.toString(16).padStart(2, "0")).join("");

/** Makes sure that who answers knows the token, before we send it. Any program can take the port of a node that stopped. */
async function prove() {
  if (performance.now() - provenAt < 1000) return;
  if (!crypto.subtle) throw new Stranger("This browser cannot check who answers here. Use a current one, and open the page at 127.0.0.1.");
  const nonce = hex(crypto.getRandomValues(new Uint8Array(16)));
  const asked = token;
  const answer = await reach("/icon.svg", { headers: { "X-Vein-Nonce": nonce } });
  const text = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", text.encode(asked), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const right = hex(await crypto.subtle.sign("HMAC", key, text.encode(`vein page v1 ${location.port || 80} ${nonce}`)));
  if (answer.headers.get("X-Vein-Proof") !== right) throw new Stranger("");
  provenAt = performance.now();
}

async function reach(path, options) {
  try {
    return await fetch(path, { cache: "no-store", credentials: "omit", redirect: "error", signal: AbortSignal.timeout(10000), ...options });
  } catch { provenAt = -Infinity; throw new Lost(); }
}

async function ask(method, path, body) {
  await prove();
  const r = await reach(path, { method, headers: { "X-Vein-Auth": token }, body: body === undefined ? undefined : JSON.stringify(body) });
  let answer;
  try { answer = await r.json(); } catch { throw new Lost(); }
  if (r.status === 401) throw new Stranger("");
  if (!r.ok) throw new Error(answer.error || `The node answered with status ${r.status}.`);
  return answer;
}

/** The hosted network on the screen, if one is. */
const shownNetwork = () => { const m = /^#hosted\/([0-9a-z]{20})$/.exec(location.hash); return m ? m[1] : ""; };

function fail(e) {
  if (e instanceof Stranger) { problem = "stranger"; strangerSays = e.message; }
  else if (e instanceof Lost) problem = "lost";
  else say(sentence(e.message));
}
let strangerSays = "";

async function refresh() {
  if (!token) { draw(); return; }
  const started = ++epoch;
  try {
    const s = await ask("GET", "/status");
    const got = await Promise.all([ask("GET", "/network"), ask("GET", "/peer"), ask("GET", "/artery"), ask("GET", "/controller/network")]);
    const id = shownNetwork(), net = got[3].find(n => n.id === id);
    let list = null;
    if (net) {
      // A thousand members make a long answer, so ask only when something is new, or it has been a while.
      const old = members.get(id), mark = `${net.revision} ${net.totalMembers} ${net.waitingMembers}`;
      if (!old || old.mark !== mark || performance.now() - old.at > 10000) list = { mark, at: performance.now(), list: await ask("GET", `/controller/network/${id}/member`) };
    }
    // Something was changed or asked meanwhile, and this may be from before it.
    if (started !== epoch) return;
    status = s; [networks, peers, arteries, hosted] = got;
    if (list) members.set(id, list);
    problem = ""; heard = true;
  } catch (e) { if (started !== epoch) return; fail(e); }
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
  timer = setTimeout(poll, EVERY);
}

/** Carries out what a button or form asks for: once at a time, with its error beside it. */
async function run(form, work, done, fields = [], focus = "") {
  if (busy.has(form)) return;
  busy.add(form); errors.delete(form); epoch++; draw();
  try {
    const said = await work();
    for (const f of fields) drafts.delete(f);
    asking = "";
    for (const m of members.values()) m.mark = "";
    if (done) say(typeof done === "function" ? done(said) : done);
    await refresh();
    focusNext = focus;
  } catch (e) {
    if (e instanceof Lost || e instanceof Stranger) {
      fail(e);
      errors.set(form, { text: "The node did not answer, so this may not have been done. Try again when it is back." });
    } else {
      const m = /^line (\d+): (.*)$/s.exec(e.message);
      const field = e.field || (fields.length === 1 ? fields[0] : "");
      errors.set(form, { text: m ? m[2] : sentence(e.message), line: m ? Number(m[1]) : 0, field });
      focusNext = field;
    }
  }
  busy.delete(form);
  draw();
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
const keep = (id, saved) => e => { if (e.target.value === saved) drafts.delete(id); else drafts.set(id, e.target.value); draw(); };

function errorLine(form) {
  const e = errors.get(form);
  return e && h("p", { key: "error", class: "error", id: `${form}-error`, role: "alert" }, e.line ? `Line ${e.line}: ` : "", clean(e.text));
}

function field(form, id, label, o = {}) {
  const saved = o.saved || "", e = errors.get(form);
  const about = [o.hint && `${id}-hint`, e && `${form}-error`].filter(Boolean).join(" ");
  return h("div", { key: id, class: o.wide ? "field wide" : "field" },
    h("label", { for: id }, label),
    h("input", {
      id, type: o.secret ? "password" : "text", class: o.mono && "mono", value: typed(id, saved), placeholder: o.example, list: o.list, autocomplete: "off", spellcheck: "false", autocapitalize: "off",
      "aria-describedby": about, "aria-invalid": e && e.field === id ? "true" : undefined, oninput: keep(id, saved),
    }),
    o.hint && h("p", { class: "hint", id: `${id}-hint` }, o.hint));
}

const button = (label, press, o = {}) => h("button", {
  key: o.id || label, id: o.id, type: "button", class: o.class, "aria-label": o.about ? `${label} ${o.about}` : undefined, "aria-disabled": o.busy ? "true" : undefined, onclick: press,
}, label);
// Where there are many forms, only one with something to send stands out.
const submit = (form, label, while_, ready = true) => h("button", { key: "submit", type: "submit", class: ready ? "main" : undefined, "aria-disabled": busy.has(form) ? "true" : undefined }, busy.has(form) ? while_ : label);
const form = (id, send, ...kids) => h("form", { key: id, id: `${id}-form`, novalidate: true, onsubmit: e => { e.preventDefault(); send(); } }, kids, errorLine(id));

/** A button that asks once more. `why` says what will happen. */
function careful(id, label, why, yes, doing, act, about) {
  if (asking !== id) return [
    button(label, () => { asking = id; errors.delete(id); focusNext = `${id}-no`; draw(); }, { id, about }), errorLine(id)];
  const stop = () => { asking = ""; focusNext = id; draw(); };
  return h("div", { key: `${id}-ask`, class: "ask stack", role: "group", "aria-label": label, onkeydown: e => { if (e.key === "Escape") stop(); } },
    h("p", {}, why),
    h("div", { class: "row" }, button(busy.has(id) ? doing : yes, act, { id: `${id}-yes`, class: "danger", busy: busy.has(id) }), button("Cancel", stop, { id: `${id}-no` })),
    errorLine(id));
}

/** A box that saves itself. */
function tick(id, label, hint, on, save, done, kind = "checkbox", group) {
  // Of a group only one is on, also while the node has not heard of it yet.
  const slot = group || id, now = drafts.has(slot) ? drafts.get(slot) === (group ? id : true) : on;
  return h("div", { key: id, class: "tick" },
    h("input", { type: kind, id, name: group, checked: now, "aria-describedby": hint ? `${id}-hint` : undefined, onchange: e => {
      const want = e.target.checked;
      drafts.set(slot, group ? id : want);
      run(id, () => save(want), () => done(want)).then(() => { drafts.delete(slot); draw(); });
    } }),
    h("label", { for: id }, label),
    hint && h("p", { class: "hint", id: `${id}-hint` }, hint),
    errors.has(id) && h("div", { class: "hint" }, errorLine(id)));
}

function copy(text, what) {
  return button("Copy", async () => {
    try { await navigator.clipboard.writeText(text); say(`Copied the ${what}.`); }
    catch { say(`This browser does not let the page copy. The ${what} is ${text}`); }
  }, { id: `copy-${what.replace(/\W/g, "-")}-${text.slice(0, 24)}`, class: "small", about: `the ${what}` });
}
const copied = (text, what) => h("span", { key: text, class: "row" }, code(text), copy(text, what));

const state = (kind, word) => h("span", { class: `state ${kind}` }, word);
const fact = (name, ...value) => [h("dt", { key: `${name}-name` }, name), h("dd", { key: name }, value)];

function since(ms) {
  const s = Math.max(0, Math.round((status.clock - ms) / 1000));
  if (s < 60) return "just now";
  if (s < 3600) return `${plural(Math.floor(s / 60), "minute", "minutes")} ago`;
  if (s < 86400) return `${plural(Math.floor(s / 3600), "hour", "hours")} ago`;
  return `${plural(Math.floor(s / 86400), "day", "days")} ago`;
}

function amount(bytes) {
  const units = ["B", "kB", "MB", "GB", "TB"];
  let i = 0;
  while (bytes >= 1000 && i < units.length - 1) { bytes /= 1000; i++; }
  return `${i && bytes < 10 ? bytes.toFixed(1) : Math.round(bytes)} ${units[i]}`;
}

const delay = p => p.latency < 0 ? "–" : `${p.latency < 10 ? p.latency.toFixed(1) : Math.round(p.latency)} ms`;

function pathOf(p, more) {
  if (!p.online) return state("off", "Not reachable now");
  if (p.paths.length) return h("div", { class: "stack" }, h("span", {}, state("good", p.paths[0].tcp ? "Direct, over TCP" : "Direct"), more), h("code", { class: "soft" }, p.paths[0].address));
  return p.relayed ? h("span", {}, state("wait", "Through a heart"), more) : state("off", "No path yet");
}

const table = (label, head, rows) => h("table", { role: "table", "aria-label": label },
  h("thead", { role: "rowgroup" }, h("tr", { role: "row" }, head.map(t => h("th", { scope: "col", role: "columnheader" }, t || h("span", { class: "unseen" }, "Actions"))))),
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

const labelOf = n => n.name ? named(n.name) : "Network without a name yet";
const nameOf = n => n.name ? clean(n.name) : n.id;

function networkState(n) {
  switch (n.status) {
    case "OK": return n.portError ? state("wait", "Connected, with a problem") : state("good", "Connected");
    case "AUTHORIZATION_PENDING": return state("wait", "Waiting for approval");
    case "ACCESS_DENIED": return state("bad", "Refused");
    case "REQUESTING_CONFIGURATION": return state("wait", "Looking for the network");
    case "PORT_STARTING": return state("wait", "Setting up the interface");
    case "PORT_ERROR": return state("bad", "No interface");
    default: return state("off", clean(n.status));
  }
}

function networkHelp(n) {
  const own = hosted.find(x => x.id === n.id);
  if (n.status === "AUTHORIZATION_PENDING" && own) return h("div", { class: "notice" },
    h("p", {}, "You run this network from this machine, so you can let it in."),
    h("div", { class: "row" }, button("Let this machine in", () => run(`own-${n.id}`, () => ask("POST", memberPath(n.id, status.address), { authorized: true }), "This machine is on the network."), { class: "main", busy: busy.has(`own-${n.id}`) })), errorLine(`own-${n.id}`));
  if (n.status === "AUTHORIZATION_PENDING") return h("div", { class: "notice" },
    h("p", {}, "Whoever runs this network has to let this machine in. Send them its address:"), copied(status.address, "address of this machine"));
  if (n.status === "ACCESS_DENIED") return h("p", { class: "notice bad" }, "The network does not take this machine. Ask whoever runs it to check that the network is not full, and that no other machine has a copy of this one's identity file.");
  if (n.status === "REQUESTING_CONFIGURATION") return h("p", { class: "notice" }, status.online
    ? "The machine that runs this network has not answered yet. Check the ID, and that this machine is on and connected. The page changes by itself when it answers."
    : "This machine has no connection to a heart, so it cannot find the network. See the problem at the top.");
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
        ? ["Names that end in ", named(n.dns.domain), " are then looked up at ", n.dns.servers.join(", "), "."] : "The network has no name server now.")));
}

function joinedItem(n) {
  const leave = `leave-${n.id}`;
  return h("li", { key: n.id },
    h("div", { class: "row apart" }, h("div", { class: "stack" }, h("h2", {}, labelOf(n)), networkState(n))),
    networkHelp(n),
    h("dl", { class: "facts" },
      fact("Network ID", copied(n.id, "network ID")),
      n.assignedAddresses.length > 0 && fact(n.assignedAddresses.length === 1 ? "Address here" : "Addresses here", h("div", { class: "stack" }, n.assignedAddresses.map(a => copied(a.split("/")[0], "IP address")))),
      n.portDeviceName && n.status === "OK" && fact("Interface", code(n.portDeviceName)),
      n.members > 0 && fact("Members", String(n.members)),
      n.routes.length > 0 && fact("Routes used", h("div", { class: "stack" }, n.routes.map(r => h("span", {}, code(r.target), r.via ? [" through ", code(r.via)] : " on the network"))))),
    permissions(n),
    h("div", { class: "row" }, careful(leave, "Leave", `This machine loses its connection to ${nameOf(n)}. To come back you need the network ID.`, "Leave the network", "Leaving…",
      () => run(leave, () => ask("DELETE", `/network/${n.id}`), `Left ${nameOf(n)}.`, [], "join-id"), nameOf(n))));
}

function networksView() {
  return [
    h("div", { class: "head" }, h("h1", { id: "title", tabindex: "-1" }, "Networks"), h("p", { class: "soft" }, "Networks this machine has joined. Machines on the same network reach each other wherever they are.")),
    form("join", () => run("join", async () => { const id = networkId(typed("join-id"), "join-id"); await ask("POST", `/network/${id}`, {}); return id; }, () => "Joined. The network appears below.", ["join-id"], "join-id"),
      h("div", { class: "fields" }, field("join", "join-id", "Join a network by its ID", { mono: true, wide: true, hint: "20 characters. You get it from whoever runs the network." })),
      submit("join", "Join", "Joining…")),
    networks.length ? h("section", {}, h("h2", { class: "unseen" }, "Joined networks"), h("ul", { class: "items" }, networks.map(joinedItem)))
      : h("div", { class: "blank" }, h("h2", {}, "This machine is not on a network yet"),
        h("p", {}, "If somebody gave you a network ID, type it above. To connect machines of your own, make a network first, then join it from each of them."),
        h("a", { href: "#hosted" }, "Make a network")),
  ];
}

// ---- Networks this node controls ----

const third = crypto.getRandomValues(new Uint8Array(2));
const RANGE = `10.${third[0]}.${third[1]}.0/24`;
const memberPath = (net, who) => `/controller/network/${net}/member/${who}`;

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
  const with_ = drafts.has("new-self") ? drafts.get("new-self") : true;
  return form("new", () => run("new", async () => {
    const name = typed("new-name").trim();
    if (!name) throw wrong("Give the network a name.", "new-name");
    const made = await ask("POST", "/controller/network", { name, subnet: typed("new-range", RANGE).trim(), private: true });
    if (with_) await adopt(made.id);
    await go(`#hosted/${made.id}`);
  }, "The network is there. Send its ID to the machines that should join.", ["new-name", "new-range", "new-self"], "title"),
    h("div", { class: "fields" },
      field("new", "new-name", "Name", { example: "home", hint: "Members see it." }),
      field("new", "new-range", "IPv4 range", { mono: true, saved: RANGE, hint: "Members get their addresses from it. Pick one that no network around you uses. It cannot be changed later." })),
    h("div", { class: "tick" }, h("input", { type: "checkbox", id: "new-self", checked: with_, onchange: e => { drafts.set("new-self", e.target.checked); draw(); } }), h("label", { for: "new-self" }, "Put this machine on it too")),
    submit("new", "Make the network", "Making it…"));
}

function hostedView() {
  return [
    h("div", { class: "head" }, h("h1", { id: "title", tabindex: "-1" }, "Networks you run"),
      h("p", { class: "soft" }, "This machine decides who is on them. While it is off they keep working, but nobody can be let in or put out.")),
    hosted.length > 0 && table("Networks you run", ["Name", "Network ID", "Range", "Members", "Who gets in"], hosted.map(n => h("tr", { key: n.id, role: "row" },
      cell("", h("a", { href: `#hosted/${n.id}` }, labelOf(n))), cell("Network ID", code(n.id)), cell("Range", code(n.subnet)),
      cell("Members", h("span", { class: "row" }, String(n.authorizedMembers), n.waitingMembers > 0 && h("span", { class: "count new" }, `${n.waitingMembers} waiting`))),
      cell("Who gets in", n.private ? "By approval" : "Anyone with the ID")))),
    !hosted.length && h("div", { class: "blank" }, h("h2", {}, "You run no network yet"),
      h("p", {}, "Make one below. It gets an ID that you send to other machines. Each of them asks to join, and you let it in here.")),
    h("section", {}, h("h2", {}, "Make a network"), createForm()),
  ];
}

function waitingPart(n, list) {
  const wait = list.filter(m => !m.authorized && !m.ipAssignments.length);
  if (!wait.length) return n.private && h("section", { key: "wait" }, h("h2", { id: "waiting", tabindex: "-1" }, "Nobody is waiting"),
    h("p", { class: "soft" }, "When a machine joins with the ID above, it appears here until you let it in."));
  return h("section", { key: "wait" },
    h("div", { class: "head" }, h("h2", { id: "waiting", tabindex: "-1" }, wait.length === 1 ? "One machine waits for approval" : `${wait.length} machines wait for approval`),
      h("p", { class: "soft" }, "Anyone who has the ID can ask. Compare the address with the one that the machine itself shows.")),
    table("Machines that wait for approval", ["Address", "Asked", ""], wait.slice(0, 100).map(m => h("tr", { key: m.address, role: "row" },
      cell("", h("span", { class: "stack" }, code(m.address), m.address === status.address && h("span", { class: "soft" }, "This machine"))), cell("Asked", since(m.creationTime)),
      h("td", { class: "act", role: "cell" }, h("div", { class: "row" },
        button(busy.has(`allow-${m.address}`) ? "Letting it in…" : "Allow", () => run(`allow-${m.address}`, () => ask("POST", memberPath(n.id, m.address), { authorized: true }),
          x => `Let ${m.address} in as ${x.ipAssignments[0]}. You can name it below.`, [], "members"), { id: `allow-${m.address}`, class: "main", about: m.address, busy: busy.has(`allow-${m.address}`) }),
        button("Dismiss", () => run(`allow-${m.address}`, () => ask("DELETE", memberPath(n.id, m.address)), "Dismissed. If the machine still wants in, it asks again within a minute.", [], "waiting"), { about: m.address })), errorLine(`allow-${m.address}`))))),
    wait.length > 100 && h("p", { class: "soft" }, `These are the first 100 of ${wait.length}.`));
}

function memberRows(n, m) {
  const edit = `edit-${m.address}`, me = m.address === status.address, who = m.name ? clean(m.name) : m.address;
  const p = peers.find(x => x.address === m.address);
  const toggle = () => { if (open.has(edit)) open.delete(edit); else open.add(edit); focusNext = open.has(edit) ? `name-${m.address}` : edit; asking = ""; draw(); };
  const row = h("tr", { key: m.address, role: "row" },
    cell("", h("div", { class: "stack" }, m.name ? named(m.name) : h("span", { class: "soft" }, "No name"), h("code", { class: "soft" }, m.address))),
    cell("IPv4 address", h("code", { class: "num" }, m.ipAssignments.join(", ") || "–")),
    cell("Connection", !m.authorized ? state("bad", "Put out") : me ? state("good", "This machine") : p ? pathOf(p, p.latency >= 0 && ` in ${delay(p)}`) : state("off", "Not seen from here"),
      m.activeBridge && h("p", { class: "soft" }, "Bridge")),
    h("td", { class: "act", role: "cell" }, h("div", { class: "row" }, !m.authorized && button("Let back in", () => run(edit, () => ask("POST", memberPath(n.id, m.address), { authorized: true }), `${who} is back on the network.`, [], edit), { about: who }),
      h("button", { key: "edit", id: edit, type: "button", "aria-expanded": open.has(edit) ? "true" : "false", "aria-label": `Edit ${who}`, onclick: toggle }, "Edit"))));
  if (!open.has(edit)) return [row, errors.has(edit) && h("tr", { key: `${edit}-bad`, role: "row" }, h("td", { colspan: "4", role: "cell" }, errorLine(edit)))];
  const name = `name-${m.address}`, ip = `ip-${m.address}`, bridge = `bridge-${m.address}`, out = `out-${m.address}`, forget = `forget-${m.address}`;
  const bridged = drafts.has(bridge) ? drafts.get(bridge) : m.activeBridge;
  const save = () => run(edit, async () => {
    const change = {}, newName = typed(name, m.name).trim(), newIp = typed(ip, m.ipAssignments[0] || "").trim();
    if (newName !== m.name) { if (!newName) throw wrong("Give it a name of 1 to 63 bytes.", name); change.name = newName; }
    if (m.authorized && newIp !== (m.ipAssignments[0] || "")) { if (!newIp) throw wrong(`Type an address in ${n.subnet}.`, ip); change.ipAssignments = [newIp]; }
    if (bridged !== m.activeBridge) change.activeBridge = bridged;
    if (Object.keys(change).length) await ask("POST", memberPath(n.id, m.address), change);
    open.delete(edit);
  }, "Saved.", [name, ip, bridge], edit);
  return [row, h("tr", { key: edit, class: "edit", role: "row" }, h("td", { colspan: "4", role: "cell" },
    form(edit, save,
      h("div", { class: "fields" }, field(edit, name, "Name", { saved: m.name, hint: "All members see it." }), m.authorized && field(edit, ip, "IPv4 address", { mono: true, saved: m.ipAssignments[0], hint: `Any free one in ${n.subnet}.` })),
      h("div", { class: "tick" }, h("input", { type: "checkbox", id: bridge, checked: bridged, "aria-describedby": `${bridge}-hint`, onchange: e => { drafts.set(bridge, e.target.checked); draw(); } }), h("label", { for: bridge }, "Bridge"),
        h("p", { class: "hint", id: `${bridge}-hint` }, "It may bring in machines behind it that do not run Vein, such as a whole LAN.")),
      h("div", { class: "row" }, submit(edit, "Save", "Saving…"), button("Cancel", () => { for (const f of [name, ip, bridge]) drafts.delete(f); errors.delete(edit); toggle(); }))),
    h("div", { class: "row" }, m.authorized && careful(out, "Put out", `${who} loses the network now and stays out, also from an open network. It keeps its name and address for when you let it back in.`, "Put it out", "Putting it out…",
      () => run(out, async () => { await ask("POST", memberPath(n.id, m.address), { authorized: false }); open.delete(edit); }, `${who} is off the network.`, [], "members"), who),
    careful(forget, "Forget", `${who} loses the network, its name and its address. ${n.private ? "If it still wants in, it waits for approval again." : "This network is open, so it can come straight back. To keep it out, put it out instead."}`, "Forget it", "Forgetting it…",
      () => run(forget, async () => { await ask("DELETE", memberPath(n.id, m.address)); open.delete(edit); }, `${who} is forgotten.`, [], "members"), who))))];
}

function membersPart(n, list) {
  const all = list.filter(m => m.authorized || m.ipAssignments.length), filter = `find-${n.id}`, word = tidy(typed(filter));
  const found = word ? all.filter(m => `${m.name} ${m.address} ${m.ipAssignments}`.toLowerCase().includes(word)) : all;
  const self = `self-${n.id}`, here = networks.some(x => x.id === n.id);
  return h("section", { key: "members" }, h("h2", { id: "members", tabindex: "-1" }, "Members"),
    all.length > 10 && h("div", { class: "fields" }, field("find", filter, "Find a member", { hint: `By name or address. ${found.length} of ${all.length} match.` })),
    found.length > 0 && table("Members", ["Name", "IPv4 address", "Connection", ""], found.slice(0, 200).map(m => memberRows(n, m)).flat()),
    found.length > 200 && h("p", { class: "soft" }, "These are the first 200. Use the field above to find others."),
    !all.length && h("div", { class: "blank" }, h("p", {}, n.private ? "No members yet. Send the network ID to a machine, join there, and let it in here." : "No members yet. Send the network ID to a machine and join there.")),
    !here && h("div", { class: "row" }, h("p", { class: "soft" }, "This machine runs the network but is not on it."),
      button(busy.has(self) ? "Joining…" : "Put this machine on it", () => run(self, () => adopt(n.id), "This machine is on the network."), { id: self, busy: busy.has(self) }), errorLine(self)));
}

function accessPart(n) {
  const path = `/controller/network/${n.id}`, title = `title-${n.id}`;
  const who = (value, label, hint) => tick(`${value ? "ask" : "free"}-${n.id}`, label, hint, n.private === value, () => ask("POST", path, { private: value }), () => value ? "New machines now wait for approval." : "Anyone with the ID now gets in.", "radio", `access-${n.id}`);
  return h("section", { key: "access" }, h("h2", {}, "Access and name"),
    h("fieldset", { class: "ticks" }, h("legend", {}, "Who gets in"),
      who(true, "Machines you approve", "Each new machine waits on this page until you let it in."),
      who(false, "Anyone with the network ID", "They get in at once. Machines you put out stay out.")),
    h("fieldset", { class: "ticks" }, h("legend", {}, "Broadcasts"),
      tick(`broadcast-${n.id}`, "Pass broadcasts to all members", "Some programs find each other with them, such as games and printers. Without them there is less traffic. Finding addresses with ARP always works.",
        n.enableBroadcast, on => ask("POST", path, { enableBroadcast: on }), on => on ? "Broadcasts pass." : "Broadcasts are stopped.")),
    form(`rename-${n.id}`, () => run(`rename-${n.id}`, async () => {
      const name = typed(title, n.name).trim();
      if (!name) throw wrong("Give the network a name.", title);
      await ask("POST", path, { name });
    }, "The network has its new name.", [title]), h("div", { class: "fields" }, field(`rename-${n.id}`, title, "Name of the network", { saved: n.name })), submit(`rename-${n.id}`, "Rename", "Renaming…", drafts.has(title))));
}

function routesPart(n, list) {
  const path = `/controller/network/${n.id}`, id = `route-${n.id}`, to = `to-${n.id}`, via = `via-${n.id}`;
  return h("section", { key: "routes" }, h("div", { class: "head" }, h("h2", { id: "routes", tabindex: "-1" }, "Routes"),
      h("p", { class: "soft" }, "A route tells members which one of them leads to other addresses, such as the LAN of an office. Each member decides what it takes: public ranges and 0.0.0.0/0 only where its user allows them.")),
    n.routes.length > 0 && table("Routes", ["To", "Through", ""], n.routes.map(r => h("tr", { key: r.target, role: "row" }, cell("To", code(r.target)), cell("Through", r.via ? [code(r.via), memberAt(list, r.via)] : "The network itself"),
      h("td", { class: "act", role: "cell" }, button("Remove", () => run(id, () => ask("POST", path, { routes: n.routes.filter(x => x !== r) }), `The route to ${r.target} is gone.`, [], "routes"), { about: `the route to ${r.target}` }))))),
    form(id, () => run(id, async () => {
      const target = typed(to).trim(), through = typed(via).trim();
      if (!target) throw wrong("Type the range that the route leads to, such as 192.168.50.0/24.", to);
      await ask("POST", path, { routes: [...n.routes, { target, via: through || null }] });
    }, "Members get the new route now.", [to, via], to),
      h("div", { class: "fields" }, field(id, to, "To", { mono: true, example: "192.168.50.0/24", hint: "A range of addresses." }),
        field(id, via, "Through", { mono: true, list: `ips-${n.id}`, hint: "The IPv4 address of the member that leads there." })),
      h("datalist", { id: `ips-${n.id}` }, list.filter(m => m.authorized && m.ipAssignments.length).slice(0, 200).map(m => h("option", { value: m.ipAssignments[0] }, clean(m.name)))),
      submit(id, "Add route", "Adding…", drafts.has(to))));
}
const memberAt = (list, ip) => { const m = list.find(x => x.ipAssignments[0] === ip); return m && m.name ? h("span", { class: "soft" }, " ", named(m.name)) : null; };

function dnsPart(n) {
  const path = `/controller/network/${n.id}`, id = `dns-${n.id}`, domain = `domain-${n.id}`, servers = `servers-${n.id}`, off = `dnsoff-${n.id}`;
  return h("section", { key: "dns" }, h("div", { class: "head" }, h("h2", {}, "Names"), h("p", { class: "soft" }, "Members that allow it ask these name servers for everything under the domain, and nothing else.")),
    form(id, () => run(id, async () => {
      const d = typed(domain, n.dns.domain).trim(), s = typed(servers, n.dns.servers.join(", ")).split(/[\s,]+/).filter(Boolean);
      if (!d) throw wrong("Type the domain, such as lab.example.", domain);
      if (!s.length) throw wrong("Type the address of a name server, such as that of a member that runs one.", servers);
      await ask("POST", path, { dns: { domain: d, servers: s } });
    }, "Members use these name servers now, where it is allowed.", [domain, servers]),
      h("div", { class: "fields" }, field(id, domain, "Domain", { mono: true, saved: n.dns.domain, example: "lab.example" }), field(id, servers, "Name servers", { mono: true, saved: n.dns.servers.join(", "), hint: "1 to 4 IP addresses, with commas between them." })),
      h("div", { class: "row" }, submit(id, "Save names", "Saving…", drafts.has(domain) || drafts.has(servers)),
        n.dns.domain && button("Turn off", () => run(id, () => ask("POST", path, { dns: { domain: "", servers: [] } }), "The network has no name servers now.", [domain, servers]), { id: off, about: "names" }))));
}

const RULES = `# Nobody may use telnet
drop tcp dport 23

# Only 10.1.2.5 may open connections to the web server
accept tcp from 10.1.2.5/32 to 10.1.2.80/32 dport 443
drop tcp syn to 10.1.2.80/32`;
const GRAMMAR = `accept|drop [arp|ipv4|ipv6|ethertype 0xNNNN] [tcp|udp|icmp|icmp6|proto N] [syn]
            [from RANGE] [to RANGE] [sport A[-B]] [dport A[-B]]`;

function rulesPart(n) {
  const path = `/controller/network/${n.id}`, id = `rules-${n.id}`, box = `text-${n.id}`, saved = n.rules.join("\n"), text = typed(box, saved);
  const count = text.split("\n").length, bad = errors.get(id), line = bad && bad.line && bad.line <= count ? bad.line : 0;
  const save = () => run(id, () => ask("POST", path, { rules: text.split("\n") }), r => r.rules.length ? `${plural(r.rules.length, "rule is", "rules are")} in force.` : "No rules: everything passes.", [box]).then(() => {
    const e = errors.get(id), area = document.getElementById(box);
    if (!e || !e.line || !area) return;
    const lines = area.value.split("\n"), from = lines.slice(0, e.line - 1).join("\n").length + (e.line > 1 ? 1 : 0);
    area.focus();
    area.setSelectionRange(from, from + (lines[e.line - 1] || "").length);
  });
  return h("section", { key: "rules" }, h("div", { class: "head" }, h("h2", {}, "Rules"), h("p", { class: "soft" }, "What may pass between members, one rule on each line. The first one that fits decides. What fits none passes.")),
    form(id, save,
      h("label", { for: box, class: "unseen" }, "Rules, one on each line"),
      h("div", { class: "rules" },
        h("div", { class: "gutter", "aria-hidden": "true" }, Array.from({ length: Math.max(count, 5) }, (_, i) => h("span", { class: i + 1 === line ? "wrong" : undefined }, String(i + 1)))),
        h("div", { class: "paper" }, line > 0 && h("div", { key: "stripe", class: "stripe", "data-line": String(line) }),
          h("textarea", { key: "text", id: box, rows: String(Math.max(count, 5)), wrap: "off", spellcheck: "false", autocapitalize: "off", autocomplete: "off", value: text, placeholder: "drop tcp dport 23",
            "aria-invalid": bad ? "true" : undefined, "aria-describedby": bad ? `${id}-error` : undefined, oninput: e => { errors.delete(id); keep(box, saved)(e); } }))),
      h("div", { class: "row" }, submit(id, "Save rules", "Saving…", drafts.has(box)), drafts.has(box) && button("Undo changes", () => { drafts.delete(box); errors.delete(id); focusNext = box; draw(); }), h("span", { class: "hint" }, "Comments are not kept."))),
    h("details", { open: open.has("grammar"), ontoggle: e => { if (e.target.open) open.add("grammar"); else open.delete("grammar"); } }, h("summary", {}, "How to write rules"),
      h("div", { class: "stack" }, h("pre", { tabindex: "0", "aria-label": "An example" }, RULES), h("p", {}, "All words that a rule may have, in this order. ", h("code", {}, "syn"), " fits the first packet of a TCP connection."), h("pre", { tabindex: "0", "aria-label": "The grammar" }, GRAMMAR))));
}

function networkView(id) {
  const n = hosted.find(x => x.id === id), m = members.get(id), gone = `delete-${id}`;
  const back = h("p", {}, h("a", { href: "#hosted" }, "All networks you run"));
  if (!n) return [back, h("div", { class: "blank" }, h("h1", { id: "title", tabindex: "-1" }, "This network is not here"), h("p", {}, "This machine does not run a network with this ID. It may have been deleted."))];
  const list = m ? m.list : null;
  return [
    h("div", { class: "head" }, back, h("h1", { id: "title", tabindex: "-1" }, labelOf(n)), h("p", { class: "row" }, h("span", {}, "Network ID "), copied(n.id, "network ID")),
      h("p", { class: "soft" }, "Send the ID to each machine that should join. The range is ", code(n.subnet), ".")),
    list ? [waitingPart(n, list), membersPart(n, list)] : h("p", { class: "soft" }, "Asking for the members…"),
    accessPart(n), routesPart(n, list || []), dnsPart(n), rulesPart(n),
    h("section", { key: "end" }, h("h2", {}, "Delete the network"), h("div", { class: "row" }, careful(gone, "Delete this network", `Nobody can be let into ${nameOf(n)} or put out of it any more, and it does not come back. Members keep the last settings they got until they leave.`, "Delete it for good", "Deleting…",
      () => run(gone, async () => { await ask("DELETE", `/controller/network/${id}`); await go("#hosted"); }, `${nameOf(n)} is deleted.`, [], "title")))),
  ];
}

// ---- Peers ----

const ROLES = { AORTA: "Heart of the aorta", ARTERY: "Heart of an artery", HEART: "Heart set by hand", NODE: "Not on a network with us" };

function peersView() {
  const hearts = peers.filter(p => p.role !== "NODE"), others = peers.filter(p => p.member || p.role === "NODE").sort((a, b) => b.online - a.online || a.name.localeCompare(b.name) || a.address.localeCompare(b.address));
  // A machine can be both, and is then in both lists.
  const rows = (list, asHeart) => list.slice(0, 300).map((p, i) => h("tr", { key: p.address || `new-${i}`, role: "row" },
    cell("", h("div", { class: "stack" }, p.name && named(p.name), asHeart || !p.member ? h("span", {}, ROLES[p.role]) : !p.name && h("span", { class: "soft" }, "No name"), h("code", { class: "soft" }, p.address || "Address not known yet"))),
    cell("IPv4 address", p.ipAssignments.length ? p.ipAssignments.map(a => h("div", {}, code(a))) : "–"), cell("Path", pathOf(p)), cell("Round trip", h("span", { class: "num" }, p.online ? delay(p) : "–")),
    cell("Traffic", h("span", { class: "num" }, `${amount(p.rxBytes)} in, ${amount(p.txBytes)} out`))));
  const head = ["Name", "IPv4 address", "Path", "Round trip", "Traffic"];
  return [
    h("div", { class: "head" }, h("h1", { id: "title", tabindex: "-1" }, "Peers"),
      h("p", { class: "soft" }, "Machines this one talks to. A direct path is the fastest. When routers in between do not allow one, traffic goes through a heart, which cannot read it.")),
    h("section", {}, h("h2", {}, "Machines"), others.length ? table("Machines", head, rows(others, false))
      : h("div", { class: "blank" }, h("p", {}, networks.some(n => n.status === "OK") ? "Nobody else is on your networks yet. Send a network ID to another machine and join there." : "Other machines appear here once this one is on a network with them."),
        !networks.length && h("a", { href: "#networks" }, "Join a network"))),
    h("section", {}, h("h2", {}, "Hearts"), hearts.length ? table("Hearts", head, rows(hearts, true))
      : h("div", { class: "blank" }, h("p", {}, status.isHeart ? "This machine is a heart itself, and knows no other." : "This machine knows no heart. Hearts are servers that introduce machines to each other, so it needs at least one."), !status.isHeart && h("a", { href: "#arteries" }, "Add hearts with an artery"))),
  ];
}

// ---- Arteries ----

function arteriesView() {
  return [
    h("div", { class: "head" }, h("h1", { id: "title", tabindex: "-1" }, "Arteries"),
      h("p", { class: "soft" }, "An artery is a list of hearts that somebody runs, perhaps you. Hearts are servers that introduce machines to each other. A machine grafted to an artery uses its hearts beside those it has.")),
    form("graft", () => run("graft", async () => {
      let id = tidy(typed("graft-id")), seed = typed("graft-seed").trim();
      if (!ADDRESS.test(id)) throw wrong(id ? `The ID of an artery has 16 characters. This ${id.length === 16 ? "has one that no ID has" : `has ${id.length}`}.` : "Type the ID of the artery.", "graft-id");
      return ask("POST", `/artery/${id}`, seed ? { seed } : {});
    }, m => m.waiting ? "Asking for the artery. It appears below when it arrives." : "This machine is grafted to the artery now.", ["graft-id", "graft-seed"], "graft-id"),
      h("div", { class: "fields" }, field("graft", "graft-id", "Artery ID", { mono: true, hint: "16 characters." }),
        field("graft", "graft-seed", "Where to get it", { mono: true, wide: true, example: "KEY@HOST:PORT", hint: "One of its hearts, as KEY@HOST:PORT. If this machine has a heart already, the address of the artery's heart is enough. Leave it empty if you put the file into arteries.d." })),
      submit("graft", "Graft", "Asking…")),
    arteries.length ? h("section", {}, h("h2", { class: "unseen" }, "Arteries of this machine"), h("ul", { class: "items" }, arteries.map(m => {
      const id = `sever-${m.id}`;
      return h("li", { key: m.id }, h("div", { class: "stack" }, h("h2", {}, "Artery ", code(m.id)), m.waiting ? state("wait", "Has not arrived yet") : state("good", "In use")),
        m.waiting && h("p", { class: "notice" }, m.seed ? ["Asking ", code(m.seed), " for it. Check that this machine is on, that UDP reaches it, and that it is grafted to the artery itself."] : "Nobody has been named to get it from. Name one of its hearts above."),
        m.hearts.length > 0 && table(`Hearts of artery ${m.id}`, ["Heart", "Where", "Answers"], m.hearts.map(r => {
          const p = peers.find(x => x.address === r.address);
          return h("tr", { key: r.address, role: "row" }, cell("", code(r.address)), cell("Where", r.stableEndpoints.map(e => h("div", {}, code(e)))),
            cell("Answers", r.address === status.address ? "This machine" : p && p.online ? h("span", { class: "num" }, `Yes, in ${delay(p)}`) : "Not now"));
        })),
        h("div", { class: "row" }, careful(id, "Stop using it", "This machine forgets the artery and its hearts. Without another heart it cannot find other machines.", "Stop using it", "Stopping…", () => run(id, () => ask("DELETE", `/artery/${m.id}`), "This machine is no longer grafted to the artery.", [], "graft-id"), `artery ${m.id}`)));
    }))) : h("div", { class: "blank" }, h("h2", {}, "No arteries"), h("p", {}, "If somebody runs hearts for you, they give you an ID and a place to get the artery from. To make an artery of your own, run ", h("code", {}, "vein artery init"), " on a machine with a public address.")),
  ];
}

// ---- This machine ----

function machineView() {
  return [
    h("div", { class: "head" }, h("h1", { id: "title", tabindex: "-1" }, "This machine"), online()),
    h("dl", { class: "facts" },
      fact("Address", copied(status.address, "address of this machine"), h("p", { class: "hint" }, "Whoever runs a network lets this machine in by it.")),
      fact("Key", copied(status.publicIdentity, "key"), h("p", { class: "hint" }, "Others need it, with a public address and the port, to use this machine as a heart: KEY@HOST:PORT.")),
      fact("Hearts", status.isHeart ? "This machine is a heart. " : "", status.hearts ? `${status.heartsOnline} of ${status.hearts} answer` : status.isHeart ? "" : "None"),
      fact("Members reached", `${status.direct} directly, ${status.relayed} through a heart`),
      fact("Port", `${status.port}, UDP. Other machines reach this one better if the router forwards it.`),
      fact("Router", status.mappedEndpoint ? `Forwards ${status.mappedEndpoint} to this machine.` : status.portMapping === "off" ? "Not asked to forward the port, because vein.conf says so." : `The port is not forwarded: ${clean(status.portMapping)}.`),
      status.tcpFallbackActive && fact("UDP", "Blocked here. This machine reaches its hearts over TCP, which is slower."),
      fact("Version", status.version)),
  ];
}
const online = () => status.online ? state("good", status.isHeart ? "Online, serves as a heart" : "Online") : status.hearts ? state("bad", "Offline: no heart answers") : state("wait", "Has no heart");

// ---- The page around them ----

const WINDOWS = /Win/.test(navigator.platform);
const COMMAND = WINDOWS ? "vein ui" : "sudo vein ui";

function door() {
  const strange = problem === "stranger" && token;
  return h("div", { class: "door" }, h("p", { class: "brand" }, !strange && h("img", { src: "/icon.svg", alt: "" }), "Vein"), h("h1", { id: "title", tabindex: "-1" }, strange ? "This page has lost its access" : "Open this page from the command line"),
    strange && h("p", { class: "notice bad", role: "alert" }, strangerSays || "The program that answers here does not know the token of this page. Either the node has a new token, or it stopped and another program took its port."),
    h("p", {}, "Only somebody who may control this machine can use the page. Run this", WINDOWS && " in a prompt that you opened with “Run as administrator”", ", and it opens with access:"),
    h("pre", {}, COMMAND),
    form("token", () => { const t = typed("token-text").trim(); if (!t) { errors.set("token", { text: "Paste the token first." }); focusNext = "token-text"; draw(); return; } token = t; store.set(t); drafts.delete("token-text"); problem = ""; heard = false; provenAt = -Infinity; poll(); draw(); },
      h("div", { class: "fields" }, field("token", "token-text", "Or paste the token", { secret: true, wide: true, hint: "It is in the file authtoken.secret in the node's directory." })), submit("token", "Continue", "Continue")));
}

function frame() {
  const at = location.hash.slice(1).split("/")[0] || "networks", waiting = hosted.reduce((n, x) => n + (x.private ? x.waitingMembers : 0), 0);
  const link = (name, label, count) => h("li", {}, h("a", { href: `#${name}`, "aria-current": at === name ? "page" : undefined }, label, count));
  const count = n => n > 0 && h("span", { class: "count" }, String(n));
  const views = { networks: networksView, hosted: () => shownNetwork() ? networkView(shownNetwork()) : hostedView(), peers: peersView, arteries: arteriesView, machine: machineView };
  const trouble = status.problems;
  return h("div", { class: "frame" },
    h("header", { class: "side" }, h("div", {},
      h("div", { class: "me" }, h("p", { class: "brand" }, h("img", { src: "/icon.svg", alt: "" }), "Vein"), online(), h("span", { class: "own" }, h("span", { class: "unseen" }, "Address of this machine "), h("code", { class: "soft" }, status.address))),
      h("nav", { "aria-label": "Parts of this page" }, h("ul", {},
        link("networks", "Networks", count(networks.length)), link("hosted", "Networks you run", waiting ? h("span", { class: "count new" }, `${waiting} waiting`) : count(hosted.length)),
        link("peers", "Peers", count(peers.filter(p => p.online).length)), link("arteries", "Arteries", count(arteries.length)), link("machine", "This machine"))))),
    h("main", { id: "content", tabindex: "-1" },
      problem === "lost" && h("div", { key: "lost", class: "notice bad", role: "alert" }, h("p", {}, h("strong", {}, "The node does not answer. "), "What you see is from before. Start it with ", h("code", {}, WINDOWS ? "vein service start" : "sudo vein service start"), ". The page goes on by itself when it is back.")),
      problem !== "lost" && trouble.length > 0 && h("div", { key: "trouble", class: "notice" }, h("ul", {}, trouble.map(t => h("li", {}, clean(t)))), !status.hearts && !status.isHeart && at !== "arteries" && h("a", { href: "#arteries" }, "Go to arteries")),
      (views[at] || networksView)()));
}

function draw() {
  let page;
  if (!token || problem === "stranger") page = door();
  else if (status) page = frame();
  else page = h("div", { class: "door" }, h("p", { class: "brand" }, h("img", { src: "/icon.svg", alt: "" }), "Vein"), h("p", { role: "status" }, problem === "lost" ? "The node does not answer. This page goes on by itself when it is back." : "Asking the node…"));
  patch(app, [page]);
  const stripe = document.querySelector(".stripe");
  if (stripe) stripe.style.top = `${8 + 22 * (stripe.dataset.line - 1)}px`;
  const waiting = hosted.reduce((n, x) => n + (x.private ? x.waitingMembers : 0), 0);
  document.title = waiting && token ? `(${waiting}) Vein` : "Vein";
  if (focusNext) {
    const target = document.getElementById(focusNext);
    focusNext = "";
    if (target) target.focus();
  }
}

addEventListener("hashchange", () => {
  if (location.hash.startsWith("#token=")) { takeToken(); problem = ""; status = null; provenAt = -Infinity; }
  asking = ""; errors.clear(); focusNext = "title"; note.textContent = "";
  draw();
  // On a phone the list of places is wider than the screen.
  document.querySelector("nav [aria-current]")?.scrollIntoView({ inline: "nearest" });
  scrollTo(0, 0);
  poll();
});
// Its target is a place in the page, and not one of the views that the address names.
document.querySelector(".skip").addEventListener("click", e => { e.preventDefault(); document.getElementById("content")?.focus(); });
document.addEventListener("visibilitychange", () => { if (!document.hidden) poll(); });
draw();
poll();
})();
