// Clicks through the page of the console as a person would, in a headless Chromium:
//   node web/console/test/page_test.mjs [VEIN]      VEIN is the program, by default out/vein
// One half has a real console, the real node it controls, and another one that joins. The other goes into all its corners, with
// web/console/test/mock_console.mjs in the place of both. They run side by side, in about a minute, and ONLY=real or ONLY=mock runs one. CHROME names the browser, or Playwright's is used. SHOTS names a directory for pictures of every view, in both themes
// and at two widths. LIMIT is how many seconds all may take, 240 by default. The nodes run without rights, so they have no interface. Everything else is real.
import { spawn, execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, readFileSync, existsSync, readdirSync, writeFileSync, mkdirSync } from "node:fs";
import { createServer as createHttp } from "node:http";
import { tmpdir, homedir } from "node:os";
import { join, resolve } from "node:path";
import assert from "node:assert/strict";
import { ended, freePort, sleep, until } from "../../../tools/waiting.mjs";
import { consoleTests, crowdTest } from "./page_console.mjs";

const VEIN = resolve(process.argv[2] || join(import.meta.dirname, "../../../out/vein"));
const SHOTS = process.env.SHOTS;
const work = mkdtempSync(join(tmpdir(), "vein-page-"));
const children = [];
const vein = (dir, ...args) => execFileSync(VEIN, ["--dir", join(work, dir), ...args], { encoding: "utf8", timeout: 20000, stdio: ["ignore", "pipe", "pipe"] });

function start(dir, ...args) {
  const child = spawn(VEIN, ["--dir", join(work, dir), "up", ...args], { stdio: ["ignore", "ignore", "pipe"] });
  child.log = "";
  child.stderr.on("data", d => { child.log += d; });
  children.push(child);
  return child;
}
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
  const child = spawn(browserPath(), ["--headless", "--remote-debugging-port=0", `--user-data-dir=${join(work, "chrome")}`, "--no-first-run", "--hide-scrollbars", "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
  children.push(child);
  let said = "";
  child.stderr.on("data", d => { said += d; });
  // The first start on a new machine reads all of it from the disk.
  const url = await until("the browser starts", () => /ws:\/\/\S+/.exec(said)?.[0], 60000).catch(e => { throw new Error(`${e.message}. It says:\n${said}`); });
  const socket = new WebSocket(url);
  await new Promise((yes, no) => { socket.onopen = yes; socket.onerror = no; });
  let last = 0;
  const calls = new Map(), listeners = [];
  socket.onmessage = m => {
    const v = JSON.parse(m.data);
    if (v.id) { const c = calls.get(v.id); calls.delete(v.id); if (v.error) c.no(new Error(v.error.message)); else c.yes(v.result); } else for (const l of listeners) l(v);
  };
  // A tab that hangs never answers. Without a limit nothing would say which check that was.
  const send = (method, params = {}, sessionId) => {
    const id = ++last, e = new Error(`the browser did not answer ${method} for a minute: ${JSON.stringify(params).slice(0, 200)}`);
    return new Promise((yes, no) => {
      const limit = setTimeout(() => { calls.set(id, { yes() {}, no() {} }); no(e); }, 60000), end = f => v => { clearTimeout(limit); f(v); };
      calls.set(id, { yes: end(yes), no: end(no) });
      socket.send(JSON.stringify({ id, method, params, sessionId }));
    });
  };
  return { send, listen: f => listeners.push(f) };
}

/** A tab with its own storage, and with everything it asked for and complained about. */
async function tab(b, url) {
  const { browserContextId } = await b.send("Target.createBrowserContext");
  const { targetId } = await b.send("Target.createTarget", { url: "about:blank", browserContextId });
  const { sessionId } = await b.send("Target.attachToTarget", { targetId, flatten: true });
  const send = (m, p) => b.send(m, p, sessionId);
  const t = { requests: [], complaints: [], asked: 0, stay: false, send };
  // A page in a hidden tab asks for nothing. Here each one is a person of its own, who looks at it.
  await send("Emulation.setFocusEmulationEnabled", { enabled: true });
  b.listen(v => {
    if (v.sessionId !== sessionId) return;
    if (v.method === "Network.requestWillBeSent") t.requests.push(v.params.request);
    // The page asks before somebody leaves it with something unsaved. `stay` is the answer.
    if (v.method === "Page.javascriptDialogOpening") { t.asked++; send("Page.handleJavaScriptDialog", { accept: !t.stay }); }
    if (v.method === "Runtime.exceptionThrown") t.complaints.push(v.params.exceptionDetails.exception?.description || v.params.exceptionDetails.text);
    if (v.method === "Log.entryAdded" && v.params.entry.source !== "network") t.complaints.push(v.params.entry.text);
  });
  for (const d of ["Page", "Runtime", "Network", "Log"]) await send(`${d}.enable`);
  await send("Page.addScriptToEvaluateOnNewDocument", { source: `
    // While \`click\` presses, nothing gets to the page that lands beside what it aimed at. Where the first click lands decides, since a label
    // passes its click on to its box.
    const hold = (e, first) => { if (window.only && !only.contains(first.target)) { e.preventDefault(); e.stopImmediatePropagation(); } };
    addEventListener("mousedown", e => hold(e, e), true);
    // The page refuses a click before the document hears of it.
    addEventListener("click", e => { window.lastClick ??= e; hold(e, lastClick); }, true);
    document.addEventListener("click", e => { window.takenClick ??= e; }, true);
    // Types as a person does. Setting \`value\` alone would go past the page, which keeps an eye on that.
    window.typeInto = (e, text, kind = "input") => { Object.getOwnPropertyDescriptor(Object.getPrototypeOf(e), "value").set.call(e, text); e.dispatchEvent(new Event(kind, { bubbles: true })); };` });
  t.eval = async js => {
    const r = await send("Runtime.evaluate", { expression: js, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };
  t.go = async url => {
    await send("Page.navigate", { url });
    // The answer comes before the browser is there, and a blank page that comes later ends the next navigation without a word.
    if (url === "about:blank") await until("the page is blank", () => t.eval("location.href === 'about:blank'"));
  };
  /** To another view, as by a link: the page stays, and all that somebody has typed. */
  t.to = path => t.eval(`history.pushState({}, "", ${JSON.stringify(path)})`);
  /** A page nobody looks at any more still asks the console every two seconds, in a process of its own. */
  t.close = () => b.send("Target.disposeBrowserContext", { browserContextId });
  t.path = () => t.eval("location.pathname + location.search + location.hash");
  t.text = () => t.eval("document.getElementById('app').innerText");
  // The style writes some words in capitals, and innerText with them.
  const has = async what => (await t.text()).toLowerCase().includes(what.toLowerCase());
  t.sees = (what, ms) => until(`the page shows "${what}". It shows:\n`, () => has(what), ms).catch(async e => { throw new Error(`${e.message}${await t.text()}`); });
  t.lacks = what => until(`the page no longer shows "${what}"`, async () => !(await has(what)));
  /** Where a finger would press the button, link or label with this name. A question has a button of the same name as the one that asks it, so `within` says where to look. */
  t.spot = (name, within = "") => until(`a control called "${name}"`, () => t.eval(`(() => {
      const name = ${JSON.stringify(name)};
      const e = [...document.querySelectorAll("${within} :is(button, a, label, summary)")].find(e => [e.getAttribute("aria-label") || e.innerText, e.innerText.trim().split("\\n")[0]].some(x => x.trim().toLowerCase() === name.toLowerCase()));
      if (!e || e.getAttribute("aria-disabled")) return null;
      e.scrollIntoView({ block: "center" });
      window.aimed = e;
      const r = e.getClientRects()[0], x = r.left + Math.min(r.width / 2, 40), y = r.top + r.height / 2, top = document.elementFromPoint(x, y);
      return top && (e.contains(top) || top.contains(e)) ? { x, y } : null;
    })()`)).catch(async e => { throw new Error(`${e.message}. The page at ${await t.path()} shows:\n${await t.eval("document.body.innerText")}`); });
  t.press = async (at, clickCount = 1) => { for (const type of ["mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type, ...at, button: "left", clickCount }); };
  /** Clicks it. The page takes no click on what has just moved or appeared, and it may move before the click is there. So
   * this tries again, as a person would. On a slow machine another button may have come to that place long before the click, and
   * the page takes that one for meant. A person would see it and not press, so the click does not get to the page then. After a
   * click that leads to another page there is nothing to ask any more. */
  t.click = (name, within) => until(`the page takes a click on "${name}"`, async () => {
    const at = await t.spot(name, within);
    await t.eval("window.only = window.aimed; window.lastClick = window.takenClick = null");
    await t.press(at);
    return !(await t.eval("window.only = null; window.aimed !== undefined && (!window.lastClick || lastClick !== window.takenClick || !aimed.contains(lastClick.target))").catch(() => false));
  });
  /** Opens the row of a member, or closes it. What its button says depends on which of the two it does, and on whether somebody may change something. */
  t.unfold = async who => t.click(await until(`a row for "${who}"`, () => t.eval(`["Edit", "Details", "Close"].map(x => x + " " + ${JSON.stringify(who)}).find(x => [...document.querySelectorAll(".people .act button")].some(b => b.getAttribute("aria-label") === x))`)));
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
  /** To the settings of the network on the screen, with these rows open. */
  t.settings = async (...rows) => {
    if (!(await t.path()).endsWith("/settings")) await t.click("Settings");
    await until("the settings are there", () => t.eval("location.pathname.endsWith('/settings') && document.querySelector('.settings') !== null"));
    for (const name of rows) {
      const at = await until(`a row called "${name}" with a button`, () => t.eval(`(() => {
        const e = [...document.querySelectorAll(".settings > li")].find(r => r.querySelector("h2").innerText === ${JSON.stringify(name)})?.querySelector(":scope > button");
        return e && { open: e.ariaExpanded === "true", name: e.getAttribute("aria-label") || e.innerText };
      })()`));
      if (!at.open) await t.click(at.name);
    }
  };
  /** And to its members. */
  t.people = async () => {
    if ((await t.path()).endsWith("/settings")) await t.click("Members");
    await until("the members are there", () => t.eval("!location.pathname.endsWith('/settings') && document.querySelector('.glance') !== null"));
  };
  t.go(url);
  return t;
}

/** What a person who cannot see or cannot use a mouse would trip over. */
const AUDIT = `(() => {
  const bad = [], ids = new Set();
  for (const e of document.querySelectorAll("[id]")) { if (ids.has(e.id)) bad.push("two elements are called " + e.id); ids.add(e.id); }
  for (const e of document.querySelectorAll(":is(input, textarea, select):not([hidden])")) if (!e.labels.length) bad.push("no label: " + e.id);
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
    // Two frames for the new theme and size, and then more until no colour is on its way to another. A page where nothing happens gets no
    // frames unless it asks, and then nothing would say that a colour has arrived.
    await t.eval("new Promise(r => { const wait = () => document.getAnimations().some(a => a.playState === 'running') ? requestAnimationFrame(wait) : r(true); requestAnimationFrame(() => requestAnimationFrame(wait)); })");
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
/** What has begun and is not through, and since when. A test that fails stays in here too, and says so itself. */
const open = new Map();
async function test(what, f) { open.set(what, Date.now()); await f(); open.delete(what); count++; console.log(`  ok  ${what}`); }

async function main() {
  const b = await browser();
  const real = process.env.ONLY !== "mock", mock = process.env.ONLY !== "real", given = { b, tab, look, test, until, sleep, AUDIT };
  await Promise.all([real && realTests(b), mock && consoleTests(given)]);
  if (mock) await crowdTest(given);
  console.log(`${count} passed`);
}

const PASSWORD = "a password of admin";

/** The page as people use it: a console with a login, the node it controls, and another machine that joins. */
async function realTests(b) {
  let heart = start("ctl", "--port", "0", "--serve-heart");
  await running("ctl");
  const address = vein("ctl", "id").split(/\s+/)[1], nodePort = port("ctl"), at = await freePort(), url = `http://127.0.0.1:${at}`;
  const again = async () => { heart = start("ctl", "--port", String(nodePort), "--serve-heart"); await running("ctl"); };
  const secrets = ["authtoken.secret", "controllertoken.secret"].map(f => readFileSync(join(work, "ctl", f), "utf8").trim());
  // Not the name of the machine that runs this.
  mkdirSync(join(work, "alice"), { mode: 0o700 });
  writeFileSync(join(work, "alice/vein.conf"), JSON.stringify({ machineName: "alices <i>laptop</i>" }));
  start("alice", "--port", "0");
  await running("alice");
  const alice = vein("alice", "id").split(/\s+/)[1];
  mkdirSync(join(work, "console"), { mode: 0o700 });
  writeFileSync(join(work, "console/console.conf"), JSON.stringify({ listen: [`127.0.0.1:${at}`], node: `127.0.0.1:${nodePort}` }));
  execFileSync(VEIN, ["--console-dir", join(work, "console"), "console", "user", "add", "admin"], { input: `${PASSWORD}\n`, timeout: 20000, stdio: ["pipe", "ignore", "pipe"] });
  const server = spawn(VEIN, ["--dir", join(work, "ctl"), "--console-dir", join(work, "console"), "console"], { stdio: ["ignore", "ignore", "pipe"] });
  server.log = "";
  server.stderr.on("data", d => { server.log += d; });
  children.push(server);
  await until("the console listens", () => server.log.includes("listening on"));

  const c = await tab(b, `${url}/`);
  await test("a login at a real console", async () => {
    await c.sees("Sign in");
    await c.type("Name", "admin");
    await c.type("Password", PASSWORD);
    await c.key("Enter", 13);
    await c.sees("No networks yet");
    assert(c.requests.every(r => new URL(r.url).host === `127.0.0.1:${at}`), "it asks nobody else");
    await look(c, "real-empty");
  });

  let net;
  await test("create a network, whose name is text", async () => {
    await c.click("Create network");
    await c.sees("Enter a name.");
    await c.type("Name", "home <b>lab</b>");
    await c.type("IPv4 range", "10.77.0.0/33");
    await c.click("Create network");
    await c.sees("Write the subnet as 10.1.2.0/24");
    await c.type("IPv4 range", "10.77.0.0/24");
    await c.click("Create network");
    await c.sees("No pending machines");
    net = JSON.parse(vein("ctl", "net", "list", "--json"))[0];
    assert.equal(net.name, "home <b>lab</b>");
    assert.equal(await c.eval("document.querySelectorAll('h1 b').length"), 0);
  });

  await test("without a heart it says how to set one up, and those steps work word for word", async () => {
    await c.sees("No invite available.");
    await c.click("Set up a heart");
    await c.sees("Sign it.");
    const steps = await c.eval("[...document.querySelectorAll('.how .steps pre, .how .steps .command code')].map(e => e.textContent)");
    assert.deepEqual(steps.slice(0, 2), ["VEIN_HEART=PUBLIC-ADDRESS:9797", "docker compose up -d"]);
    assert.equal(steps.length, 7);
    const own = steps.slice(2, 6).join("\n").replaceAll("sudo vein", '"$VEIN" --dir "$DIR"').replaceAll("sudo ", "").replaceAll("/var/lib/vein/", '"$DIR"/').replace(/PUBLIC-ADDRESS:\d+/, `127.0.0.1:${nodePort}`).replace(/ID$/, address);
    const said = execFileSync("/bin/sh", ["-ec", own], { cwd: work, encoding: "utf8", env: { ...process.env, VEIN, DIR: join(work, "ctl") } });
    assert(said.includes(`vein graft ${address} `), "signing prints what the last step asks for");
    assert.match(steps[6], /vein graft ID KEY@PUBLIC-ADDRESS:\d+$/);
    await c.sees("paste this invite");
    await look(c, "real-invite");
  });

  await test("another machine joins with the invite from the page, says who it is, and is approved with one click", async () => {
    const invite = await c.eval("document.querySelector('.add .steps .command code + button[id=copy-invite]').previousSibling.textContent");
    vein("alice", "join", invite);
    await c.sees("1 pending");
    // The page asks for the networks and then for the members. Who comes in between is in the title with the next look.
    await until("the title counts it", async () => (await c.eval("document.title")) === "(1) Vein");
    await c.sees("alices <i>laptop</i> · ");
    assert.match(vein("ctl", "net", "members", net.id), new RegExp(`${alice} .*alices <i>laptop</i> \\(.*, vein \\d`));
    await look(c, "real-waiting");
    await c.click(`Approve ${alice}`);
    await c.sees("No pending machines");
    assert.match(await c.eval("document.getElementById('note').innerText"), /^Approved alices <i>laptop<\/i> · 10\.77\.0\.1$/);
    assert.equal(await c.eval("document.activeElement.id"), "members");
    await until("alice is on it", () => vein("alice", "networks").includes("10.77.0.1"));
    await c.sees("Direct");
  });

  await test("change the name that it said, and give it an address and a bridge", async () => {
    await c.click("alices <i>laptop</i>, edit name");
    await c.type("Name", "alice \u202egnp.exe");
    await c.key("Enter", 13);
    await c.sees("A name has 1 to 63 bytes and no control characters.");
    await c.type("Name", "alice");
    await c.key("Enter", 13);
    await c.click("10.77.0.1, edit IPv4 address of alice");
    await c.type("IPv4 address of alice", "10.99.0.1");
    await c.key("Enter", 13);
    await c.sees("That address is outside the subnet, reserved or taken.");
    await c.type("IPv4 address of alice", "10.77.0.50");
    await c.key("Enter", 13);
    await c.sees("10.77.0.50");
    await c.unfold("alice");
    await c.click("Bridge");
    const m = await until("it is a bridge", () => JSON.parse(vein("ctl", "net", "members", net.id, "--json")).find(m => m.activeBridge));
    assert.deepEqual([m.name, m.ipAssignments, m.authorized], ["alice", ["10.77.0.50"], true]);
    await c.unfold("alice");
    await until("alice has the address", () => vein("alice", "networks").includes("10.77.0.50"));
  });

  await test("what is being typed stays while the page refreshes", async () => {
    await c.settings("Activity", "Name");
    await c.type("Name", "half a na");
    const before = c.requests.length;
    vein("ctl", "net", "name", net.id, alice, "alice in the attic");
    await c.sees("Renamed alice to alice in the attic");
    await until("two more refreshes", () => c.requests.length > before + 6);
    assert.deepEqual(await c.eval(`(e => [e.value, e.selectionStart, document.activeElement === e])(document.getElementById('title-${net.id}'))`), ["half a na", 9, true]);
    await c.type("Name", "home");
    await c.key("Enter", 13);
    await until("the new name", () => JSON.parse(vein("ctl", "net", "list", "--json"))[0].name === "home");
  });

  await test("rules, with the error at its line", async () => {
    await c.settings("Rules");
    await c.type("Rules, one per line", "drop tcp dport 23\n# fine\naccept everything\ndrop udp");
    await c.click("Save rules");
    await c.sees("Line 3:");
    assert.equal(await c.eval("document.querySelector('.gutter .wrong').innerText"), "3");
    assert.equal(await c.eval("(t => t.value.slice(t.selectionStart, t.selectionEnd))(document.activeElement)"), "accept everything");
    const [stripe, first] = await c.eval("[document.querySelector('.stripe').getBoundingClientRect().top, document.querySelector('.gutter .wrong').getBoundingClientRect().top]");
    assert.equal(stripe, first);
    await look(c, "real-rules");
    await c.type("Rules, one per line", "drop tcp dport 23\n# fine\ndrop udp dport 53");
    await c.click("Save rules");
    await until("the rules are saved", () => vein("ctl", "net", "rules", net.id) === "drop tcp dport 23\ndrop udp dport 53\n");
  });

  await test("routes, DNS, broadcast and access, as the node takes them", async () => {
    await c.settings("Routes", "DNS", "Broadcast and MTU", "Access");
    await c.type("Destination", "192.168.50.0/24");
    await c.type("Gateway", "10.99.0.1");
    await c.click("Add route");
    await c.sees("via must be a member's address or one in the subnet");
    await c.type("Gateway", "10.77.0.50");
    await c.click("Add route");
    await c.sees("192.168.50.0/24");
    await c.type("Domain", "lab.example");
    await c.type("DNS servers (optional)", "10.77.0.1 10.77.0.50");
    await c.click("Save DNS");
    await c.click("Forward broadcasts to all members");
    await c.click("Open");
    await c.sees("Open this network? Anyone with the network ID can join without approval.");
    await c.click("Open network");
    const now = () => JSON.parse(vein("ctl", "net", "list", "--json"))[0];
    await until("all of it is saved", () => { const n = now(); return n.routes.length === 1 && n.dns.servers.length === 2 && !n.enableBroadcast && !n.private; });
    await until("and the member has it", () => { const n = JSON.parse(vein("alice", "networks", "--json"))[0]; return n.dns.domain === "lab.example" && !n.broadcastEnabled; });
    await c.sees("Remove inactive machines");
    await c.eval(`(e => { typeInto(e, "168", "change"); })(document.querySelector("select[id^=stay-]"))`);
    await until("a week", () => now().strangerHours === 168);
    await c.click("Require approval if it fills up quickly");
    await until("it is on", () => now().approvalInRush);
    await c.click("Remove route to 192.168.50.0/24");
    await until("no routes", () => now().routes.length === 0);
    // The node was open before the page heard of it. Until then the page shows the old choice, and a click on that is none.
    await until("the page shows that it is open", () => c.eval(`!document.getElementById("free-${net.id}-yes") && document.getElementById("free-${net.id}").checked`));
    await c.click("Require approval");
    await until("by approval", () => now().private);
  });

  await test("another range, as the page shows it first and the node then makes it", async () => {
    const alice = () => JSON.parse(vein("alice", "networks", "--json"))[0].assignedAddresses[0], before = alice(), last = before.split("/")[0].split(".")[3];
    await c.settings("IPv4 range");
    await c.type("IPv4 range", "10.78.0.0/30");
    await c.click("Preview changes");
    await c.sees("Cannot change range");
    await c.type("IPv4 range", "10.78.0.0/16");
    await c.click("Preview changes");
    // Nobody has that address, so only a person can say what comes in its place.
    await c.sees("No member has the address of the name server 10.77.0.1");
    vein("ctl", "net", "dns", net.id, "lab.example", before.split("/")[0]);
    await c.sees("The network has changed since this preview.");
    await c.click("Preview again");
    await c.sees("Changes for 10.78.0.0/16");
    await look(c, "real-range");
    assert.equal(alice(), before);
    await c.click("Change range");
    await until("alice has the new address", () => alice() === `10.78.0.${last}/16`);
    // Back again, with the command.
    const plan = vein("ctl", "net", "subnet", net.id, "10.77.0.0/24").trim().split(/\s+/).pop();
    vein("ctl", "net", "subnet", net.id, "10.77.0.0/24", plan);
    await until("alice has the old one", () => alice() === before);
    await c.sees("10.77.0.0/24");
  });

  await test("the keyboard is enough, and shows where it is", async () => {
    await c.to("/console/hosted");
    await c.sees("Create network");
    await c.eval("document.activeElement.blur()");
    await c.go("about:blank");
    await c.go(`${url}/console/`);
    await c.sees("Create network");
    await c.key("Tab", 9);
    assert.equal(await c.eval("document.activeElement.className"), "skip");
    await c.key("Enter", 13);
    assert.equal(await c.eval("document.activeElement.id"), "content");
    const seen = new Set();
    for (let i = 0; i < 25; i++) {
      await c.key("Tab", 9);
      const [id, visible] = await c.eval("(e => [e.id || e.innerText.slice(0, 20), e === document.body || getComputedStyle(e).outlineStyle !== 'none' || !!e.closest('.rules')])(document.activeElement)");
      assert(visible, `no visible focus on ${id}`);
      seen.add(id);
    }
    for (const id of ["home", "new-name", "new-range"]) assert(seen.has(id), `${id} is not among ${[...seen]}`);
  });

  await test("revoke the access of a member, restore it, and remove the member", async () => {
    await c.click("home");
    await c.unfold("alice in the attic");
    await c.click("Revoke access for alice in the attic");
    await c.sees("It cannot join again until you restore access.");
    assert.equal(await c.eval("document.activeElement.textContent"), "Cancel");
    await c.key("Escape", 27);
    await c.lacks("It cannot join again until you restore access.");
    await c.click("Revoke access for alice in the attic");
    await c.click("Revoke access", ".ask");
    await until("alice is revoked", () => !vein("alice", "networks").includes("10.77.0.50"));
    await c.click("Revoked (1)");
    await c.click("Restore access for alice in the attic");
    await c.lacks("Restore access");
    await until("alice is back, with her address", () => vein("alice", "networks").includes("10.77.0.50"));
    await c.unfold("alice in the attic");
    await c.click("Remove alice in the attic");
    await c.sees("To join again, it needs approval.");
    await c.click("Remove", ".ask");
    await c.lacks("alice in the attic");
    await c.click(`Approve ${alice}`);
    await until("alice is in again", () => { const now = vein("alice", "networks"); if (!/ 10\.77\.0\.\d+\//.test(now)) throw new Error(now); return true; });
  });

  await test("the log on the page says who did all of that, and what came from the command line", async () => {
    await c.settings("Activity");
    for (const word of ["Created the network (10.77.0.0/24)", "Approved alices <i>laptop</i> (10.77.0.1)", "IP address of alice changed from 10.77.0.1 to 10.77.0.50", "Command line", "Removed alice in the attic"]) await c.sees(word);
    const row = await c.eval("[...document.querySelectorAll('.log tbody tr')].map(r => [...r.cells].slice(1).map(d => d.innerText.trim()).join(': '))");
    assert(row.includes("admin: Turned bridging on for alice") && row.includes("Command line: Renamed alice to alice in the attic"), row.join("\n"));
    await look(c, "real-log");
  });

  await test("a hostile name from another machine stays text", async () => {
    await c.people();
    vein("ctl", "net", "name", net.id, alice, "<img src=x onerror=alert(1)>");
    await c.sees("<img src=x onerror=alert(1)>");
    // Only who is in the network itself knows the names of its members among its peers.
    vein("ctl", "net", "expect", net.id, address);
    vein("ctl", "join", net.id);
    await c.click("Peers");
    await c.sees("Machines connected to this controller.");
    await c.sees("<img src=x onerror=alert(1)>");
    await look(c, "real-peers");
    assert.equal(await c.eval("[...document.images].filter(i => !i.src.endsWith('/mark.svg')).length"), 0);
    await c.click("Controller");
    await c.sees(vein("ctl", "id").split(/\s+/)[3]);
    await look(c, "real-controller");
    await c.click("Networks");
    await c.click("home");
  });

  await test("a node that is off is said to be off, and whoever takes its port gets no token", async () => {
    heart.kill();
    await ended(heart);
    await c.sees("is not responding.");
    for (const word of ["Online", "Direct", "No hearts"]) await c.lacks(word);
    await look(c, "real-lost");
    const heard = [], thief = createHttp((q, r) => { heard.push(JSON.stringify([q.url, q.headers])); r.writeHead(200, { "Content-Length": 2, Connection: "close" }); r.end("{}"); });
    await new Promise(r => thief.listen(nodePort, "127.0.0.1", r));
    await c.sees("so it did not get");
    assert(heard.length > 0 && heard.every(x => secrets.every(s => !x.includes(s))));
    thief.closeAllConnections();
    await new Promise(r => thief.close(r));
    // It comes back by itself, on the page where it was.
    await again();
    await c.sees("Members");
    await c.lacks("so it did not get");
  });

  await test("delete the network, and only with its name", async () => {
    await c.settings();
    await c.click("Delete… network");
    await c.type("Network name", "hom");
    await c.click("Delete network");
    await c.sees("This is not the name of this network.");
    await c.type("Network name", "home");
    await c.click("Delete network");
    await c.sees("No networks yet");
    assert.equal(vein("ctl", "net", "list", "--json"), "[]\n");
  });

  assert.deepEqual(c.complaints, [], "the browser complains about nothing");
}

let code = 0;
// LIMIT is in seconds. A good run takes about a minute, and two on a slow machine.
const limit = setTimeout(() => {
  console.error(`took too long. ${open.size ? "Not through yet:" : "No test was under way."}`);
  for (const [what, since] of open) console.error(`  after ${Math.round((Date.now() - since) / 1000)} s: ${what}`);
  clean(); process.exit(1);
}, (Number(process.env.LIMIT) || 240) * 1000);
function clean() { for (const c of children) c.kill("SIGKILL"); try { rmSync(work, { recursive: true, force: true, maxRetries: 5 }); } catch { /* The browser may still write. */ } }
// Whoever stops this must not leave a browser and nodes that run on behind.
for (const s of ["SIGINT", "SIGTERM", "SIGHUP"]) process.on(s, () => { clean(); process.exit(1); });
try { await main(); } catch (e) { console.error(e); code = 1; }
clearTimeout(limit);
clean();
process.exit(code);
