// Runs a real node and real consoles on this machine, and treats the consoles as browsers and attackers would:
//   node tools/console_test.mjs [VEIN]      VEIN is the program, by default out/vein
// Everything listens on free ports of 127.0.0.1 and keeps its files in a directory that is gone afterwards. The node
// runs without rights, so it has no interface. It takes about half a minute.
import { spawn, execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync, readFileSync, writeFileSync, symlinkSync, statSync, existsSync } from "node:fs";
import { createServer, connect } from "node:net";
import { connect as tlsConnect } from "node:tls";
import { X509Certificate } from "node:crypto";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import assert from "node:assert/strict";

const VEIN = resolve(process.argv[2] || join(import.meta.dirname, "../out/vein"));
const work = mkdtempSync(join(tmpdir(), "vein-console-"));
const children = [];
const sleep = ms => new Promise(r => setTimeout(r, ms));

const freePort = () => new Promise((good, bad) => {
  const s = createServer().once("error", bad).listen(0, "127.0.0.1", () => { const { port } = s.address(); s.close(() => good(port)); });
});

async function until(what, f, ms = 8000) {
  const end = Date.now() + ms;
  for (;;) {
    let got;
    try { got = await f(); } catch (e) { if (Date.now() > end) throw e; }
    if (got) return got;
    if (Date.now() > end) throw new Error(`timed out: ${what}`);
    await sleep(30);
  }
}

function start(...args) {
  const child = spawn(VEIN, args, { stdio: ["ignore", "ignore", "pipe"] });
  child.log = "";
  child.stderr.on("data", d => { child.log += d; });
  children.push(child);
  return child;
}
const ended = child => child.exitCode !== null || child.signalCode !== null ? null : new Promise(r => child.once("exit", r));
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
    assert.equal((await admin.ask("DELETE", path)).status, 200);
    for (const bad of ["/api/", "/api/../console/user", "/api/%2e%2e/x", "/api//status", "/api/status?x", "/api/status%0d%0aX:y"]) assert.equal((await admin.get(bad)).status, 400, bad);
    assert(!(await admin.get("/api/status")).text.includes(readFileSync(join(nodeDir, "authtoken.secret"), "utf8").trim()));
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
    assert(r.status === 503 && r.json.error === "the node does not answer");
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
      assert.equal((await b.get("/console/page.js")).text, readFileSync(join(import.meta.dirname, "../node/page/page.js"), "utf8"));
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

  await check("guessing gets slow, and tells nothing", async () => {
    for (const name of ["vic", "nobody"]) {
      const all = await Promise.all(Array.from({ length: 12 }, () => stranger.login(name, "guess")));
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
    const secrets = [made, "viewer password", admin.cookie.split("=")[1], readFileSync(join(nodeDir, "authtoken.secret"), "utf8").trim()];
    for (const s of secrets) assert(!console1.log.includes(s));
    assert(console1.log.includes("admin logged in from 127.0.0.1") && console1.log.includes("using the token in "));
    await stop(console1);
    assert.equal(console1.exitCode, 0);
  });
}

let failed = false;
try { await main(); } catch (e) { failed = true; console.error(e); for (const c of children) if (c.log) console.error("----\n" + c.log.slice(-2000)); }
for (const c of children) { c.kill("SIGKILL"); await ended(c); }
rmSync(work, { recursive: true, force: true });
console.log(failed ? "failed" : `${count} checks passed`);
process.exit(failed ? 1 : 0);
