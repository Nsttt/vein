// Whether a machine learns of a newer Vein, and says nothing about itself while it asks, with a real node, the real curl and lists that
// tools/release.sh signs:
//   node tools/newer_test.mjs [VEIN]      VEIN is the program, by default out/vein
// It needs ssh-keygen, git, openssl and curl, and no rights. The keys, the certificate and the server are made for it. It takes a few seconds.
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { chmodSync, copyFileSync, cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { createServer } from "node:https";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import assert from "node:assert/strict";

const VEIN = resolve(process.argv[2] || join(import.meta.dirname, "../out/vein"));
const work = realpathSync(mkdtempSync(join(tmpdir(), "vein-newer-")));
const children = [];
const sleep = ms => new Promise(r => setTimeout(r, ms));
const at = (...name) => join(work, ...name);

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

/** Signs a list for VERSION at a time, with one of the two keys, as tools/release.sh does it. */
function release(version, signed, key = "k1") {
  const dir = at(`release-${version}-${signed}`.replaceAll(":", ""));
  mkdirSync(dir);
  writeFileSync(join(dir, `vein-${version}.pkg`), `package ${version}`);
  execFileSync("bash", [at("repo/tools/release.sh"), `v${version}`, at(key)], { env: { ...process.env, DIR: dir, AT: signed, PATH: `${at("bin")}:${process.env.PATH}` }, stdio: "pipe" });
  return dir;
}
const stamp = (days = 0) => new Date(Date.now() + days * 86400000).toISOString().replace(/\.\d+Z$/, "Z");

let count = 0;
async function check(name, f) { await f(); count++; console.log(`ok  ${name}`); }

async function main() {
  for (const d of ["bin", "home", "repo/tools", "repo/docs"]) mkdirSync(at(d), { recursive: true });
  copyFileSync(join(import.meta.dirname, "release.sh"), at("repo/tools/release.sh"));
  for (const k of ["k1", "k2"]) execFileSync("ssh-keygen", ["-q", "-t", "ed25519", "-N", "", "-C", "x", "-f", at(k)]);
  writeFileSync(at("repo/docs/release-signers"), ["k1", "k2"].map(k => `releases@vein namespaces="vein-release" ${readFileSync(at(`${k}.pub`), "utf8").split(" ").slice(0, 2).join(" ")}\n`).join(""));
  // A clock for release.sh.
  writeFileSync(at("bin/date"), "#!/bin/sh\necho \"$AT\"\n"); chmodSync(at("bin/date"), 0o755);
  execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-keyout", at("key.pem"), "-out", at("cert.pem"), "-days", "2", "-subj", "/CN=localhost", "-addext", "subjectAltName=DNS:localhost"], { stdio: "ignore" });
  // Settings that would say who asks, if curl read them.
  writeFileSync(at("home/.curlrc"), 'user-agent = "somebody"\nheader = "X-Who: me"\n');

  // Every request, as it came.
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
  copyFileSync(at("repo/docs/release-signers"), at("m/release-signers"));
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

  const now = release(mine, stamp(-3));
  await check("vein newer says that this is the newest, and tells nobody who asked", async () => {
    served = now;
    assert.match(await vein("m", "newer"), new RegExp(`^Vein ${mine.replaceAll(".", "\\.")} is the newest one`));
    assert.deepEqual(asked.map(q => q.url), ["/latest/vein-release.txt", "/files/vein-release.txt", "/latest/vein-release.txt.sig", "/files/vein-release.txt.sig"]);
    // All of it. A new header here has to be thought about.
    for (const q of asked) assert.deepEqual([q.method, ...q.headers], ["GET", "Host", `localhost:${server.address().port}`, "Accept", "*/*"]);
  });

  const later = release(next, stamp(-1), "k2");
  await check("and of a newer one, signed with the second key, also in the status", async () => {
    served = later;
    assert.match(await vein("m", "newer"), new RegExp(`^Vein ${next} is out since .*, and this machine has ${mine}\\.`));
    assert.match(await vein("m", "status"), new RegExp(`\nproblem: Vein ${next} is out since`));
    assert.equal(JSON.parse(await vein("m", "newer", "--json")).newest, next);
  });

  await check("an older list is refused, also after a restart", async () => {
    served = now;
    assert.match(await fails("m", "newer"), /older than one that this machine has seen/);
    node.kill(); await new Promise(r => node.once("exit", r));
    node = await start("m");
    assert.match(await fails("m", "newer"), /older than one that this machine has seen/);
    assert.equal(JSON.parse(await vein("m", "status", "--json")).newer.newest, next);
  });

  await check("a changed list, no list, one without end and one without HTTPS change nothing", async () => {
    const bent = at("bent");
    cpSync(later, bent, { recursive: true });
    writeFileSync(join(bent, "vein-release.txt"), readFileSync(join(later, "vein-release.txt"), "utf8").replace(`version ${next}`, "version 9.9.9"));
    served = bent;
    assert.match(await fails("m", "newer"), /nobody whom this Vein knows has signed this list/);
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
    const last = release(next, stamp());
    assert.match(await vein("m", "newer", "read", join(last, "vein-release.txt")), new RegExp(`^Vein ${next} is out`));
    assert.match(await vein("m", "check", join(last, `vein-${next}.pkg`)), new RegExp(`^vein-${next}\\.pkg is good: Vein ${next} for macos-arm64`));
    writeFileSync(join(last, `vein-${next}.pkg`), "evil");
    assert.match(await fails("m", "check", join(last, `vein-${next}.pkg`)), /not the file that was signed/);
    rmSync(join(last, `vein-${next}.pkg`));
    // For the next test.
    served = last;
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
    await until("it asks", () => asked.length === 4);
    await until("the node has it", async () => JSON.parse(await vein("m", "status", "--json")).newer.asked > Date.now() - 60000);
    await until("the app shows it", () => said.trim().split("\n").some(l => JSON.parse(l).problems.some(p => p.startsWith(`Vein ${next} is out`))));
    await sleep(5000);
    assert.equal(asked.length, 4);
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
