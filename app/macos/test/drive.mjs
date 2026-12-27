// Uses the app as a person would, against two real nodes and against a stand-in for `vein` that misbehaves:
//   node app/macos/test/drive.mjs APP VEIN [PICTURES]
// APP is the build with TESTING=1, VEIN the program, and PICTURES a directory for pictures of the menu and the windows, if you
// want any: the menu then opens on the screen for moments. app/macos/test.sh runs it with all it needs. It takes about 40 seconds
// and no rights: a locked directory with the app directory of the node beside it stands in for being another user.
import { spawn, execFileSync, spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import assert from "node:assert/strict";

const [APP, VEIN, PICTURES] = process.argv.slice(2).map(p => resolve(p));
const work = realpathSync(mkdtempSync(join(tmpdir(), "vein-app-")));
const children = [];
const sleep = ms => new Promise(r => setTimeout(r, ms));
const at = name => join(work, name);
const vein = (dir, ...args) => execFileSync(VEIN, ["--dir", at(dir), ...args], { encoding: "utf8", timeout: 20000, stdio: ["ignore", "pipe", "pipe"], cwd: work });

async function until(what, f, ms = 15000) {
  const end = Date.now() + ms;
  for (;;) {
    let got, why;
    try { got = await f(); } catch (e) { why = e; }
    if (got) return got;
    if (Date.now() > end) throw why || new Error(`timed out: ${what}`);
    await sleep(50);
  }
}
const ended = child => child.exitCode !== null || child.signalCode !== null ? Promise.resolve() : new Promise(r => child.once("exit", r));

async function node(dir, ...args) {
  const child = spawn(VEIN, ["--dir", at(dir), "up", "--port", "0", ...args], { stdio: ["ignore", "ignore", "pipe"] });
  child.log = "";
  child.stderr.on("data", d => { child.log += d; });
  children.push(child);
  await until(`${dir} runs`, () => { if (child.exitCode !== null) throw new Error(child.log); return child.log.includes(", port "); });
  return child;
}

/** Starts the app and lets `do` tell it what to do. */
function open(env, ...args) {
  const child = spawn(join(APP, "Contents/MacOS/Vein"), args, { stdio: ["pipe", "pipe", "inherit"], env: { ...process.env, ...env } });
  children.push(child);
  const waiting = [];
  let part = "";
  child.stdin.on("error", () => {});
  child.stdout.on("data", d => { const all = (part + d).split("\n"); part = all.pop(); for (const l of all) waiting.shift()?.(JSON.parse(l)); });
  const a = { child };
  a.do = async (what, more = {}) => {
    const answer = new Promise(r => waiting.push(r));
    child.stdin.write(JSON.stringify({ what, ...more }) + "\n");
    const got = await Promise.race([answer, sleep(10000).then(() => { throw new Error(`no answer to ${what}`); })]);
    if (got.error) throw new Error(`${what} ${JSON.stringify(more)}: ${got.error}`);
    return got;
  };
  a.choose = (...path) => a.do("choose", { path });
  a.press = text => a.do("press", { text });
  // A window that has just come may not have the keyboard yet. A person would wait for it too.
  a.key = text => until(`the key ${text}`, () => a.do("key", { text }), 3000);
  a.type = text => until(`a field for ${text}`, () => a.do("type", { text }), 3000);
  a.look = () => a.do("look");
  /** Waits until what it shows is as `f` wants it, and returns that. */
  a.shows = async (what, f, ms) => {
    let l;
    await until(what, async () => { l = await a.look(); return f(l); }, ms).catch(e => { throw new Error(`${what}: ${e.message}\nIt shows ${JSON.stringify(l, null, 1)}`); });
    return l;
  };
  a.shoot = async name => { if (PICTURES) for (const mode of ["dark", "light"]) { await a.do("appearance", { text: mode }); await sleep(150); await a.do("shoot", { text: join(PICTURES, `${name}-${mode}`) }); } };
  a.shootMenu = async (name, open = "open menu", text) => {
    if (PICTURES) for (const mode of ["dark", "light"]) {
      await a.do("appearance", { text: mode });
      await a.do(open, { text });
      await sleep(500);
      await a.do("shoot", { text: join(PICTURES, `${name}-${mode}`) });
      await a.do("close menu");
      await sleep(300);
    }
  };
  a.quit = async () => { await a.choose("Quit"); await Promise.race([ended(child), sleep(5000).then(() => { throw new Error("it does not quit"); })]); assert.equal(child.exitCode, 0); };
  return a;
}
const item = (l, ...path) => path.reduce((o, t) => (o?.items || o?.menu)?.find(i => i.title === t), l);
const titles = o => (o.items || o.menu).map(i => i.title.replaceAll("\n", " "));
const says = (l, text) => l.window?.texts.some(t => t.includes(text));

let count = 0;
async function check(name, f) { await f(); count++; console.log(`ok  ${name}`); }
const SETTINGS = { allowManaged: "Set an address and routes in private ranges", allowGlobal: "Also use ranges on the public internet", allowDefault: "Send all internet traffic through the network", allowDNS: "Look up names of the network" };
const OFF = "Nothing is sent, and nobody on it sees this machine. It keeps its settings.";
const REST = ["Join a network…", "Copy the address of this machine", "Open the page of your networks…", "-", "Quit"];

async function realNodes() {
  const heart = await node("ctl", "--serve-heart");
  const id = vein("ctl", "id").split(/\s+/)[1], me = execFileSync("id", ["-un"], { encoding: "utf8" }).trim();
  const heartPort = Number(readFileSync(join(at("ctl"), "port"), "utf8"));
  const net = vein("ctl", "net", "new", "home", "10.77.0.0/24").trim();
  vein("ctl", "artery", "init", `127.0.0.1:${heartPort}`);
  vein("ctl", "artery", "sign", "artery.json");
  renameSync(at(`${id}.artery`), join(at("ctl"), "arteries.d", `${id}.artery`));
  vein("ctl", "graft", id);
  const invite = JSON.parse(vein("ctl", "net", "list", "--json"))[0].invite;
  assert.match(invite, /^vein1\//);
  let alice = await node("alice");
  const address = vein("alice", "id").split(/\s+/)[1];
  mkdirSync(at("guest"), { mode: 0 });
  symlinkSync(`${at("alice")}-app`, `${at("guest")}-app`);
  const env = { VEIN, VEIN_DIR: at("guest") };
  let a;

  await check("somebody who is not allowed sees nothing at login, and the reason when they open it", async () => {
    const quiet = open(env, "--at-login");
    await Promise.race([ended(quiet.child), sleep(8000).then(() => { throw new Error("it stays"); })]);
    assert.equal(quiet.child.exitCode, 0);
    a = open(env);
    const l = await a.shows("the reason", l => says(l, `sudo vein app allow ${me}`));
    assert.equal(l.icon, "away");
    assert.match(l.label, /^Vein: You may not use Vein yet/);
    assert(!l.window.buttons.includes("Join"));
    assert(!item(l, "Copy the address of this machine").enabled);
    await a.shoot("join-denied");
    await a.shootMenu("menu-denied");
    await a.key("escape");
    await a.shows("no window", l => !l.window);
  });

  await check("once allowed it says that there is no network yet, and copies the address", async () => {
    vein("alice", "app", "allow", me);
    const l = await a.shows("new", l => titles(l)[0] === "Not on a network yet");
    assert.deepEqual(titles(l).slice(-REST.length), REST);
    assert.equal(l.icon, "away");
    await a.choose("Copy the address of this machine");
    await a.shows("the address", l => l.clipboard === address);
  });

  await check("a second start shows the window of the first, and ends", async () => {
    const second = open(env);
    await ended(second.child);
    assert.equal(second.child.exitCode, 0);
    await a.shows("the window", l => l.window?.title === "Join a network");
    await a.key("escape");
    await a.shows("no window", l => !l.window);
    const login = open(env, "--at-login");
    await ended(login.child);
    await sleep(300);
    assert(!(await a.look()).window);
    await a.do("again");
    await a.shows("the window again", l => l.window?.title === "Join a network");
    await a.key("escape");
  });

  await check("the first time too, an invite from the clipboard can be used at once", async () => {
    await a.do("copy", { text: invite });
    await a.choose("Join a network…");
    const l = await a.shows("the invite", l => l.window?.field === invite);
    assert(l.window.buttons.includes("Join"), "it waits for the next line of `vein watch`");
    await a.type("");
    await a.key("escape");
    await a.shows("no window", l => !l.window);
  });

  await check("joining: what is wrong is said beside the text, and the text stays", async () => {
    await a.do("copy", { text: "something else" });
    await a.choose("Join a network…");
    let l = await a.shows("an empty field", l => l.window?.field === "");
    assert(!l.window.buttons.includes("Join"));
    assert.equal(l.window.focus, "Invite, or the ID of a network");
    await a.type("vein1/x");
    await a.key("return");
    l = await a.shows("the error", l => says(l, "missing"));
    assert.equal(l.window.field, "vein1/x");
    assert(l.window.texts.every(t => !t.startsWith("vein:") && !/^[a-z]/.test(t)), l.window.texts.join("|"));
    await a.shoot("join-error");
    await a.type("--help; $(touch pwned)");
    l = await a.shows("no error while typing", l => !says(l, "missing"));
    await a.press("Join");
    await a.shows("an error for that too", l => l.window?.buttons.includes("Join") && l.window.texts.length === 3);
    await a.press("Cancel");
    await a.shows("no window", l => !l.window);
  });

  await check("joining by an invite from the clipboard, and waiting for approval", async () => {
    await a.do("copy", { text: `  ${invite}\n` });
    await a.choose("Join a network…");
    await a.shows("the invite", l => l.window?.field === invite);
    await a.shoot("join");
    await a.key("return");
    const l = await a.shows("waiting", l => !l.window && l.icon === "attention");
    const own = l.menu.find(i => i.items);
    assert.equal(own.subtitle, "Waiting for approval");
    assert(titles(own).some(t => t.includes(address)));
    await a.shootMenu("menu-waiting");
    vein("ctl", "net", "allow", "home", address);
    const there = await a.shows("in", l => item(l, "home", "Copy 10.77.0.1"));
    assert.match(there.words, /\nhome: /);
    await a.choose("home", "Copy 10.77.0.1");
    await a.shows("the address", l => l.clipboard === "10.77.0.1");
    await a.shootMenu("submenu", "open submenu", "home");
  });

  await check("a network is turned off and on again, without a question", async () => {
    const real = name => vein("alice", "get", net, name).trim();
    let l = await a.look();
    const lines = titles(item(l, "home")), i = lines.indexOf("On");
    assert.deepEqual(lines.slice(i - 1, i + 3), ["-", "On", "-", "Copy 10.77.0.1"]);
    assert(item(l, "home", "On").on);
    await a.choose("home", "On");
    l = await a.shows("off", l => item(l, "home")?.subtitle === "Off");
    assert(!l.modal);
    assert.equal(real("on"), "0");
    const inside = titles(item(l, "home"));
    assert.equal(inside[0], "Off");
    // The menu breaks the text into lines itself.
    assert.equal(inside[1], OFF);
    assert.deepEqual(inside.slice(2), ["-", "On", "-", ...Object.values(SETTINGS), "-", "Leave…"]);
    assert(!item(l, "home", "On").on && item(l, "home", SETTINGS.allowManaged).on);
    // Whoever turned it off knows, so the icon asks for nothing.
    assert.equal(l.icon, "connected");
    await a.shootMenu("submenu-off", "open submenu", "home");
    await a.shootMenu("menu-off");
    await a.choose("home", "On");
    await a.shows("on again", l => item(l, "home", "On")?.on && item(l, "home", "Copy 10.77.0.1"));
    assert.equal(real("on"), "1");
  });

  await check("the settings: the two that take trust ask first", async () => {
    const real = name => vein("alice", "get", net, name).trim();
    for (const name of ["allowDefault", "allowGlobal"]) {
      await a.choose("home", SETTINGS[name]);
      await a.shows("the question", l => l.modal && says(l, "“home”") && says(l, "everybody who uses this machine"));
      await a.shoot(`ask-${name}`);
      await a.key("escape");
      await a.shows("no question", l => !l.modal);
      await sleep(300);
      assert.match(real(name), /0|false|off/);
      await a.choose("home", SETTINGS[name]);
      await a.shows("the question", l => l.modal);
      await a.press("Turn on");
      await a.shows("on", l => !l.modal && item(l, "home", SETTINGS[name]).on);
      assert.match(real(name), /1|true|on/);
      await a.choose("home", SETTINGS[name]);
      await a.shows("off without a question", l => !l.modal && !item(l, "home", SETTINGS[name]).on);
    }
    await a.choose("home", SETTINGS.allowDNS);
    await a.shows("on", l => item(l, "home", SETTINGS.allowDNS).on);
    await a.choose("home", SETTINGS.allowManaged);
    await a.shows("off", l => !item(l, "home", SETTINGS.allowManaged).on);
  });

  await check("the page of the networks", async () => {
    await a.choose("Open the page of your networks…");
    await a.shows("the question", l => l.modal);
    await a.shoot("ask-page");
    for (const bad of ["file:///etc/passwd", "localhost:9798", "javascript:alert(1)", "http://"]) {
      const { number } = await a.look();
      await a.type(bad);
      await a.press("Open");
      // It asks anew, in another window with the same words.
      await a.shows("no", l => l.modal && l.number !== number && says(l, "It has to start with http") && says(l, bad));
    }
    await a.type("https://nets.example/page");
    await a.key("return");
    await a.shows("it opens", l => l.browsed.length === 1 && l.browsed[0] === "https://nets.example/page");
    await a.choose("Open the page of your networks");
    await a.shows("it opens at once", l => !l.modal && l.browsed.length === 2);
    await a.choose("Change the address of that page…");
    await a.shows("the old one", l => l.modal && says(l, "https://nets.example/page"));
    await a.key("escape");
    await a.shows("no question", l => !l.modal);
  });

  await check("a node that stops, and one that comes back", async () => {
    alice.kill();
    await ended(alice);
    let l = await a.shows("off", l => titles(l)[0] === "Vein is not running");
    assert.equal(l.icon, "away");
    await a.choose("Join a network…");
    l = await a.shows("the reason in the window", l => says(l, "Vein is not running"));
    assert(!l.window.buttons.includes("Join"));
    alice = await node("alice");
    await a.shows("back", l => item(l, "home") && !says(l, "Vein is not running"));
    await a.key("escape");
  });

  await check("leaving, after a question", async () => {
    await a.choose("home", "Leave…");
    await a.shows("the question", l => l.modal && says(l, "Leave “home”?") && says(l, net));
    await a.shoot("ask-leave");
    await a.press("Cancel");
    await a.shows("still there", l => !l.modal && item(l, "home"));
    await a.choose("home", "Leave…");
    await a.shows("the question", l => l.modal);
    await a.press("Leave");
    await a.shows("gone", l => !item(l, "home"));
  });

  await check("quitting takes `vein watch` along, and leaves the node", async () => {
    const watch = () => spawnSync("pgrep", ["-P", String(a.child.pid)], { encoding: "utf8" }).stdout.trim();
    const pid = watch();
    assert.match(pid, /^\d+$/);
    await a.quit();
    await until("it ends", () => spawnSync("kill", ["-0", pid]).status !== 0, 3000);
    assert.equal(alice.exitCode, null);
  });
  heart.kill();
  alice.kill();
}

/** A `vein` that prints the file `says` for `watch`, does what the file `how` says after that, and fails at all else. */
async function badVein() {
  const fake = at("fake"), say = v => writeFileSync(at("says"), typeof v === "string" ? v : JSON.stringify(v)), how = v => writeFileSync(at("how"), v);
  writeFileSync(fake, `#!/bin/bash
cd "$(dirname "$0")"
printf '%s\\n' "$@" >>words
if [ "$1" = watch ]; then echo $$ >>watches; cat says; echo; case $(cat how) in hang) trap '' TERM; while :; do sleep 1; done;; end) exit 0;; esac; exec sleep 60; fi
if [ "$1" = wake ]; then : >"asked-$2"; while [ ! -e "answer-$2" ]; do sleep 0.05; done; fi
if [ "$1 $2" = "wake desk" ]; then echo "nas sent the packet on its LAN."; echo "The machine takes a moment to start."; exit 0; fi
echo "vein: %@ 100%s went <b>wrong</b>" >&2
exit 1
`, { mode: 0o755 });
  const network = (name, more) => ({ id: "0123456789abcdefghij", name, state: "ok", line: "Connected", help: "", addresses: ["10.0.0.1"], device: "vein0", allowManaged: true, allowGlobal: false, allowDefault: false, allowDNS: false, ...more });
  const on = networks => ({ state: "on", line: "Connected", help: "", version: "9", address: "0123456789", direct: 0, relayed: 0, problems: [], networks });
  const env = { VEIN: fake, VEIN_PATIENCE: "3" };
  const watches = () => readFileSync(at("watches"), "utf8").trim().split("\n");

  await check("names from other machines are only text, and short", async () => {
    how("stay");
    say({ ...on([network("%@%n<b>&File</b>"), network("a\n\u202Eb" + "x".repeat(300), { id: "1".repeat(20) })]), later: { a: [1] } });
    const a = open(env, "--at-login");
    const l = await a.shows("connected", l => l.icon === "connected");
    assert(!l.window);
    const names = l.menu.filter(i => i.items).map(i => i.title);
    assert.equal(names[0], "%@%n<b>&File</b>");
    assert(!item(l, "Wake a machine"), "there is nothing to wake");
    // Such a line comes from a Vein that cannot turn a network off.
    assert(!item(l, names[0], "On"));
    assert.match(names[1], /^a  bx{31}…$/);
    await a.shootMenu("menu");
    if (PICTURES) await a.do("icons", { text: join(PICTURES, "icons.png") });
    await a.choose(names[0], "Leave…");
    await a.shows("the question", l => says(l, "Leave “%@%n<b>&File</b>”?"));
    await a.press("Leave");
    await a.shows("what went wrong", l => l.modal && says(l, "%@ 100%s went <b>wrong</b>") && l.window.buttons.length === 1);
    await a.shoot("failed");
    await a.press("OK");
    await a.shows("nothing", l => !l.modal);
    assert.match(readFileSync(at("words"), "utf8"), /\nleave\n0123456789abcdefghij\n/);
    await a.quit();
  });

  await check("a member that is reached through a heart is there with the reason, and gone when it is direct", async () => {
    how("end");
    const help = "Both routers change ports: every place sees another one, so neither side knows where to send. It would help to forward a port.";
    say({ ...on([network("home")]), slow: [{ name: "nas", line: "nas\u202E is reached through a heart", help, later: 1 }, { line: "x".repeat(300) }] });
    const a = open({ VEIN: fake, VEIN_PATIENCE: "3" }, "--at-login");
    let l = await a.shows("the member", l => item(l, "nas  is reached through a heart"));
    assert.deepEqual(titles(item(l, "nas  is reached through a heart")).join(" "), help);
    assert(!l.menu.find(i => i.title.startsWith("xxx")).items, "without a reason there is nothing to open");
    // Slower is not broken.
    assert.equal(l.icon, "connected");
    assert.deepEqual(titles(l).slice(0, 6).map(t => t.slice(0, 20)), ["Connected", "-", "home", "-", "nas  is reached thro", "x".repeat(20)]);
    await a.shootMenu("menu-slow");
    say(on([network("home")]));
    l = await a.shows("no member", l => !titles(l).some(t => t.includes("through a heart")), 8000);
    assert(item(l, "home"));
    await a.quit();
  });

  await check("machines that were saved are there to wake, and it says what came of it", async () => {
    how("stay");
    say({ ...on([network("home")]), machines: ["desk", "shed"] });
    const a = open(env, "--at-login");
    let l = await a.shows("the machines", l => item(l, "Wake a machine"));
    assert.deepEqual(titles(item(l, "Wake a machine")), ["desk", "shed"]);
    await a.shootMenu("menu-wake", "open submenu", "Wake a machine");
    // Two at once: what comes of the second arrives while the first is still on the screen, and has to wait its turn.
    await a.choose("Wake a machine", "desk");
    await a.choose("Wake a machine", "shed");
    await until("both calls", () => existsSync(at("asked-desk")) && existsSync(at("asked-shed")));
    writeFileSync(at("answer-desk"), "");
    l = await a.shows("that it went", l => l.modal && says(l, "“desk” should wake up now") && says(l, "nas sent the packet on its LAN. The machine takes"));
    await a.shoot("woken");
    writeFileSync(at("answer-shed"), "");
    await sleep(1000);
    assert(says(await a.look(), "“desk” should wake up now"));
    await a.press("OK");
    await a.shows("that it did not", l => l.modal && says(l, "“shed” was not woken") && says(l, "went <b>wrong</b>"));
    await a.press("OK");
    // While it closes the menu does nothing.
    await a.shows("nothing", l => !l.modal);
    await a.quit();
  });

  await check("a `vein watch` that ends or hangs is started again", async () => {
    writeFileSync(at("watches"), "");
    how("end");
    say(on([network("one")]));
    const a = open(env);
    await a.shows("one", l => item(l, "one"));
    say(on([network("two")]));
    const from = Date.now();
    how("hang");
    await a.shows("two", l => item(l, "two"), 6000);
    assert(Date.now() - from > 1500, "it waits before it starts it again");
    say("no JSON at all");
    how("stay");
    await a.shows("the hanging one is killed and the next one makes no sense", l => titles(l)[0] === "Vein does not answer", 15000);
    await until("the next one", () => watches().length >= 3, 6000);
    assert.notEqual(spawnSync("kill", ["-0", watches()[1]]).status, 0);
    say(on([]));
    await a.shows("well again", l => l.icon === "connected", 12000);
    await a.quit();
  });

  await check("without the program it says so", async () => {
    const a = open({ VEIN: at("nothing") });
    await a.shows("not installed", l => titles(l)[0] === "Vein is not installed" && says(l, at("nothing")));
    await a.quit();
  });
}

let code = 0;
try { if (PICTURES) mkdirSync(PICTURES, { recursive: true }); await realNodes(); await badVein(); console.log(`${count} passed`); } catch (e) { console.error(e); code = 1; }
for (const c of children) c.kill("SIGKILL");
try { chmodSync(at("guest"), 0o700); } catch {}
rmSync(work, { recursive: true, force: true, maxRetries: 5 });
process.exit(code);
