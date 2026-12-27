// What somebody without rights can do with `vein` and the token that `vein app allow` gave them, with two real nodes:
//   node tools/user_test.mjs [VEIN]      VEIN is the program, by default out/vein
// The apps in the tray do all they do with these commands. A locked directory with the app directory of the node beside it
// stands in for being another user, so this needs no rights. lab/cases/cli.sh does it with a real one. It takes about half a minute.
import { spawn, execFileSync, spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync, symlinkSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import assert from "node:assert/strict";

const VEIN = resolve(process.argv[2] || join(import.meta.dirname, "../out/vein"));
const work = realpathSync(mkdtempSync(join(tmpdir(), "vein-user-")));
const children = [];
const sleep = ms => new Promise(r => setTimeout(r, ms));
const at = name => join(work, name);
const vein = (dir, ...args) => execFileSync(VEIN, ["--dir", at(dir), ...args], { encoding: "utf8", timeout: 20000, stdio: ["ignore", "pipe", "pipe"], cwd: work });
const fails = (dir, ...args) => { const r = spawnSync(VEIN, ["--dir", at(dir), ...args], { encoding: "utf8", timeout: 20000 }); assert.notEqual(r.status, 0, args.join(" ")); return r.stderr; };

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

async function start(dir, ...args) {
  const child = spawn(VEIN, ["--dir", at(dir), "up", "--port", "0", ...args], { stdio: ["ignore", "ignore", "pipe"] });
  child.log = "";
  child.stderr.on("data", d => { child.log += d; });
  children.push(child);
  await until(`${dir} runs`, () => { if (child.exitCode !== null) throw new Error(child.log); return child.log.includes(", port "); });
  return child;
}
const ended = child => child.exitCode !== null || child.signalCode !== null ? null : new Promise(r => child.once("exit", r));
const portOf = dir => Number(readFileSync(`${at(dir)}-app/port`, "utf8"));

/** Follows `vein watch` as an app does. */
function watch(dir) {
  const child = spawn(VEIN, ["--dir", at(dir), "watch"], { stdio: ["ignore", "pipe", "inherit"] });
  children.push(child);
  const w = { child, lines: [], now: null };
  let part = "";
  child.stdout.on("data", d => {
    const all = (part + d).split("\n");
    part = all.pop();
    for (const l of all) { w.now = JSON.parse(l); w.lines.push(w.now); }
  });
  w.is = (what, f) => until(`${what}: ${JSON.stringify(w.now)}`, () => w.now && f(w.now)).catch(e => { throw new Error(`${e.message}\nIt says ${JSON.stringify(w.now)}`); });
  return w;
}

let count = 0;
async function check(name, f) { await f(); count++; console.log(`ok  ${name}`); }

async function main() {
  const heart = await start("ctl", "--serve-heart");
  const id = vein("ctl", "id").split(/\s+/)[1], me = execFileSync("id", ["-un"], { encoding: "utf8" }).trim();
  const heartPort = Number(readFileSync(join(at("ctl"), "port"), "utf8"));
  const net = vein("ctl", "net", "new", "home", "10.77.0.0/24").trim();
  const invite = () => JSON.parse(vein("ctl", "net", "list", "--json"))[0].invite;

  await check("a network has no invite until its controller is on an artery", async () => {
    assert.equal(invite(), "");
    vein("ctl", "artery", "init", `127.0.0.1:${heartPort}`);
    vein("ctl", "artery", "sign", "artery.json");
    execFileSync("mv", [`${work}/${id}.artery`, `${at("ctl")}/arteries.d/`]);
    vein("ctl", "graft", id);
    assert.match(invite(), new RegExp(`^vein1/${net}/${id}/[0-9a-z]{154}@127\\.0\\.0\\.1:${heartPort}/$`));
  });

  let alice = await start("alice");
  const address = vein("alice", "id").split(/\s+/)[1];
  mkdirSync(at("guest"), { mode: 0 });
  symlinkSync(`${at("alice")}-app`, `${at("guest")}-app`);
  const w = watch("guest");
  await check("somebody who is not allowed hears how to change that", async () => {
    await w.is("denied", v => v.state === "denied" && v.help.includes(`vein app allow ${me}`));
    assert.match(fails("guest", "status"), /To use Vein without that: sudo vein app allow USER/);
    assert.match(fails("guest", "join", invite()), /no permission/);
    assert.match(vein("alice", "app", "allow", me), /can use the Vein app/);
    assert.equal(vein("alice", "app", "list"), `${me}\n`);
    await w.is("new", v => v.state === "new" && v.address === address && v.networks.length === 0);
    assert.equal(statSync(join(`${at("alice")}-app`, `${process.getuid()}.json`)).mode & 0o777, 0o400);
  });

  await check("one invite does what graft and join do", async () => {
    for (const [bad, why] of [["vein1/x", /missing/], [invite().slice(0, -1), /missing/], ["home", /not a network id/]]) assert.match(fails("guest", "join", bad), why);
    assert.equal((await w.is("still new", v => v.state === "new")), true);
    // As a mail program may have left it.
    assert.match(vein("guest", "join", ` "${invite().slice(0, 50)}\n  ${invite().slice(50)}"\n`), new RegExp(`^joined ${net} on vein0\\. Whoever runs it has to let ${address} in\n$`));
    await w.is("waiting", v => v.state === "on" && v.networks[0]?.state === "wait" && v.networks[0].help.includes(address));
    vein("ctl", "net", "allow", "home", address);
    // Without rights the node cannot make an interface, which is as good as it gets here.
    await w.is("in", v => v.networks[0].name === "home" && v.networks[0].addresses[0] === "10.77.0.1");
    assert.match(vein("guest", "join", invite()), new RegExp(`^joined ${net} on vein0`));
    assert.doesNotMatch(vein("guest", "join", invite()), /has to let/);
    assert.equal(JSON.parse(vein("guest", "arteries", "--json")).length, 1);
  });

  await check("a network is turned off without leaving it, and on again", async () => {
    vein("guest", "set", net, "allowDNS=1");
    vein("guest", "set", net, "on=0");
    await w.is("off", v => {
      const n = v.networks[0];
      return n.on === false && n.state === "off" && n.line === "Off" && n.help === "Nothing is sent or received, and nobody on the network sees this machine. Its settings are kept." && n.name === "home" && n.allowDNS && n.addresses.length === 0;
    });
    vein("guest", "set", net, "on=1");
    await w.is("on again", v => v.networks[0].on === true && v.networks[0].state !== "off" && v.networks[0].addresses[0] === "10.77.0.1" && v.networks[0].allowDNS);
    vein("guest", "set", net, "allowDNS=0");
  });

  await check("the four settings, and leaving", async () => {
    for (const [name, on] of [["allowDefault", "1"], ["allowGlobal", "1"], ["allowDNS", "1"], ["allowManaged", "0"]]) { vein("guest", "set", net, `${name}=${on}`); await w.is(name, v => v.networks[0][name] === (on === "1")); }
    assert.match(fails("guest", "net", "new", "mine", "10.9.0.0/24"), /takes an administrator/);
    assert.match(fails("guest", "peers"), /takes an administrator/);
    // The artery came with the invite of a user, so users may take it away. One of an administrator they may not.
    vein("guest", "sever", id);
    vein("alice", "graft", id, vein("ctl", "net", "invite", "home").split("/")[3]);
    assert.match(fails("guest", "sever", id), /only one can change it/);
    vein("guest", "leave", net);
    await w.is("gone", v => v.networks.length === 0);
    vein("guest", "join", net);
    await w.is("back with the safe settings", v => v.networks[0]?.allowManaged && !v.networks[0].allowDefault && !v.networks[0].allowGlobal && !v.networks[0].allowDNS);
  });

  await check("waking: what an administrator has saved, and nothing else", async () => {
    vein("alice", "wake", "save", "desk", "02:11:22:33:44:55");
    await w.is("the machine", v => v.machines.length === 1 && v.machines[0] === "desk");
    // Nobody bridges here, so this is as far as it gets.
    assert.match(fails("guest", "wake", "desk"), /no member of the networks here bridges a LAN/);
    for (const words of [["wake", "02:11:22:33:44:56"], ["wake", "save", "mine", "02:11:22:33:44:56"], ["wake", "forget", "desk"]]) assert.match(fails("guest", ...words), /takes an administrator/, words.join(" "));
    vein("alice", "wake", "forget", "desk");
    await w.is("none", v => v.machines.length === 0);
  });

  await check("a node that stops is off, and whoever takes its port learns nothing", async () => {
    const token = JSON.parse(readFileSync(join(`${at("alice")}-app`, `${process.getuid()}.json`), "utf8")).token, was = portOf("alice");
    // Killed, so the file with the port stays.
    alice.kill("SIGKILL");
    await ended(alice);
    await w.is("off", v => v.state === "off");
    const heard = [];
    const thief = createServer(s => { s.on("error", () => {}).on("data", d => { heard.push(String(d)); s.end(`HTTP/1.1 200 OK\r\nContent-Length: 2\r\n\r\n{}`); }); });
    await new Promise(r => thief.listen(was, "127.0.0.1", r));
    await w.is("a stranger", v => v.state === "denied" || v.line === "Vein does not answer");
    fails("guest", "join", invite());
    assert(heard.length > 0 && heard.every(x => x.startsWith("GET /proof ") && !x.includes(token)), heard.join());
    await new Promise(r => thief.close(r));
    // One that sends without end costs a moment and no memory.
    let sent = 0;
    const flood = createServer(s => { const more = () => { while (s.writable && s.write("x".repeat(65536))) sent += 65536; }; s.on("error", () => {}).on("drain", more); s.write("HTTP/1.1 200 OK\r\n"); more(); });
    await new Promise(r => flood.listen(was, "127.0.0.1", r));
    fails("guest", "status");
    assert(sent < 64e6, `it read ${sent} bytes`);
    flood.close();
    alice = await start("alice");
    await w.is("there again", v => v.state === "on" && v.networks.length === 1);
    assert.notEqual(portOf("alice"), 0);
  });

  await check("a wrong invite does no harm, and the right one mends it", async () => {
    vein("alice", "sever", id);
    vein("guest", "leave", net);
    // Whoever made it had mistyped the place of the heart.
    assert.match(vein("guest", "join", invite().replace(`:${heartPort}/`, ":1/")), /Its controller has not answered yet\. This machine goes on asking by itself\n$/);
    await w.is("lost", v => v.state === "offline" && v.networks[0]?.state === "wait");
    vein("guest", "join", invite());
    await w.is("connected", v => v.state === "on" && v.networks[0].addresses[0] === "10.77.0.1");
  });

  await check("who is put out is out at once, also with the token they had", async () => {
    const old = JSON.parse(readFileSync(join(`${at("alice")}-app`, `${process.getuid()}.json`), "utf8")).token;
    const status = token => fetch(`http://127.0.0.1:${portOf("alice")}/status`, { headers: { "X-Vein-Auth": token } }).then(r => r.status);
    assert.equal(await status(old), 200);
    vein("alice", "app", "forbid", me);
    await w.is("denied", v => v.state === "denied");
    await until("the old token is no good", async () => await status(old) === 401, 3000);
  });

  await check("watch is quiet when nothing changes, and ends when nobody reads", async () => {
    const quiet = w.lines.length;
    await sleep(5000);
    assert.equal(w.lines.length, quiet);
    w.child.stdout.destroy();
    await Promise.race([ended(w.child), sleep(20000).then(() => { throw new Error("it still runs"); })]);
  });
  heart.kill();
}

let code = 0;
// Whoever stops this must not leave nodes that run on behind.
for (const s of ["SIGINT", "SIGTERM", "SIGHUP"]) process.on(s, () => { for (const c of children) c.kill("SIGKILL"); process.exit(1); });
try { await main(); console.log(`${count} passed`); } catch (e) { console.error(e); code = 1; }
for (const c of children) c.kill("SIGKILL");
if (existsSync(at("guest"))) chmodSync(at("guest"), 0o700);
rmSync(work, { recursive: true, force: true, maxRetries: 5 });
process.exit(code);
