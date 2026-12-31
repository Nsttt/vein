// Whether a machine learns of a newer Vein, and says nothing about itself while it asks, with a real node, the real curl and lists that
// tools/release_list.sh makes:
//   node tools/newer_test.mjs [VEIN]      VEIN is the program, by default out/vein
// It needs openssl and curl, and no rights. The certificate and the server are made for it. It takes a few seconds.
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { createServer } from "node:https";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import assert from "node:assert/strict";
import { sleep, until } from "./waiting.mjs";

const VEIN = resolve(process.argv[2] || join(import.meta.dirname, "../out/vein"));
const work = realpathSync(mkdtempSync(join(tmpdir(), "vein-newer-")));
const children = [];
const at = (...name) => join(work, ...name);

// curl of macOS and of Linux take the certificate from this. A person has none of it set.
const env = { ...process.env, CURL_CA_BUNDLE: at("cert.pem"), HOME: at("home"), http_proxy: "", https_proxy: "", HTTPS_PROXY: "", ALL_PROXY: "", all_proxy: "" };
const run = (dir, ...args) => new Promise(done => {
  const c = spawn(VEIN, ["--dir", at(dir), ...args], { env, cwd: work });
  let out = "", err = "";
  c.stdout.on("data", d => { out += d; }); c.stderr.on("data", d => { err += d; });
  c.on("exit", status => done({ status, out, err }));
});
const vein = async (dir, ...args) => { const r = await run(dir, ...args); assert.equal(r.status, 0, `${args.join(" ")}: ${r.err}`); return r.out; };
const fails = async (dir, ...args) => { const r = await run(dir, ...args); assert.equal(r.status, 1, `${args.join(" ")}: ${r.out}`); return r.err; };

async function start(dir, extra = {}) {
  const child = spawn(VEIN, ["--dir", at(dir), "up", "--port", "0"], { stdio: ["ignore", "ignore", "pipe"], env: { ...env, ...extra } });
  let log = "";
  child.stderr.on("data", d => { log += d; });
  children.push(child);
  await until(`${dir} runs`, () => { if (child.exitCode !== null) throw new Error(log); return log.includes(", port "); });
  return child;
}

/** A release of VERSION with one package. */
function release(version) {
  const dir = at(`release-${version}`);
  mkdirSync(dir);
  writeFileSync(join(dir, `vein-${version}.pkg`), `package ${version}`);
  execFileSync("bash", [join(import.meta.dirname, "release_list.sh"), version, dir], { stdio: "pipe" });
  return dir;
}

let count = 0;
async function check(name, f) { await f(); count++; console.log(`ok  ${name}`); }

async function main() {
  for (const d of ["home"]) mkdirSync(at(d), { recursive: true });
  execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-keyout", at("key.pem"), "-out", at("cert.pem"), "-days", "2", "-subj", "/CN=localhost", "-addext", "subjectAltName=DNS:localhost"], { stdio: "ignore" });
  // Settings that would say who asks, if curl read them.
  writeFileSync(at("home/.curlrc"), 'user-agent = "somebody"\nheader = "X-Who: me"\n');

  const asked = [];
  let served = null, how = "good";
  const server = createServer({ key: readFileSync(at("key.pem")), cert: readFileSync(at("cert.pem")) }, (q, a) => {
    asked.push({ method: q.method, url: q.url, headers: q.rawHeaders });
    if (how === "endless") { const more = () => { while (a.writable && a.write("x".repeat(65536))); }; a.on("drain", more).on("error", () => {}); return more(); }
    if (how === "plain") { a.writeHead(302, { Location: `http://localhost:1${q.url}` }); return a.end(); }
    // GitHub sends people on, too.
    if (q.url.startsWith("/latest/")) { a.writeHead(302, { Location: q.url.replace("/latest/", "/files/") }); return a.end(); }
    try { a.end(readFileSync(join(served, q.url.split("/").pop()))); } catch { a.statusCode = 404; a.end("no"); }
  });
  server.on("tlsClientError", () => {});
  await new Promise(r => server.listen(0, "localhost", r));
  const from = `https://localhost:${server.address().port}/latest/vein-release.txt`;

  mkdirSync(at("m"), { mode: 0o700 });
  writeFileSync(at("m/vein.conf"), JSON.stringify({ newerFrom: from }));
  let node = await start("m");
  const mine = JSON.parse(await vein("m", "status", "--json")).version, next = mine.replace(/\d+$/, n => Number(n) + 1);

  await check("a node asks nobody by itself", async () => {
    const s = JSON.parse(await vein("m", "status", "--json"));
    assert.deepEqual([s.newer.on, s.newer.state, s.newer.from], [false, "unknown", from]);
    const w = spawn(VEIN, ["--dir", at("m"), "watch"], { stdio: "ignore", env });
    children.push(w);
    await sleep(3000);
    w.kill();
    assert.equal(asked.length, 0);
  });

  const now = release(mine);
  await check("vein newer says that this is the newest, and tells nobody who asked", async () => {
    served = now;
    assert.match(await vein("m", "newer"), new RegExp(`^Vein ${mine.replaceAll(".", "\\.")} is up to date`));
    assert.deepEqual(asked.map(q => q.url), ["/latest/vein-release.txt", "/files/vein-release.txt"]);
    // All of it. A new header here has to be thought about.
    for (const q of asked) assert.deepEqual([q.method, ...q.headers], ["GET", "Host", `localhost:${server.address().port}`, "Accept", "*/*"]);
  });

  const later = release(next);
  await check("and of a newer one, also in the status", async () => {
    served = later;
    assert.match(await vein("m", "newer"), new RegExp(`^Vein ${next} is available \\(.*\\)\\. This machine runs ${mine}\\.`));
    assert.match(await vein("m", "status"), new RegExp(`\nproblem: Vein ${next} is available`));
    assert.equal(JSON.parse(await vein("m", "newer", "--json")).newest, next);
  });

  await check("it remembers that after a restart", async () => {
    node.kill(); await new Promise(r => node.once("exit", r));
    node = await start("m");
    assert.equal(JSON.parse(await vein("m", "status", "--json")).newer.newest, next);
  });

  await check("a page that is no list, no list, one without end and one without HTTPS change nothing", async () => {
    mkdirSync(at("page"));
    writeFileSync(at("page/vein-release.txt"), "<html>Sign in to this Wi-Fi</html>\n");
    served = at("page");
    assert.match(await fails("m", "newer"), /not a list of a release/);
    served = at("nothing");
    assert.match(await fails("m", "newer"), /cannot load .*404/);
    how = "endless"; const from = Date.now();
    assert.match(await fails("m", "newer"), /longer than a list|exceed/i);
    assert(Date.now() - from < 20000);
    how = "plain";
    assert.match(await fails("m", "newer"), /cannot load/);
    how = "good";
    assert.equal(JSON.parse(await vein("m", "status", "--json")).newer.newest, next);
  });

  await check("a machine without internet takes a list from a file", async () => {
    assert.match(await vein("m", "newer", "read", join(now, "vein-release.txt")), /is up to date \(checked /);
    assert.match(await vein("m", "newer", "read", join(later, "vein-release.txt")), new RegExp(`^Vein ${next} is available`));
    served = later;
  });

  await check("turned on, the app of a user asks at once, and then not again", async () => {
    // A day has passed for this node.
    node.kill(); await new Promise(r => node.once("exit", r));
    const file = JSON.parse(readFileSync(at("m/newer.json"), "utf8"));
    writeFileSync(at("m/newer.json"), JSON.stringify({ ...file, asked: file.asked - 90000 }), { mode: 0o600 });
    node = await start("m");
    assert.match(await vein("m", "newer", "on"), /^on: /);
    const me = execFileSync("id", ["-un"], { encoding: "utf8" }).trim();
    await vein("m", "app", "allow", me);
    // Somebody who cannot look into the directory of the node.
    mkdirSync(at("guest"), { mode: 0 }); symlinkSync(at("m-app"), at("guest-app"));
    assert.match(await fails("guest", "newer", "off"), /administrator/);
    asked.length = 0;
    const w = spawn(VEIN, ["--dir", at("guest"), "watch"], { stdio: ["ignore", "pipe", "inherit"], env });
    children.push(w);
    let said = "";
    w.stdout.on("data", d => { said += d; });
    await until("it asks", () => asked.length === 2);
    await until("the node has it", async () => JSON.parse(await vein("m", "status", "--json")).newer.asked > Date.now() - 60000);
    await until("the app shows it", () => said.trim().split("\n").some(l => JSON.parse(l).problems.some(p => p.startsWith(`Vein ${next} is available`))));
    await sleep(5000);
    assert.equal(asked.length, 2);
    assert.match(await vein("m", "newer", "off"), /^off: /);
  });
  server.close(); server.closeAllConnections();
}

let code = 0;
for (const s of ["SIGINT", "SIGTERM", "SIGHUP"]) process.on(s, () => { for (const c of children) c.kill("SIGKILL"); process.exit(1); });
try { await main(); console.log(`${count} passed`); } catch (e) { console.error(e); code = 1; }
for (const c of children) c.kill("SIGKILL");
spawnSync("chmod", ["700", at("guest")], { stdio: "ignore" });
rmSync(work, { recursive: true, force: true, maxRetries: 5 });
process.exit(code);
