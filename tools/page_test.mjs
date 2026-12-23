// Clicks through the control page as a person would, with two real nodes on this machine and a headless Chromium:
//   node tools/page_test.mjs [VEIN]      VEIN is the program, by default out/vein
// Then once more as `vein console` serves it, with tools/mock_console.mjs behind it. ONLY=console or ONLY=node runs one half.
// CHROME names the browser, or Playwright's is used. SHOTS names a directory for pictures of every view, in both themes
// and at two widths. The nodes run without rights, so they have no interface. Everything else is real.
import { spawn, execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, readFileSync, existsSync, readdirSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join, resolve } from "node:path";
import assert from "node:assert/strict";
import { consoleTests } from "./page_console.mjs";

const VEIN = resolve(process.argv[2] || join(import.meta.dirname, "../out/vein"));
const SHOTS = process.env.SHOTS;
const work = mkdtempSync(join(tmpdir(), "vein-page-"));
const children = [];
const sleep = ms => new Promise(r => setTimeout(r, ms));
const vein = (dir, ...args) => execFileSync(VEIN, ["--dir", join(work, dir), ...args], { encoding: "utf8", timeout: 20000, stdio: ["ignore", "pipe", "pipe"] });

async function until(what, f, ms = 15000) {
  const end = Date.now() + ms;
  for (;;) {
    let got;
    try { got = await f(); } catch (e) { if (Date.now() > end) throw e; }
    if (got) return got;
    if (Date.now() > end) throw new Error(`timed out: ${what}`);
    await sleep(50);
  }
}

function start(dir, ...args) {
  const child = spawn(VEIN, ["--dir", join(work, dir), "up", ...args], { stdio: ["ignore", "ignore", "pipe"] });
  child.log = "";
  child.stderr.on("data", d => { child.log += d; });
  children.push(child);
  return child;
}
const ended = child => child.exitCode !== null || child.signalCode !== null ? null : new Promise(r => child.once("exit", r));
const port = dir => Number(readFileSync(join(work, dir, "port"), "utf8"));
const running = dir => until(`${dir} runs`, () => { vein(dir, "status"); return true; });

function browserPath() {
  if (process.env.CHROME) return process.env.CHROME;
  for (const base of [join(homedir(), "Library/Caches/ms-playwright"), join(homedir(), ".cache/ms-playwright")]) {
    if (!existsSync(base)) continue;
    for (const d of readdirSync(base).filter(n => n.startsWith("chromium_headless_shell-")).sort().reverse()) {
      for (const p of readdirSync(join(base, d))) {
        const at = join(base, d, p, "chrome-headless-shell");
        if (existsSync(at)) return at;
      }
    }
  }
  throw new Error("no browser: set CHROME");
}

// ---- The DevTools protocol, as far as this needs it ----

async function browser() {
  const child = spawn(browserPath(), ["--remote-debugging-port=0", `--user-data-dir=${join(work, "chrome")}`, "--no-first-run", "--hide-scrollbars", "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
  children.push(child);
  let said = "";
  child.stderr.on("data", d => { said += d; });
  const url = await until("the browser starts", () => /ws:\/\/\S+/.exec(said)?.[0]);
  const socket = new WebSocket(url);
  await new Promise((yes, no) => { socket.onopen = yes; socket.onerror = no; });
  let last = 0;
  const calls = new Map(), listeners = [];
  socket.onmessage = m => {
    const v = JSON.parse(m.data);
    if (v.id) { const c = calls.get(v.id); calls.delete(v.id); if (v.error) c.no(new Error(v.error.message)); else c.yes(v.result); } else for (const l of listeners) l(v);
  };
  const send = (method, params = {}, sessionId) => new Promise((yes, no) => { const id = ++last; calls.set(id, { yes, no }); socket.send(JSON.stringify({ id, method, params, sessionId })); });
  return { send, listen: f => listeners.push(f) };
}

/** A tab with its own storage, and with everything it asked for and complained about. */
async function tab(b, url) {
  const { browserContextId } = await b.send("Target.createBrowserContext");
  const { targetId } = await b.send("Target.createTarget", { url: "about:blank", browserContextId });
  const { sessionId } = await b.send("Target.attachToTarget", { targetId, flatten: true });
  const send = (m, p) => b.send(m, p, sessionId);
  const t = { requests: [], complaints: [], asked: 0, stay: false, send };
  b.listen(v => {
    if (v.sessionId !== sessionId) return;
    if (v.method === "Network.requestWillBeSent") t.requests.push(v.params.request);
    // The page asks before somebody leaves it with something unsaved. `stay` is the answer.
    if (v.method === "Page.javascriptDialogOpening") { t.asked++; send("Page.handleJavaScriptDialog", { accept: !t.stay }); }
    if (v.method === "Runtime.exceptionThrown") t.complaints.push(v.params.exceptionDetails.exception?.description || v.params.exceptionDetails.text);
    if (v.method === "Log.entryAdded" && v.params.entry.source !== "network") t.complaints.push(v.params.entry.text);
  });
  for (const d of ["Page", "Runtime", "Network", "Log"]) await send(`${d}.enable`);
  await send("Page.addScriptToEvaluateOnNewDocument", { source: "addEventListener('click', e => { window.lastClick ??= e; }, true)" });
  t.eval = async js => {
    const r = await send("Runtime.evaluate", { expression: js, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };
  t.go = url => send("Page.navigate", { url });
  t.path = () => t.eval("location.pathname + location.search + location.hash");
  t.text = () => t.eval("document.getElementById('app').innerText");
  // The style writes some words in capitals, and innerText with them.
  const has = async what => (await t.text()).toLowerCase().includes(what.toLowerCase());
  t.sees = (what, ms) => until(`the page shows "${what}". It shows:\n`, () => has(what), ms).catch(async e => { throw new Error(`${e.message}${await t.text()}`); });
  t.lacks = what => until(`the page no longer shows "${what}"`, async () => !(await has(what)));
  /** Where a finger would press the button, link or label with this name. */
  t.spot = name => until(`a control called "${name}"`, () => t.eval(`(() => {
      const name = ${JSON.stringify(name)};
      const e = [...document.querySelectorAll("button, a, label, summary")].find(e => [e.getAttribute("aria-label") || e.innerText, e.innerText.trim().split("\\n")[0]].some(x => x.trim().toLowerCase() === name.toLowerCase()));
      if (!e || e.getAttribute("aria-disabled")) return null;
      e.scrollIntoView({ block: "center" });
      window.aimed = e;
      const r = e.getClientRects()[0], x = r.left + Math.min(r.width / 2, 40), y = r.top + r.height / 2, top = document.elementFromPoint(x, y);
      return top && (e.contains(top) || top.contains(e)) ? { x, y } : null;
    })()`));
  t.press = async (at, clickCount = 1) => { for (const type of ["mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type, ...at, button: "left", clickCount }); };
  /** Clicks it. The page takes no click on what has just moved or appeared, and it may move before the click is there. So
   * this tries again, as a person would. After a click that leads to another page there is nothing to ask any more. */
  t.click = name => until(`the page takes a click on "${name}"`, async () => {
    const at = await t.spot(name);
    await t.eval("window.lastClick = null");
    await t.press(at);
    return !(await t.eval("window.aimed !== undefined && (!window.lastClick || lastClick.defaultPrevented || !aimed.contains(lastClick.target))").catch(() => false));
  });
  /** A double click, with the time between the two that a person needs. */
  t.twice = async name => { const at = await t.spot(name); await sleep(600); await t.press(at); await sleep(180); await t.press(at, 2); await sleep(300); };
  t.key = async (key, code, modifiers = 0) => { for (const type of ["keyDown", "keyUp"]) await send("Input.dispatchKeyEvent", { type, key, windowsVirtualKeyCode: code, text: type === "keyDown" && key === "Enter" ? "\r" : undefined, modifiers }); };
  /** Types into the field with this label, after what is there is selected. */
  t.type = async (label, text) => {
    await until(`a field called "${label}"`, () => t.eval(`(() => {
      const l = [...document.querySelectorAll("label")].find(l => l.innerText.trim() === ${JSON.stringify(label)}); if (!l) return false;
      const f = document.getElementById(l.htmlFor); f.focus(); f.select(); return document.activeElement === f;
    })()`));
    await send("Input.insertText", { text });
  };
  t.go(url);
  return t;
}

/** What a person who cannot see or cannot use a mouse would trip over. */
const AUDIT = `(() => {
  const bad = [], ids = new Set();
  for (const e of document.querySelectorAll("[id]")) { if (ids.has(e.id)) bad.push("two elements are called " + e.id); ids.add(e.id); }
  for (const e of document.querySelectorAll("input, textarea, select")) if (!e.labels.length) bad.push("no label: " + e.id);
  for (const e of document.querySelectorAll("button, a")) if (!(e.getAttribute("aria-label") || e.innerText).trim()) bad.push("no name: " + e.outerHTML);
  for (const e of document.querySelectorAll("[aria-describedby]")) for (const i of e.getAttribute("aria-describedby").split(" ")) if (i && !document.getElementById(i)) bad.push("described by nothing: " + i);
  if (document.querySelectorAll("h1").length !== 1) bad.push("not one h1");
  const wide = document.documentElement.scrollWidth - innerWidth;
  if (wide > 0) bad.push("wider than the screen by " + wide);
  const light = c => { const v = c.map(x => (x /= 255) <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
  const parts = c => { const m = /^rgba?\\(([^)]+)\\)/.exec(c); return m ? m[1].split(/[ ,/]+/).map(Number) : null; };
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) {
    const e = walk.currentNode.parentElement;
    if (!walk.currentNode.data.trim() || !e.checkVisibility() || e.closest(".skip, .unseen, [aria-disabled], noscript")) continue;
    let g = e, ground = null;
    while (g && !ground) { const p = parts(getComputedStyle(g).backgroundColor); if (p && (p.length < 4 || p[3] > 0.99)) ground = p; g = g.parentElement; }
    const a = light(parts(getComputedStyle(e).color)), b = light(ground), ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    if (ratio < 4.5) bad.push("contrast " + ratio.toFixed(2) + ": " + walk.currentNode.data.slice(0, 40));
  }
  return bad;
})()`;

async function look(t, name) {
  for (const theme of ["light", "dark"]) for (const [size, width, height] of [["wide", 1200, 900], ["phone", 375, 800]]) {
    await t.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: theme }] });
    await t.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: SHOTS ? 1.5 : 1, mobile: size === "phone" });
    await sleep(200);
    assert.deepEqual(await t.eval(AUDIT), [], `${name}, ${theme}, ${size}`);
    if (!SHOTS) continue;
    mkdirSync(SHOTS, { recursive: true });
    const tall = await t.eval("document.documentElement.scrollHeight");
    const { data } = await t.send("Page.captureScreenshot", { captureBeyondViewport: true, clip: { x: 0, y: 0, width, height: Math.min(tall, 3200), scale: 1 } });
    writeFileSync(join(SHOTS, `${name}-${theme}-${size}.png`), Buffer.from(data, "base64"));
  }
  await t.send("Emulation.setDeviceMetricsOverride", { width: 1200, height: 900, deviceScaleFactor: 1, mobile: false });
}

let count = 0;
async function test(what, f) { await f(); count++; console.log(`  ok  ${what}`); }

async function main() {
  const b = await browser();
  if (process.env.ONLY !== "console") await nodeTests(b);
  if (process.env.ONLY !== "node") await consoleTests({ b, tab, look, test, until, sleep, AUDIT });
  console.log(`${count} passed`);
}

async function nodeTests(b) {
  const heart = start("ctl", "--port", "0", "--serve-heart");
  await running("ctl");
  const [address, key] = vein("ctl", "id").trim().split("\n").map(l => l.split(/\s+/)[1]);
  const at = `${key}@127.0.0.1:${port("ctl")}`;
  start("alice", "--port", "0");
  await running("alice");
  const alice = vein("alice", "id").split(/\s+/)[1];
  const link = dir => vein(dir, "ui", "link").trim();
  const token = readFileSync(join(work, "ctl", "authtoken.secret"), "utf8").trim();

  await test("without a token there is only the page, and it says how to get in", async () => {
    const t = await tab(b, `http://127.0.0.1:${port("ctl")}/`);
    await t.sees("Open this page from the command line");
    await look(t, "door");
    assert(t.requests.every(r => ["/", "/page.css", "/page.js", "/icon.svg", "/mark.svg", "/mono.woff2", "/mono-bold.woff2", "/narrow.woff2"].includes(new URL(r.url).pathname)));
    await t.type("Or paste the token", "nonsense");
    await t.click("Continue");
    await t.sees("does not know the token");
    assert(t.requests.every(r => !JSON.stringify(r).includes("nonsense")), "a wrong token never leaves the page");
    await t.type("Or paste the token", token);
    await t.key("Enter", 13);
    await t.sees("This machine is not on a network yet");
  });

  await test("vein ui gives the browser the link, and says when there is none", async () => {
    const opener = join(work, "opener");
    writeFileSync(opener, `#!/bin/sh\nprintf %s "$1" >"${work}/opened"\n`, { mode: 0o755 });
    const ui = browser => execFileSync(VEIN, ["--dir", join(work, "ctl"), "ui"], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, BROWSER: browser } });
    assert.equal(ui(opener), `opened http://127.0.0.1:${port("ctl")}/ in the browser\n`);
    assert.equal(readFileSync(join(work, "opened"), "utf8"), link("ctl"));
    for (const bad of [join(work, "nothing"), "/usr/bin/false"]) assert.throws(() => ui(bad), e => e.status === 1 && e.stderr.includes("open this yourself") && e.stderr.includes(link("ctl")));
  });

  const c = await tab(b, link("ctl"));
  await test("the link opens it, and the token is gone from the address", async () => {
    await c.sees("This machine is not on a network yet");
    assert.equal(await c.eval("location.href"), `http://127.0.0.1:${port("ctl")}/`);
    assert.equal(await c.eval("sessionStorage.getItem('token')"), token);
    assert(c.requests.every(r => !r.url.includes(token) && !r.url.includes("token=")));
    assert(c.requests.every(r => new URL(r.url).host === `127.0.0.1:${port("ctl")}`), "it asks nobody else");
    await c.go(`http://127.0.0.1:${port("ctl")}/`);
    await c.sees("This machine is not on a network yet");
    await look(c, "networks-empty");
  });

  const a = await tab(b, link("alice"));
  await test("a node without a heart says so, and gets one by an artery", async () => {
    await a.sees("This node knows no heart");
    await a.click("Go to arteries");
    await a.sees("No arteries");
    await look(a, "arteries-empty");
    // The artery is made on the command line, with the steps that the page gives, word for word.
    await a.click("How to make an artery");
    await a.sees("Sign it.");
    await look(a, "arteries-how");
    const steps = await a.eval("[...document.querySelectorAll('.steps pre, .steps .command code')].map(e => e.textContent)");
    assert.equal(steps.length, 5);
    const own = steps.slice(0, 4).join("\n").replaceAll("sudo vein", '"$VEIN" --dir "$DIR"').replaceAll("sudo ", "").replaceAll("/var/lib/vein/", '"$DIR"/').replace(/PUBLIC-ADDRESS:\d+/, `127.0.0.1:${port("ctl")}`).replace(/ID$/, address);
    const said = execFileSync("/bin/sh", ["-ec", own], { cwd: work, encoding: "utf8", env: { ...process.env, VEIN, DIR: join(work, "ctl") } });
    assert(said.includes(`vein graft ${address} ${at}`), "signing prints what the last step asks for");
    assert.match(steps[4], /^sudo vein graft ID KEY@PUBLIC-ADDRESS:\d+$/);
    await a.type("Artery ID", "short");
    await a.click("Graft");
    await a.sees("The ID of an artery has 16 characters. This has 5.");
    assert.equal(await a.eval("document.activeElement.id"), "graft-id");
    await a.type("Artery ID", address.toUpperCase());
    await a.type("Where to get it", "nobody@x");
    await a.click("Graft");
    await a.sees("is not KEY@HOST:PORT.");
    await a.type("Where to get it", at);
    await a.click("Graft");
    await a.sees("In use");
    await a.sees("Yes, in");
    await a.lacks("This node knows no heart");
    await look(a, "arteries");
  });

  let net;
  await test("make a network, with this machine on it", async () => {
    await c.click("Make a network");
    await c.sees("You run no network yet");
    await look(c, "hosted-empty");
    await c.click("Make the network");
    await c.sees("Give the network a name.");
    await c.type("Name", "home <b>lab</b>");
    await c.type("IPv4 range", "10.77.0.0/33");
    await c.click("Make the network");
    await c.sees("Write the subnet as 10.1.2.0/24");
    await c.type("IPv4 range", "10.77.0.0/24");
    await c.click("Make the network");
    await c.sees("Nobody is waiting");
    net = JSON.parse(vein("ctl", "net", "list", "--json"))[0];
    assert.equal(net.name, "home <b>lab</b>");
    assert.equal(net.authorizedMembers, 1);
    await c.sees("10.77.0.1");
    assert.equal(await c.eval("document.querySelectorAll('h1 b').length"), 0, "a name is text");
  });

  await test("join it from the other machine", async () => {
    await a.click("Networks");
    await a.click("Join");
    await a.sees("Type the ID of the network.");
    await a.type("Join a network by its ID", alice);
    await a.click("Join");
    await a.sees("This is the address of a machine.");
    await a.type("Join a network by its ID", ` ${net.id} `);
    await a.key("Enter", 13);
    await a.sees("Waiting for approval");
    await a.sees(alice);
    await look(a, "networks-waiting");
  });

  await test("approve the member with one click", async () => {
    await c.sees("One machine waits for approval");
    assert.equal(await c.eval("document.title"), "(1) Vein");
    await look(c, "network-waiting");
    await c.click(`Allow ${alice}`);
    await c.sees("Nobody is waiting");
    assert.match(await c.eval("document.getElementById('note').innerText"), new RegExp(`Let ${alice} in as 10\\.77\\.0\\.2`));
    assert.equal(await c.eval("document.activeElement.id"), "members");
    // Without rights there is no interface, which the page has to say.
    await a.sees("10.77.0.2");
    await a.sees("No interface");
    await look(a, "networks");
  });

  await test("name a member and give it an address and a bridge", async () => {
    await c.click(`No name, change the name of ${alice}`);
    await c.type(`The name of ${alice}`, "alice \u202egnp.exe");
    await c.key("Enter", 13);
    await c.sees("A name has 1 to 63 bytes and no control characters.");
    await c.type(`The name of ${alice}`, "alice");
    await c.key("Enter", 13);
    await c.click("10.77.0.2, change the IPv4 address of alice");
    await c.type("The IPv4 address of alice", "10.99.0.1");
    await c.key("Enter", 13);
    await c.sees("That address is outside the subnet, reserved or taken.");
    await c.click("More about alice");
    await c.sees("It may bring in");
    await look(c, "member-edit");
    await c.type("The IPv4 address of alice", "10.77.0.50");
    await c.key("Enter", 13);
    await c.sees("10.77.0.50");
    await c.click("Bridge");
    await until("it is a bridge", () => JSON.parse(vein("ctl", "net", "members", net.id, "--json")).some(m => m.activeBridge));
    await c.click("More about alice");
    await c.lacks("It may bring in");
    const m = JSON.parse(vein("ctl", "net", "members", net.id, "--json")).find(m => m.address === alice);
    assert.deepEqual([m.name, m.ipAssignments, m.activeBridge, m.authorized], ["alice", ["10.77.0.50"], true, true]);
    await a.sees("10.77.0.50");
  });

  await test("what is being typed stays while the page refreshes", async () => {
    await c.type("Name of the network", "half a na");
    const before = c.requests.length;
    vein("ctl", "net", "name", net.id, alice, "alice in the attic");
    await c.sees("alice in the attic");
    await until("two more refreshes", () => c.requests.length > before + 12);
    assert.deepEqual(await c.eval("(e => [e.value, e.selectionStart, document.activeElement === e])(document.getElementById('title-" + net.id + "'))"), ["half a na", 9, true]);
    await c.type("Name of the network", "home");
    await c.key("Enter", 13);
    await until("the new name", () => JSON.parse(vein("ctl", "net", "list", "--json"))[0].name === "home");
  });

  await test("rules, with the error at its line", async () => {
    await c.type("Rules, one on each line", "drop tcp dport 23\n# fine\naccept everything\ndrop udp");
    await c.click("Save rules");
    await c.sees("Line 3:");
    assert.equal(await c.eval("document.querySelector('.gutter .wrong').innerText"), "3");
    assert.equal(await c.eval("(t => t.value.slice(t.selectionStart, t.selectionEnd))(document.activeElement)"), "accept everything");
    const [stripe, first] = await c.eval("[document.querySelector('.stripe').getBoundingClientRect().top, document.querySelector('.gutter .wrong').getBoundingClientRect().top]");
    assert.equal(stripe, first);
    await look(c, "network-rules");
    await c.type("Rules, one on each line", "drop tcp dport 23\n# fine\ndrop udp dport 53");
    await c.click("Save rules");
    await until("the rules are saved", () => vein("ctl", "net", "rules", net.id) === "drop tcp dport 23\ndrop udp dport 53\n");
  });

  await test("routes, names, broadcasts and who gets in", async () => {
    await c.type("To", "192.168.50.0/24");
    await c.type("Through", "10.99.0.1");
    await c.click("Add route");
    await c.sees("via must be a member's address or one in the subnet");
    await c.type("Through", "10.77.0.50");
    await c.click("Add route");
    await c.sees("192.168.50.0/24");
    await c.type("Domain", "lab.example");
    await c.type("Name servers", "10.77.0.1 10.77.0.50");
    await c.click("Save names");
    await c.click("Pass broadcasts to all members");
    await c.click("Anyone with the network ID");
    await c.sees("Nobody waits for approval now, but");
    await c.click("Open the network");
    const now = () => JSON.parse(vein("ctl", "net", "list", "--json"))[0];
    await until("all of it is saved", () => { const n = now(); return n.routes.length === 1 && n.dns.servers.length === 2 && !n.enableBroadcast && !n.private; });
    await a.sees("What it may do to this machine: addresses");
    await a.click("What it may do to this machine: addresses");
    await a.sees("lab.example");
    await a.click("Look up names of the network");
    await until("the setting", () => vein("alice", "get", net.id, "allowDNS") === "1\n");
    await look(c, "network");
    await look(a, "networks-permissions");
    await c.click("Remove the route to 192.168.50.0/24");
    await until("no routes", () => now().routes.length === 0);
    await c.click("Machines you approve");
    await until("by approval", () => now().private);
  });

  await test("peers, this machine, and the hosted networks", async () => {
    await a.click("Peers");
    await a.sees("Heart of an artery");
    await a.sees("Direct");
    await look(a, "peers");
    await a.click("This machine");
    await a.sees(vein("alice", "id").split(/\s+/)[3]);
    await look(a, "machine");
    await c.click("Networks you run");
    await c.sees("10.77.0.0/24");
    await look(c, "hosted");
    await c.click("home");
  });

  await test("the keyboard is enough, and shows where it is", async () => {
    await a.click("Networks");
    await a.sees("Network ID");
    await a.eval("document.activeElement.blur(); document.body.focus()");
    await a.go(`http://127.0.0.1:${port("alice")}/`);
    await a.sees("Network ID");
    await a.key("Tab", 9);
    assert.equal(await a.eval("document.activeElement.className"), "skip");
    await a.key("Enter", 13);
    assert.equal(await a.eval("document.activeElement.id"), "content");
    const seen = new Set();
    for (let i = 0; i < 40; i++) {
      await a.key("Tab", 9);
      const [id, visible] = await a.eval("(e => [e.id || e.innerText.slice(0, 20), e === document.body || getComputedStyle(e).outlineStyle !== 'none' || !!e.closest('.rules')])(document.activeElement)");
      assert(visible, `no visible focus on ${id}`);
      seen.add(id);
    }
    for (const id of ["join-id", `leave-${net.id}`]) assert(seen.has(id), id);
  });

  await test("put a member out, let it back, and leave", async () => {
    await c.click("More about alice in the attic");
    await c.click("Put out alice in the attic");
    await c.sees("stays out, also from an open network");
    assert.equal(await c.eval("document.activeElement.textContent"), "Cancel");
    await c.key("Escape", 27);
    await c.lacks("stays out, also from an open network");
    await c.click("Put out alice in the attic");
    await c.click("Put it out");
    await c.click("Put out and ignored (1)");
    await c.sees("Let back in");
    await a.sees("Waiting for approval");
    await c.click("Let back in alice in the attic");
    await c.lacks("Let back in");
    await a.sees("10.77.0.50");
    await a.click("Leave home");
    await a.click("Leave the network");
    await a.sees("This machine is not on a network yet");
    assert.equal(vein("alice", "networks", "--json"), "[]\n");
  });

  await test("forget a member, which then has to ask again", async () => {
    await c.click("More about alice in the attic");
    await c.click("Forget alice in the attic");
    await c.sees("it waits for approval again");
    await c.click("Forget it");
    await c.lacks("alice in the attic");
    assert.equal(JSON.parse(vein("ctl", "net", "members", net.id, "--json")).length, 1);
    vein("alice", "join", net.id);
    await c.click(`Allow ${alice}`);
    await until("alice is back", () => vein("alice", "networks").includes("10.77.0.2"));
  });

  await test("a hostile name from another machine stays text", async () => {
    vein("ctl", "net", "name", net.id, address, "<img src=x onerror=alert(1)>");
    await c.sees("<img src=x onerror=alert(1)>");
    await a.click("Peers");
    await a.sees("<img src=x onerror=alert(1)>");
    assert.equal(await a.eval("[...document.images].filter(i => !i.src.endsWith('/mark.svg')).length"), 0);
  });

  await test("when the node stops, whoever takes its port does not get the token", async () => {
    const was = port("ctl");
    heart.kill();
    await ended(heart);
    const { createServer } = await import("node:http");
    const heard = [];
    const thief = createServer((q, r) => { heard.push(JSON.stringify(q.headers)); r.setHeader("X-Vein-Proof", "0".repeat(64)); r.end("{}"); });
    await new Promise(r => thief.listen(was, "127.0.0.1", r));
    await c.sees("This page has lost its access");
    assert(heard.length > 0 && heard.every(x => !x.includes(token)));
    await look(c, "lost-access");
    thief.closeAllConnections();
    await new Promise(r => thief.close(r));
    // It comes back by itself, on the page where it was.
    start("ctl", "--port", String(was), "--serve-heart");
    await c.sees("Access and name");
  });

  await test("a node that is off is said to be off", async () => {
    const node = children.at(-1);
    node.kill();
    await ended(node);
    await c.sees("The node does not answer.");
    await c.sees("No answer");
    for (const word of ["Online", "Direct", "Has no heart"]) await c.lacks(word);
    await look(c, "lost");
    start("ctl", "--port", String(node.spawnargs.at(-2)), "--serve-heart");
    await c.lacks("The node does not answer.");
    await c.click("Delete this network");
    await c.type("Name of the network to delete", "hom");
    await c.click("Delete it for good");
    await c.sees("That is not the name of this network.");
    await c.type("Name of the network to delete", "home");
    await c.click("Delete it for good");
    await c.sees("You run no network yet");
  });

  assert.deepEqual([...c.complaints, ...a.complaints], [], "the browser complains about nothing");
}

let code = 0;
const limit = setTimeout(() => { console.error("took too long"); clean(); process.exit(1); }, 240000);
function clean() { for (const c of children) c.kill("SIGKILL"); try { rmSync(work, { recursive: true, force: true, maxRetries: 5 }); } catch { /* The browser may still write. */ } }
try { await main(); } catch (e) { console.error(e); code = 1; }
clearTimeout(limit);
clean();
process.exit(code);
