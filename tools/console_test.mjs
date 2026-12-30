// Runs a real node and real consoles on this machine, and treats the consoles as browsers and attackers would:
//   node tools/console_test.mjs [VEIN]      VEIN is the program, by default out/vein
// Everything listens on free ports of 127.0.0.1 and keeps its files in a directory that is gone afterwards. The node
// runs without rights, so it has no interface. It takes about half a minute.
import { spawn, execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, mkdtempSync, mkdirSync, rmSync, readFileSync, writeFileSync, symlinkSync, statSync, existsSync, readdirSync } from "node:fs";
import { createServer, connect } from "node:net";
import { connect as tlsConnect } from "node:tls";
import { X509Certificate, createHmac, randomBytes } from "node:crypto";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import assert from "node:assert/strict";
import { ended, freePort, sleep, until } from "./waiting.mjs";

const VEIN = resolve(process.argv[2] || join(import.meta.dirname, "../out/vein"));
const work = mkdtempSync(join(tmpdir(), "vein-console-"));
const children = [];

function start(...args) { return startWith({}, ...args); }
function startWith(env, ...args) {
  const child = spawn(VEIN, args, { stdio: ["ignore", "ignore", "pipe"], env: { ...process.env, ...env } });
  child.log = "";
  child.stderr.on("data", d => { child.log += d; });
  children.push(child);
  return child;
}
const stop = async child => { child.kill("SIGTERM"); await ended(child); };

const users = (dir, input, ...args) => execFileSync(VEIN, ["--console-dir", dir, "console", "user", ...args], { encoding: "utf8", input, timeout: 20000 });
const usersFail = (dir, input, ...args) => {
  const r = spawnSync(VEIN, ["--console-dir", dir, "console", "user", ...args], { encoding: "utf8", input, timeout: 20000 });
  assert.notEqual(r.status, 0, args.join(" "));
  return r.stderr;
};

/** Sends bytes and answers everything that comes back. */
function raw(port, text, { secure } = {}) {
  return new Promise((good, bad) => {
    const s = secure ? tlsConnect({ port, host: "127.0.0.1", rejectUnauthorized: false, ...secure }) : connect(port, "127.0.0.1");
    const got = [];
    s.on("data", d => got.push(d));
    s.on("error", e => got.length ? good(Buffer.concat(got)) : bad(e));
    s.on("close", () => good(Buffer.concat(got)));
    s.setTimeout(30000, () => s.destroy(new Error("no answer")));
    s.write(text);
  });
}

function parse(bytes) {
  const end = bytes.indexOf("\r\n\r\n");
  assert(end > 0, `half an answer: ${bytes}`);
  const [first, ...lines] = bytes.subarray(0, end).toString("latin1").split("\r\n");
  const headers = {};
  for (const l of lines) headers[l.slice(0, l.indexOf(":")).toLowerCase()] = l.slice(l.indexOf(":") + 2);
  const body = bytes.subarray(end + 4);
  if (headers["content-length"] !== undefined) assert.equal(body.length, Number(headers["content-length"]));
  const text = body.toString("utf8");
  return { status: Number(first.split(" ")[1]), headers, body, text, get json() { return JSON.parse(text); } };
}

/** A browser at one console: it keeps the cookie and says where it is. */
class Browser {
  constructor(port, { host = `127.0.0.1:${port}`, origin = `http://${host}`, secure } = {}) { Object.assign(this, { port, host, origin, secure, cookie: "" }); }
  async ask(method, path, body, more = {}) {
    const headers = { Host: this.host, ...(method === "GET" ? {} : { Origin: this.origin }), ...(this.cookie ? { Cookie: this.cookie } : {}), ...more };
    const data = body === undefined ? "" : typeof body === "string" ? body : JSON.stringify(body);
    if (data || method !== "GET") headers["Content-Length"] = Buffer.byteLength(data);
    const head = Object.entries(headers).filter(([, v]) => v !== null).map(([k, v]) => `${k}: ${v}\r\n`).join("");
    const r = parse(await raw(this.port, `${method} ${path} HTTP/1.1\r\n${head}\r\n${data}`, this));
    const set = r.headers["set-cookie"];
    if (set) this.cookie = set.slice(0, set.indexOf(";"));
    return r;
  }
  get(path, more) { return this.ask("GET", path, undefined, more); }
  post(path, body, more) { return this.ask("POST", path, body, more); }
  login(user, password) { return this.post("/console/login", { user, password }); }
}

/** A program that has the port of the node. It keeps everything it hears, and `say` makes an answer from that. */
async function squat(port, say) {
  const heard = [], open = new Set();
  const server = createServer(s => {
    let got = "";
    open.add(s);
    s.on("error", () => {}).on("close", () => open.delete(s)).on("data", async d => {
      heard.push(d.toString("latin1"));
      got += d.toString("latin1");
      if (!got.includes("\r\n\r\n")) return;
      const answer = await say(got);
      if (answer !== undefined) s.end(answer);
    });
  });
  await new Promise((good, bad) => server.once("error", bad).listen(port, "127.0.0.1", good));
  return { heard, text: () => heard.join(""), close: () => new Promise(r => { server.close(r); for (const s of open) s.destroy(); }) };
}
const http = (status, body) => `HTTP/1.1 ${status} X\r\nContent-Type: application/json\r\nContent-Length: ${Buffer.byteLength(body)}\r\nConnection: close\r\n\r\n${body}`;
const nonceOf = request => /^x-vein-nonce: (.*)\r$/im.exec(request)?.[1] ?? "";
const proof = (token, port, nonce) => createHmac("sha256", token).update(`vein api v1 ${port} ${nonce}`).digest("hex");

let count = 0;
async function check(name, f) {
  const from = Date.now();
  await f();
  count += 1;
  console.log(`ok  ${name} (${Date.now() - from} ms)`);
}

async function main() {
  const nodeDir = join(work, "node");
  const nodePort = await freePort(), port = await freePort(), uiPort = await freePort();
  const consoleDir = (name, conf) => {
    const dir = join(work, name);
    mkdirSync(dir, { mode: 0o700 });
    writeFileSync(join(dir, "console.conf"), JSON.stringify({ node: `127.0.0.1:${nodePort}`, ...conf }));
    return dir;
  };
  const startNode = async () => {
    const n = start("--dir", nodeDir, "up", "--port", String(nodePort));
    await until("the node runs", () => existsSync(join(nodeDir, "port")) && n.log.includes("address"));
    return n;
  };
  const startConsole = async dir => {
    const c = start("--dir", nodeDir, "--console-dir", dir, "console");
    await until("the console listens", () => { if (c.exitCode !== null) throw new Error(c.log); return c.log.includes("listening on"); });
    return c;
  };
  const dir = consoleDir("console", { listen: [`127.0.0.1:${port}`], hosts: ["vein.example.com"] });
  // Without a list of hearts there are no invites. In this one the node is the only heart, so it looks for nobody.
  for (const args of [["init", "--aorta", "198.51.100.1:9797"], ["sign", "aorta.json"]]) execFileSync(VEIN, ["--dir", nodeDir, "artery", ...args], { cwd: work, timeout: 20000 });
  copyFileSync(join(work, "aorta"), join(nodeDir, "aorta"));
  let node = await startNode();
  let made;

  await check("the command line keeps the users", async () => {
    made = users(dir, "\n", "add", "admin").match(/^password: (.+)$/m)[1];
    assert.match(made, /^[0-9a-z]{5}(-[0-9a-z]{5}){3}$/);
    assert(!users(dir, "viewer password\n", "add", "vic", "viewer").includes("password"));
    assert.equal(users(dir, "", "list"), "USER   ROLE\nadmin  admin\nvic    viewer\n");
    assert.match(usersFail(dir, "x\n", "add", "bob"), /8 to 256/);
    assert.match(usersFail(dir, "long enough\n", "add", "vic"), /already/);
    assert.match(usersFail(dir, "long enough\n", "add", "Bob"), /a-z/);
    assert.match(usersFail(dir, "", "remove", "admin"), /only admin/);
    assert.match(usersFail(dir, "", "remove", "bob"), /no user/);
    if (process.platform !== "win32") assert.equal(statSync(join(dir, "users.json")).mode & 0o777, 0o600);
    assert(!readFileSync(join(dir, "users.json"), "utf8").includes(made));
  });

  let console1 = await startConsole(dir);
  const admin = new Browser(port), vic = new Browser(port), stranger = new Browser(port);

  await check("mistakes in console.conf stop the console and name the key", async () => {
    for (const [name, conf, said] of [["bad1", { listen: [`0.0.0.0:${port}`] }, "listen: "], ["bad2", { https: "yes" }, "https: "], ["bad3", { colour: 1 }, "\"colour\""], ["bad4", { listen: [`127.0.0.1:${port}`] }, "listen: cannot listen"]]) {
      const r = spawnSync(VEIN, ["--console-dir", consoleDir(name, conf), "console"], { encoding: "utf8", timeout: 5000 });
      assert.equal(r.status, 1, name);
      assert(r.stderr.includes(said), r.stderr);
    }
  });

  await check("strangers get the login page and nothing else", async () => {
    assert.equal((await stranger.get("/")).headers.location, "/console/");
    for (const path of ["/console/", "/console/login"]) {
      const r = await stranger.get(path);
      assert(r.status === 200 && r.text.includes('data-mode="console"') && r.headers["content-security-policy"].includes("default-src 'none'"));
      for (const [, file] of r.text.matchAll(/(?:src|href)="([^"#]+)"/g)) {
        const at = new URL(file, `http://x${path}`).pathname;
        assert(at.startsWith("/console/") && (await stranger.get(at)).status === 200, at);
      }
    }
    for (const path of ["/api/status", "/api/controller/network", "/console/session", "/console/user"]) assert.equal((await stranger.get(path)).status, 401, path);
    assert.equal((await stranger.post("/api/controller/network", { name: "x", subnet: "10.9.0.0/24" })).status, 401);
  });

  await check("a login gives a cookie that scripts and other sites do not get", async () => {
    const r = await admin.login("admin", made);
    assert.deepEqual(r.json, { user: "admin", role: "admin", node: true, version: r.json.version });
    assert.match(r.headers["set-cookie"], /^vein-console=[0-9a-f]{64}; Path=\/; Max-Age=604800; HttpOnly; SameSite=Strict$/);
    assert.equal((await admin.get("/console/session")).json.user, "admin");
    assert.equal((await vic.login("vic", "viewer password")).json.role, "viewer");
    assert.equal((await stranger.login("admin", "not that one")).status, 401);
    assert.equal(stranger.cookie, "");
  });

  await check("an admin controls the node, a viewer looks", async () => {
    const net = await admin.post("/api/controller/network", { name: "home", subnet: "10.77.0.0/24" });
    assert.equal(net.status, 200, net.text);
    const path = `/api/controller/network/${net.json.id}`;
    assert.equal((await vic.get("/api/controller/network")).json[0].name, "home");
    assert.equal((await vic.get(path)).json.subnet, "10.77.0.0/24");
    for (const [method, body] of [["POST", { name: "mine" }], ["PUT", { name: "mine" }], ["DELETE"]]) assert.equal((await vic.ask(method, path, body)).status, 403);
    assert.equal((await admin.post(path, { name: "work" })).json.name, "work");
    assert.equal((await admin.post(path, { nonsense: 1 })).status, 400);
    assert.equal((await admin.get("/api/controller/network/nothing")).status, 400);
    // Whoever names the key for backups can read them, and with that be this controller. So that takes the machine, and not only the page.
    const backupKey = `age1${"q".repeat(58)}`;
    for (const body of [{ key: backupKey }, { key: "" }, { key: backupKey, hours: 6 }]) {
      const said = await admin.post("/api/controller/backup", body);
      assert.equal(said.status, 403);
      assert.match(said.json.error, /vein backup key/);
    }
    // The same goes for the handover key, which can give the network to another controller.
    for (const body of [{ key: "vein-key1/x/" }, {}]) {
      const said = await admin.post(`${path}/handover`, body);
      assert.equal(said.status, 403);
      assert.match(said.json.error, /vein net handover/);
    }
    assert.equal((await admin.get(path)).json.handoverKey, "");
    assert.deepEqual([(await admin.get("/api/controller/backup")).json.key, (await admin.post("/api/controller/backup", { hours: 6 })).json.hours], ["", 6]);
    assert.equal((await admin.ask("DELETE", path)).status, 200);
    for (const bad of ["/api/", "/api/../console/user", "/api/%2e%2e/x", "/api//status", "/api/status?x", "/api/status%0d%0aX:y"]) assert.equal((await admin.get(bad)).status, 400, bad);
    assert(!(await admin.get("/api/status")).text.includes(readFileSync(join(nodeDir, "authtoken.secret"), "utf8").trim()));
  });

  await check("the log names who changed something, and nobody can write another name into it", async () => {
    const ctl = (...args) => execFileSync(VEIN, ["--dir", nodeDir, ...args], { encoding: "utf8", timeout: 20000 });
    users(dir, "bob password\n", "add", "bob");
    const bob = new Browser(port);
    await bob.login("bob", "bob password");
    const net = (await admin.post("/api/controller/network", { name: "logged", subnet: "10.78.0.0/24" })).json.id, path = `/api/controller/network/${net}`;
    assert.equal((await bob.post(path, { description: "mine" }, { "X-Vein-By": "user admin" })).status, 200);
    assert.equal((await bob.post(path, { mtu: 1400 }, { "x-vein-by": "command" })).status, 200);
    ctl("net", "broadcast", net, "off");
    const token = readFileSync(join(nodeDir, "controllertoken.secret"), "utf8").trim();
    const direct = (more, body = '{"mtu":1300}') => raw(nodePort, `POST /controller/network/${net} HTTP/1.1\r\nHost: 127.0.0.1\r\nX-Vein-Auth: ${token}\r\n${more}Content-Length: ${body.length}\r\n\r\n${body}`).then(parse);
    assert.equal((await direct("X-Vein-By: somebody\r\n")).status, 400);
    assert.equal((await direct("")).status, 200);
    const log = (await vic.get(`${path}/change`)).json;
    assert.deepEqual(log.map(r => `${r.from} ${r.by}: ${r.text}`), ["program : MTU changed from 1400 to 1300", "command : Turned broadcast off", "user bob: MTU changed from 1320 to 1400", "user bob: Description set to mine", "user admin: Created the network (10.78.0.0/24)"]);
    assert(log.every(r => Math.abs(r.at - Date.now()) < 60000));
    assert.equal((await admin.post(`${path}/change`, [])).status, 405);
    const lines = ctl("net", "log", "logged").trim().split("\n");
    assert(lines[0].startsWith("WHEN") && lines.length === 6 && lines[1].includes("admin") && lines[4].includes("command line"), lines.join("\n"));
    assert.equal((await admin.ask("DELETE", path)).status, 200);
    assert.equal((await admin.get("/api/controller/change")).json[0].text, "Deleted the network");
    assert.equal(statSync(join(nodeDir, "changes.json")).mode & 0o777, 0o600);
    users(dir, "", "remove", "bob");
    assert.deepEqual((await admin.get("/console/change")).json.slice(0, 2).map(r => `${r.from}: ${r.text}`), ["command: Removed user bob", "command: Added user bob (admin)"]);
    assert.equal((await vic.get("/console/change")).status, 403);
  });

  await check("an admin of one network sees and changes nothing of another, and is gone after the expiry date", async () => {
    const make = async (name, subnet) => (await admin.post("/api/controller/network", { name, subnet })).json.id;
    const mine = await make("mine", "10.81.0.0/24"), other = await make("others-secret", "10.82.0.0/24"), who = "2kv8rqh37ns1dc5t";
    for (const id of [mine, other]) assert.equal((await admin.post(`/api/controller/network/${id}/member/${who}`, { authorized: true, name: id === mine ? "nas" : "hidden-machine" })).status, 200);
    assert.equal((await admin.post("/console/user/net", { password: "net password", role: "networks", networks: [mine] })).status, 200);
    const net = new Browser(port);
    assert.deepEqual((await net.login("net", "net password")).json.networks, [mine]);
    const at = `/api/controller/network/${mine}`, there = `/api/controller/network/${other}`;
    assert.deepEqual((await net.get("/api/controller/network")).json.map(n => n.name), ["mine"]);
    assert.equal((await net.post(at, { description: "by net" })).json.description, "by net");
    assert.equal((await net.get(`${at}/member`)).json[0].name, "nas");
    assert.equal((await net.post(`${at}/member/${who}`, { name: "box" })).json.name, "box");
    assert.equal((await net.get(`${at}/change`)).json[0].by, "net");
    assert.equal((await net.post(`${at}/subnet`, { subnet: "10.83.0.0/24" })).status, 200);
    const status = (await net.get("/api/status")).json;
    assert.deepEqual([status.address, status.problems, status.access], [mine.slice(0, 16), [], "controller"]);
    // They may approve machines, so they may also make an invite that does it, and revoke it.
    const made = await net.post(`${at}/ticket`, { once: true });
    assert(made.status === 200 && made.json.invite.startsWith(`vein1-secret/${mine}/`), made.text);
    assert.deepEqual((await net.get(`${at}/ticket`)).json.map(t => [t.id, t.by]), [[made.json.id, "net"]]);
    const theirs = (await admin.post(`${there}/ticket`, { once: true })).json.id;
    for (const [method, path] of [["GET", ""], ["POST", ""], ["DELETE", `/${theirs}`]]) assert.equal((await net.ask(method, `${there}/ticket${path}`, method === "POST" ? { once: true } : undefined)).status, 403, `${method} ${path}`);
    // The number of a ticket somewhere else is no way around that.
    assert.equal((await net.ask("DELETE", `${at}/ticket/${theirs}`)).status, 404);
    assert.equal((await admin.get(`${there}/ticket`)).json.length, 1);
    assert.equal((await net.ask("DELETE", `${at}/ticket/${made.json.id}`)).status, 200);
    assert.deepEqual((await net.get(`${at}/ticket`)).json, []);
    // Who talks to whom (askLinks) is only in the answer about one network, and so for whoever may ask about that.
    for (const id of [mine, other]) assert.equal((await admin.post(`/api/controller/network/${id}`, { askLinks: true })).status, 200);
    assert.deepEqual((await net.get(at)).json.links.pairs, []);
    assert(!(await net.get("/api/controller/network")).text.includes('"links"') && (await admin.get(there)).json.links);
    // Every way that leads anywhere else, and every way to write the other ID that the node might understand.
    const before = (await admin.get(there)).text, ways = [there, `${there}/member`, `${there}/member/${who}`, `${there}/change`, `${there}/ticket`, `${there}/subnet`, "/api/controller/change", "/api/controller", "/api/peer", `/api/peer/${who}`, "/api/network", "/api/artery", "/api/machine", "/api/blocked",
      `/api/controller/network/${other.toUpperCase()}`, `/api/controller/network/${other.replaceAll("0", "o")}`, `/api/controller/network/${other.replaceAll("1", "l")}/member`, "/console/user", "/console/change"];
    for (const path of ways) for (const method of ["GET", "POST", "PUT", "DELETE"]) {
      const r = await net.ask(method, path, method === "GET" ? undefined : { name: "taken" });
      assert([400, 403, 405].includes(r.status) && !r.text.includes("secret") && !r.text.includes("hidden"), `${method} ${path}: ${r.status} ${r.text}`);
    }
    for (const path of [`${at}/../${other}`, `${at}/%2e%2e/${other}`, `${at}//${other}`, `/api//controller/network/${other}`, `${at}?x=/${other}`]) assert.equal((await net.get(path)).status, 400, path);
    for (const [method, path, body] of [["DELETE", at], ["POST", "/api/controller/network", { name: "x", subnet: "10.84.0.0/24" }], ["POST", "/console/user/net", { role: "admin" }], ["POST", "/console/user/net", { networks: [mine, other] }]]) assert.equal((await net.ask(method, path, body)).status, 403, `${method} ${path}`);
    assert.equal((await admin.get(there)).text, before);
    assert.equal((await admin.get("/api/controller/network")).json.length, 2);
    // Two seconds are enough for an expiry date.
    assert.equal((await admin.post("/console/user/net", { until: Date.now() + 2000 })).status, 200);
    assert.equal((await net.get(at)).status, 200);
    await until("the time is over", async () => (await net.get(at)).status === 401);
    assert.equal((await net.login("net", "net password")).status, 403);
    assert.match(users(dir, "", "list"), new RegExp(`net +networks ${mine}, until 20\\d\\d-`));
    for (const path of [at, there, "/console/user/net"]) assert.equal((await admin.ask("DELETE", path)).status, 200);
  });

  await check("other names and other pages are refused", async () => {
    const r = await admin.get("/console/", { Host: "evil.example" });
    assert(r.status === 403 && r.text.includes('"hosts": ["evil.example"]'));
    assert.equal((await admin.get("/api/status", { Host: `127.0.0.1.evil.example:${port}` })).status, 403);
    assert.equal((await admin.get("/console/", { Host: "vein.example.com" })).status, 200);
    assert.equal((await admin.get("/console/", { Host: `localhost:${port}` })).status, 200);
    for (const more of [{ Origin: "http://evil.example" }, { Origin: null }, { Origin: "null" }, { Origin: `http://127.0.0.1:${port + 1}` }, { "Sec-Fetch-Site": "same-site" }, { "Sec-Fetch-Site": "cross-site" }]) {
      assert.equal((await admin.post("/api/controller/network", { name: "x", subnet: "10.9.0.0/24" }, more)).status, 403, JSON.stringify(more));
      assert.equal((await stranger.post("/console/login", { user: "admin", password: made }, more)).status, 403);
    }
    assert.equal((await admin.post("/api/controller/network", "{}", { Origin: null, "Sec-Fetch-Site": "same-origin" })).status, 400);
    assert.deepEqual((await admin.get("/api/controller/network")).json, []);
  });

  await check("users change on the page and on the command line, at once", async () => {
    assert.equal((await vic.get("/console/user")).status, 403);
    assert.equal((await admin.post("/console/user/bob", { password: "bob password", role: "admin" })).status, 200);
    const bob = new Browser(port), bob2 = new Browser(port);
    await bob.login("bob", "bob password");
    await bob2.login("bob", "bob password");
    assert.equal((await bob.post("/console/user/bob", { password: "new password" })).status, 400);
    assert.equal((await bob.post("/console/user/bob", { password: "new password", current: "wrong" })).status, 403);
    assert.equal((await bob.post("/console/user/bob", { password: "new password", current: "bob password" })).status, 200);
    assert.equal((await bob.get("/console/session")).status, 200);
    assert.equal((await bob2.get("/console/session")).status, 401);
    users(dir, "from a script\n", "password", "bob");
    assert.equal((await bob.get("/console/session")).status, 401);
    assert.equal((await bob.login("bob", "from a script")).status, 200);
    users(dir, "", "remove", "bob");
    assert.equal((await bob.get("/api/status")).status, 401);
    assert.equal((await admin.ask("DELETE", "/console/user/admin")).status, 409);
    assert.deepEqual((await admin.get("/console/user")).json.map(u => u.user), ["admin", "vic"]);
  });

  await check("a logout ends the session everywhere", async () => {
    const b = new Browser(port);
    await b.login("vic", "viewer password");
    const cookie = b.cookie;
    assert.equal((await b.post("/console/logout")).status, 200);
    assert.equal(b.cookie, "vein-console=");
    b.cookie = cookie;
    assert.equal((await b.get("/console/session")).status, 401);
  });

  await check("requests that make no sense get an answer, and hurt nobody", async () => {
    for (const [text, status] of [["GET / HTTP/1.0\r\n\r\n", 505], ["nonsense\r\n\r\n", 400], ["\r\n\r\n", 400], [`GET / HTTP/1.1\r\nHost: a\r\nHost: b\r\n\r\n`, 400],
      [`GET /${"a".repeat(9000)} HTTP/1.1\r\n\r\n`, 431], [`POST /console/login HTTP/1.1\r\nHost: 127.0.0.1\r\nTransfer-Encoding: chunked\r\n\r\n0\r\n\r\n`, 411],
      [`POST /console/login HTTP/1.1\r\nHost: 127.0.0.1\r\nSec-Fetch-Site: same-origin\r\nContent-Length: 100000\r\n\r\n${"x".repeat(100000)}`, 413],
      [`GET /\0 HTTP/1.1\r\n\r\n`, 400], [`OPTIONS /api/status HTTP/1.1\r\nHost: 127.0.0.1\r\n\r\n`, 405]]) {
      const r = parse(await raw(port, text));
      assert.equal(r.status, status, text.slice(0, 60));
    }
    // Two requests at once: the second one is not ours to guess at.
    assert.equal((await raw(port, `GET /console/icon.svg HTTP/1.1\r\nHost: localhost\r\n\r\nGET /console/icon.svg HTTP/1.1\r\nHost: localhost\r\n\r\n`)).toString().match(/HTTP\/1.1 200/g).length, 1);
    for (let i = 0; i < 200; i++) await raw(port, Buffer.from(Array.from({ length: 40 }, () => Math.floor(Math.random() * 256))).toString("latin1") + "\r\n\r\n").catch(() => {});
    assert.equal((await admin.get("/api/status")).status, 200);
  });

  await check("a node that stops and comes back is noticed", async () => {
    await stop(node);
    const r = await admin.get("/api/status");
    assert(r.status === 503 && r.json.error === `the node at 127.0.0.1:${nodePort} is not responding`);
    assert.equal((await admin.get("/console/session")).json.node, false);
    // Whoever takes the place of the node and never answers costs a moment.
    const held = [];
    const thief = createServer(s => held.push(s)).listen(nodePort, "127.0.0.1");
    await until("the thief listens", () => thief.listening);
    const from = Date.now();
    assert.equal((await admin.get("/console/session")).json.node, false);
    assert(Date.now() - from < 6000);
    for (const s of held) s.destroy();
    await new Promise(r => thief.close(r));
    node = await startNode();
    assert.equal((await admin.get("/api/status")).status, 200);
  });

  await check("the node proves that it knows its tokens, and says none", async () => {
    const [full, less, user] = ["authtoken.secret", "controllertoken.secret", "usertoken.secret"].map(f => readFileSync(join(nodeDir, f), "utf8").trim());
    const nonce = randomBytes(32).toString("hex");
    const get = (path, more = `X-Vein-Nonce: ${nonce}\r\n`, host = "127.0.0.1") => raw(nodePort, `GET ${path} HTTP/1.1\r\nHost: ${host}\r\n${more}\r\n`).then(parse);
    const r = await get("/proof");
    assert.deepEqual(r.json, { port: nodePort, proofs: [proof(less, nodePort, nonce), proof(full, nodePort, nonce), proof(user, nodePort, nonce)] });
    assert([full, less, user].every(t => !JSON.stringify([r.headers, r.text]).includes(t)));
    for (const bad of ["", "X-Vein-Nonce: \r\n", "X-Vein-Nonce: abc\r\n", `X-Vein-Nonce: ${nonce}0\r\n`, `X-Vein-Nonce: ${nonce.slice(1)} \r\n`]) assert.equal((await get("/proof", bad)).status, 400, bad);
    assert.equal((await get("/proof", undefined, "evil.example")).status, 403);
    assert.equal((await get("/proof", `Origin: http://evil.example\r\nX-Vein-Nonce: ${nonce}\r\n`)).status, 403);
    assert.equal((await get("/status")).status, 401);
  });

  await check("whoever takes the port of a node that is off does not get the token", async () => {
    const secrets = ["authtoken.secret", "controllertoken.secret"].map(f => readFileSync(join(nodeDir, f), "utf8").trim());
    const clean = t => { assert(t.heard.length > 0); for (const s of secrets) assert(!t.text().includes(s), "a token got out"); };
    // One console has the small token, and one the full one.
    const fullPort = await freePort(), fullDir = consoleDir("console-full", { listen: [`127.0.0.1:${fullPort}`] });
    writeFileSync(join(fullDir, "token"), secrets[0]);
    users(fullDir, "ann password\n", "add", "ann");
    const other = await startConsole(fullDir), ann = new Browser(fullPort);
    assert.equal((await ann.login("ann", "ann password")).json.node, true);
    assert.equal((await ann.get("/api/status")).json.access, "full");
    assert.equal((await admin.get("/api/status")).json.access, "controller");
    await stop(node);
    // A proof is good for a second, and that is the most a thief who hurries could use.
    await sleep(1100);

    for (const [name, say, words] of [
      ["one that makes something up", q => http(200, JSON.stringify({ port: nodePort, proofs: [proof("x", nodePort, nonceOf(q)), "0".repeat(64)] })), "does not know the token of the console"],
      ["one that says what it was asked", q => http(200, JSON.stringify({ port: nodePort, proofs: [nonceOf(q), nonceOf(q)] })), "does not know the token of the console"],
      ["a node from before proofs", () => http(401, '{"error":"send the token from authtoken.secret"}'), "older than this console"],
      ["one that says yes to everything", () => http(200, "{}"), "does not know the token of the console"],
      ["one that speaks no HTTP", () => "hello\r\n\r\n", "cannot prove that it is the node"],
      ["one that hangs up", () => "", "is not responding"],
      ["one that never stops", () => http(200, "x".repeat(2_000_000)), "cannot prove that it is the node"],
      ["one that complains", () => http(503, '{"error":"busy\\u001b[2J <b>"}'), "It said 503: busy?[2J <b>"],
    ]) {
      const thief = await squat(nodePort, say);
      for (const who of [admin, ann]) {
        const r = await who.get("/api/status");
        assert(r.status === (words.includes("is not responding") ? 503 : 502) && r.json.error.includes(words), `${name}: ${r.status} ${r.text}`);
        assert.equal((await who.post("/api/controller/network", { name: "secret name", subnet: "10.9.0.0/24" })).status, r.status);
        assert.equal((await who.get("/console/session")).json.node, false);
      }
      clean(thief);
      assert(!thief.text().includes("secret name"), "the question got out");
      await thief.close();
    }

    // One that passes the question on to the node, which runs at another port now.
    const elsewhere = await freePort();
    node = start("--dir", nodeDir, "up", "--port", String(elsewhere));
    await until("the node runs elsewhere", () => node.log.includes("address"));
    for (const [change, words] of [[a => a, `says that its port is ${elsewhere}`], [a => a.toString("latin1").replace(`"port":${elsewhere}`, `"port":${nodePort}`).replace(/Content-Length: \d+/, m => `Content-Length: ${Number(m.slice(16)) + String(nodePort).length - String(elsewhere).length}`), "does not know the token of the console"]]) {
      const relay = await squat(nodePort, async q => change(await raw(elsewhere, Buffer.from(q, "latin1"))));
      for (const who of [admin, ann]) { const r = await who.get("/api/status"); assert(r.status === 502 && r.json.error.includes(words), r.text); }
      clean(relay);
      await relay.close();
    }
    await stop(node);
    node = await startNode();
    for (const who of [admin, ann]) assert.equal((await who.get("/api/status")).status, 200);
    await stop(other);
    // The log says it once for each change, and not at every try.
    assert.equal(other.log.split("older than this console").length - 1, 2, other.log);
    assert(other.log.includes("does not know the token of the console") && other.log.split("\n").length < 20, other.log);
  });

  await check("one proof is enough for a second, and none is for long", async () => {
    const fakePort = await freePort(), myPort = await freePort(), token = randomBytes(24).toString("hex");
    let honest = true;
    const fake = await squat(fakePort, q => q.startsWith("GET /proof ") ? http(200, JSON.stringify({ port: fakePort, proofs: [proof(honest ? token : "x", fakePort, nonceOf(q))] })) : http(200, "{}"));
    const myDir = consoleDir("console-fake", { listen: [`127.0.0.1:${myPort}`], node: `127.0.0.1:${fakePort}` });
    writeFileSync(join(myDir, "token"), token);
    users(myDir, "ann password\n", "add", "ann");
    const c = await startConsole(myDir), ann = new Browser(myPort);
    await ann.login("ann", "ann password");
    await sleep(1100);
    fake.heard.length = 0;
    const from = Date.now();
    for (let i = 0; i < 10; i++) assert.equal((await ann.get("/api/status")).status, 200);
    assert(Date.now() - from > 900 || fake.heard.filter(h => h.startsWith("GET /proof ")).length === 1);
    const nonces = fake.text().match(/^x-vein-nonce: .*$/gim);
    assert.equal(new Set(nonces).size, nonces.length);
    assert(fake.text().includes(`Host: 127.0.0.1:${fakePort}\r\n`) && fake.heard.filter(h => h.startsWith("GET /proof ")).every(h => !h.includes(token)));
    // From now on it is somebody else.
    honest = false;
    await sleep(1100);
    fake.heard.length = 0;
    assert.equal((await ann.get("/api/status")).status, 502);
    assert(!fake.text().includes(token));
    await stop(c);
    await fake.close();
  });

  await check("the node may be behind its second listener, or have a name", async () => {
    const gatePort = await freePort(), myPort = await freePort();
    await stop(node);
    writeFileSync(join(nodeDir, "vein.conf"), JSON.stringify({ apiListen: `127.0.0.1:${gatePort}`, allowManagementFrom: ["127.0.0.1"] }));
    node = await startNode();
    await until("the gate is open", () => node.log.includes("other machines can use the API"));
    const names = [`127.0.0.1:${gatePort}`, `localhost:${nodePort}`];
    // Not every system knows such a name.
    if (spawnSync(VEIN, ["resolve", "vein.localhost"], { encoding: "utf8", timeout: 10000 }).stdout.includes("127.0.0.1\n")) names.push(`vein.localhost:${nodePort}`, `Vein.LocalHost:${gatePort}`);
    else console.log("    vein.localhost has no address here, so names are left out");
    for (const [i, at] of names.entries()) {
      const d = consoleDir(`console-at-${i}`, { listen: [`127.0.0.1:${myPort}`], node: at });
      users(d, "ann password\n", "add", "ann");
      // The directory of the console comes from the environment this time.
      const c = startWith({ VEIN_CONSOLE_DIR: d }, "--dir", nodeDir, "console");
      await until("the console listens", () => c.log.includes("listening on"));
      const ann = new Browser(myPort);
      assert.equal((await ann.login("ann", "ann password")).json.node, true, at);
      assert.equal((await ann.get("/api/status")).json.access, "controller");
      await stop(node);
      assert.equal((await ann.get("/api/status")).status, 503);
      node = await startNode();
      await until("the node is found again", async () => (await ann.get("/api/status")).status === 200);
      await stop(c);
    }
    // One that nobody knows costs no other guest anything.
    const d = consoleDir("console-nowhere", { listen: [`127.0.0.1:${myPort}`], node: "no-such-node.invalid:9797" });
    users(d, "ann password\n", "add", "ann");
    const c = await startConsole(d), ann = new Browser(myPort);
    const login = ann.login("ann", "ann password"), from = Date.now();
    assert.equal((await new Browser(myPort).get("/console/")).status, 200);
    assert(Date.now() - from < 1000);
    assert.equal((await login).json.node, false);
    assert.equal((await ann.get("/api/status")).status, 503);
    await until("the log names it", () => c.log.includes("cannot find no-such-node.invalid"), 12000);
    await stop(c);
    rmSync(join(nodeDir, "vein.conf"));
    await stop(node);
    node = await startNode();
  });

  await check("the console comes back too, and its users with it", async () => {
    await stop(console1);
    console1 = await startConsole(dir);
    assert.equal((await admin.get("/console/session")).status, 401);
    assert.equal((await admin.login("admin", made)).status, 200);
  });

  await check("a page of your own, for people who logged in", async () => {
    const ui = join(work, "ui"), other = consoleDir("console-ui", { listen: [`127.0.0.1:${uiPort}`], ui });
    mkdirSync(join(ui, "assets"), { recursive: true });
    mkdirSync(join(ui, ".git"));
    for (const [name, text] of [["index.html", "<h1>mine"], ["assets/app.js", "go()"], [".git/config", "secret"], ["../outside.txt", "secret"]]) writeFileSync(join(ui, name), text);
    symlinkSync(join(work, "outside.txt"), join(ui, "leak.txt"));
    users(other, "ann password\n", "add", "ann");
    const c = await startConsole(other), ann = new Browser(uiPort);
    assert.equal((await ann.get("/networks/x?tab=1")).headers.location, "/console/login?to=%2Fnetworks%2Fx%3Ftab%3D1");
    // Also for the start, or the login page would take what follows a # for a place in the console.
    assert.equal((await ann.get("/")).headers.location, "/console/login?to=%2F");
    assert.equal((await ann.get("/assets/app.js")).status, 302);
    await ann.login("ann", "ann password");
    const r = await ann.get("/");
    assert(r.text === "<h1>mine" && r.headers["content-security-policy"].includes("frame-ancestors 'none'"));
    assert.equal((await ann.get("/networks/x?tab=1")).text, "<h1>mine");
    const js = await ann.get("/assets/app.js?v=1");
    assert(js.text === "go()" && js.headers["content-type"] === "text/javascript; charset=utf-8");
    assert.equal((await ann.get("/assets/app.js", { "If-None-Match": js.headers.etag })).status, 304);
    for (const path of ["/leak.txt", "/.git/config", "/../outside.txt", "/%2e%2e/outside.txt", "/..%2foutside.txt", "/assets/..%5c..%5coutside.txt", "/assets/../../outside.txt", "//etc/passwd.txt", "/assets/app.js%00.txt"]) {
      const bad = await ann.get(path);
      assert(bad.status === 404 && !bad.text.includes("secret"), path);
    }
    assert.equal((await ann.get("/console/")).status, 200);
    assert.equal((await ann.get("/api/status")).status, 200);
    await stop(c);
  });

  await check("a hundred idle connections and slow ones keep nobody out", async () => {
    const idle = [];
    let closed = 0;
    const hold = text => new Promise(good => {
      const s = connect(port, "127.0.0.1", () => { if (text) s.write(text); good(s); });
      s.on("error", () => {}).on("close", () => { closed += 1; }).resume();
      idle.push(s);
    });
    for (let i = 0; i < 100; i++) await hold(i % 2 ? "" : "GET /console/ HTTP/1.1\r\nHost: loc");
    const drip = setInterval(() => { for (const s of idle) if (!s.destroyed) s.write("a"); }, 500);
    for (let i = 0; i < 20; i++) {
      const from = Date.now();
      assert.equal((await admin.get("/api/status")).status, 200);
      assert((await admin.get("/console/page.js")).status === 200 && Date.now() - from < 1500);
    }
    assert(closed < 100);
    // Many more than there are places. The first of them go, and the console goes on.
    for (let i = 0; i < 300; i++) await hold("");
    assert.equal((await admin.get("/api/status")).status, 200);
    assert.equal((await new Browser(port).login("vic", "viewer password")).status, 200);
    await until("slow ones are hung up on", () => closed === idle.length, 14000);
    clearInterval(drip);
  });

  await check("whoever does not read an answer keeps it to himself", async () => {
    const lazy = Array.from({ length: 40 }, () => { const s = connect(port, "127.0.0.1", () => s.write("GET /console/page.js HTTP/1.1\r\nHost: localhost\r\n\r\n")); s.on("error", () => {}); s.pause(); return s; });
    await sleep(200);
    assert.equal((await admin.get("/api/status")).status, 200);
    for (const s of lazy) s.destroy();
  });

  await check("HTTPS of the console's own, with a certificate that says its names", async () => {
    const securePort = await freePort();
    const own = consoleDir("console-tls", { listen: [`127.0.0.1:${securePort}`], hosts: ["vein.example.com"], https: "self-signed" });
    users(own, "ann password\n", "add", "ann");
    let c = await startConsole(own);
    const pem = readFileSync(join(own, "self-signed.pem"), "utf8"), cert = new X509Certificate(pem);
    if (process.platform !== "win32") assert.equal(statSync(join(own, "self-signed-key.pem")).mode & 0o777, 0o600);
    assert(c.log.includes(cert.fingerprint256.toLowerCase()) && !cert.ca && cert.verify(cert.publicKey));
    assert.equal(cert.subjectAltName, "DNS:localhost, IP Address:127.0.0.1, IP Address:0:0:0:0:0:0:0:1, DNS:vein.example.com");
    assert(Math.abs(new Date(cert.validTo) - Date.now() - 365 * 86400e3) < 60e3);
    // Node.js checks the certificate and the name, as a browser does that trusts it.
    for (const [host, servername] of [["localhost", "localhost"], ["vein.example.com", "vein.example.com"]]) {
      const b = new Browser(securePort, { host: `${host}:${securePort}`, origin: `https://${host}:${securePort}`, secure: { ca: pem, servername, rejectUnauthorized: true } });
      assert.match((await b.login("ann", "ann password")).headers["set-cookie"], /^__Host-vein-console=[0-9a-f]{64}; .*; Secure$/);
      assert.equal((await b.get("/api/status")).status, 200);
      assert.equal((await b.get("/console/page.js")).text, /^priv const PAGE_JS: str = r###"([\s\S]*?)"###$/m.exec(readFileSync(join(import.meta.dirname, "../node/console/page_files.blood"), "utf8"))[1]);
      assert.equal((await b.post("/api/controller/network", `{"x":"${"y".repeat(200000)}"}`)).status, 400);
      assert.equal((await b.post("/api/controller/network", "{}", { Origin: `http://${host}:${securePort}` })).status, 403);
    }
    assert.match(parse(await raw(securePort, `GET / HTTP/1.1\r\nHost: localhost\r\n\r\n`)).text, /https:/);
    for (let i = 0; i < 100; i++) await raw(securePort, Buffer.from([22, 3, i % 5, 0, 60, ...Array.from({ length: 60 }, () => Math.floor(Math.random() * 256))])).catch(() => {});
    // Connections that never finish the handshake keep nobody out.
    const idle = Array.from({ length: 100 }, (_, i) => { const s = connect(securePort, "127.0.0.1", () => { if (i % 2) s.write(Buffer.from([22, 3, 1])); }); return s.on("error", () => {}); });
    await sleep(100);
    const b = new Browser(securePort, { secure: {}, origin: `https://127.0.0.1:${securePort}` });
    assert.equal((await b.login("ann", "ann password")).status, 200);
    for (const s of idle) s.destroy();
    await stop(c);
    c = await startConsole(own);
    assert.equal(readFileSync(join(own, "self-signed.pem"), "utf8"), pem, "the certificate stays the same after a restart");
    await stop(c);

    // The same files, as if somebody had brought them.
    const given = consoleDir("console-files", { listen: [`127.0.0.1:${securePort}`], https: { certificate: join(own, "self-signed.pem"), key: join(own, "self-signed-key.pem") } });
    c = await startConsole(given);
    assert.equal((await new Browser(securePort, { secure: { ca: pem, servername: "localhost", rejectUnauthorized: true } }).get("/console/")).status, 200);
    await stop(c);
    const wrong = consoleDir("console-wrong", { listen: [`127.0.0.1:${securePort}`], https: { certificate: join(own, "self-signed.pem"), key: "none.pem" } });
    const r = spawnSync(VEIN, ["--console-dir", wrong, "console"], { encoding: "utf8", timeout: 5000 });
    assert(r.status === 1 && r.stderr.includes("https: ") && r.stderr.includes("none.pem"), r.stderr);
  });

  await check("a stranger who never stops guessing keeps nobody else out", async () => {
    const far = await freePort(), behind = consoleDir("behind", { listen: [`127.0.0.1:${far}`], hosts: ["vein.example.com"], https: "proxy" });
    users(behind, "bob password\n", "add", "bob");
    const c = await startConsole(behind), from = ip => ({ "X-Forwarded-For": `203.0.113.200, ${ip}` });
    const guest = () => new Browser(far, { host: "vein.example.com", origin: "https://vein.example.com" });
    let going = true, tries = 0, held = 0;
    const attack = (async () => {
      while (going) {
        const all = await Promise.all(["bob", `x${tries}`, `y${tries}`].map(name => guest().ask("POST", "/console/login", { user: name, password: "guess" }, from("198.51.100.66"))));
        tries += all.length; held += all.filter(r => r.status === 429).length;
      }
    })();
    await until("the stranger has to wait", () => held > 20);
    // The console counts in 16,384 places, and a secret key says who has which. Once in 400 runs a guest shares one with the stranger and has to wait too, but not two of
    // them. It is said when that happens, since it should stay rare.
    let shared = 0;
    for (let i = 0; i < 10; i++) {
      const r = await guest().ask("POST", "/console/login", { user: "bob", password: "bob password" }, from(`203.0.113.${i}`));
      if (r.status === 429) { shared++; console.log(`    guest ${i} had to wait ${r.headers["retry-after"]} s: ${r.text} The stranger had ${tries} tries, and ${held} had to wait`); }
      else assert.equal(r.status, 200, r.text);
      await sleep(50);
    }
    assert(shared <= 1, `${shared} of 10 guests had to wait`);
    going = false;
    await attack;
    // The log names the one who guesses, and not the web server.
    await until("the log names the stranger", () => c.log.includes("wrong password for bob from 198.51.100.66"));
    assert(!c.log.includes("from 127.0.0.1"));
  });

  await check("guessing gets slow, and tells nothing", async () => {
    const guess = name => Promise.all(Array.from({ length: 12 }, () => stranger.login(name, "guess")));
    for (let name of ["vic", "nobody"]) {
      let all = await guess(name);
      // Once in 8000 runs a made-up name shares a counter with vic, as in the check before this one, and has to wait from the start. Two of them do not.
      if (name === "nobody" && all.every(r => r.status === 429)) { console.log(`    ${name} had to wait at once: ${all[0].text}`); all = await guess(name = "somebody"); }
      const wrong = all.filter(r => r.status === 401), later = all.filter(r => r.status === 429);
      assert(wrong.length >= 1 && wrong.length <= 5 && wrong.length + later.length === 12, all.map(r => r.status).join());
      assert(wrong.every(r => r.text === '{"error":"wrong name or password"}') && later.every(r => Number(r.headers["retry-after"]) >= 1));
      assert.equal((await stranger.login(name, "viewer password")).status, 429);
    }
    assert.equal((await admin.get("/api/status")).status, 200);
    // The page says how long, and then it works.
    const until429 = Number((await stranger.login("vic", "viewer password")).headers["retry-after"] ?? 0);
    await sleep(until429 * 1000 + 50);
    assert.equal((await stranger.login("vic", "viewer password")).status, 200);
  });

  await check("the log names people and no secrets", async () => {
    await sleep(1100);
    const secrets = [made, "viewer password", admin.cookie.split("=")[1], ...["authtoken.secret", "controllertoken.secret"].map(f => readFileSync(join(nodeDir, f), "utf8").trim())];
    for (const s of secrets) assert(!console1.log.includes(s));
    assert(console1.log.includes("admin logged in from 127.0.0.1") && console1.log.includes("using the token in "));
    await stop(console1);
    assert.equal(console1.exitCode, 0);
  });

  await check("a node goes on with a backup that was restored, also with a second one, and stops when it is told to", async () => {
    const old = join(work, "old"), fresh = join(work, "fresh"), vein = (dir, ...args) => execFileSync(VEIN, ["--dir", dir, ...args], { cwd: work, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 20000 });
    const run = async dir => {
      mkdirSync(dir, { mode: 0o700 });
      writeFileSync(join(dir, "vein.conf"), '{"ownHeartsOnly":true,"portMapping":false}');
      const n = start("--dir", dir, "up", "--port", "0");
      await until("the node runs", () => existsSync(join(dir, "port")) && n.log.includes(", port "));
      return n;
    };
    const first = await run(old);
    const key = /vein backup key (\S+)/.exec(vein(old, "backup", "init"))[1], added = vein(old, "net", "new", "home", "10.99.0.0/24");
    const { id } = JSON.parse(vein(old, "net", "list", "--json"))[0];
    assert(added.includes(id));
    vein(old, "backup", "key", key);
    const backup = await until("the backup is there", () => { const f = readdirSync(join(old, "backups")).find(f => f.endsWith(".age")); return f && join(old, "backups", f); });
    await stop(first);
    const n = await run(fresh), starts = () => n.log.split(", port ").length - 1, back = () => vein(fresh, "backup", "restore", backup, "backup.key");
    back();
    await until("it runs again with the backup", () => starts() === 2);
    // Without a network it takes another one.
    const token = readFileSync(join(fresh, "authtoken.secret"), "utf8").trim(), at = readFileSync(join(fresh, "port"), "utf8").trim();
    assert.equal((await fetch(`http://127.0.0.1:${at}/controller/network/${id}`, { method: "DELETE", headers: { "X-Vein-Auth": token } })).status, 200);
    back();
    await until("and once more", () => starts() === 3);
    assert.equal((await fetch(`http://127.0.0.1:${readFileSync(join(fresh, "port"), "utf8").trim()}/controller/network/${id}`, { method: "DELETE", headers: { "X-Vein-Auth": token } })).status, 200);
    back();
    n.kill("SIGTERM");
    await until("it stops, though a backup waits", () => n.exitCode !== null);
    assert.equal(n.exitCode, 0);
    assert.equal(starts(), 3);
  });
}

let failed = false;
// Whoever stops this must not leave nodes that run on behind.
for (const s of ["SIGINT", "SIGTERM", "SIGHUP"]) process.on(s, () => { for (const c of children) c.kill("SIGKILL"); process.exit(1); });
try { await main(); } catch (e) { failed = true; console.error(e); for (const c of children) if (c.log) console.error("----\n" + c.log.slice(-2000)); }
for (const c of children) { c.kill("SIGKILL"); await ended(c); }
rmSync(work, { recursive: true, force: true });
console.log(failed ? "failed" : `${count} checks passed`);
process.exit(failed ? 1 : 0);
