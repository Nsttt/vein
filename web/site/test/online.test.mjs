// scripts/online.mjs and scripts/ask.mjs, with a repository of their own and stand-ins for pnpm, Cloudflare and the site.
import assert from "node:assert/strict";
import { execFile, execFileSync } from "node:child_process";
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import test from "node:test";

const scripts = join(import.meta.dirname, "../scripts");
/** Runs `script` against a site that offers what `offers()` says, or nothing. */
async function against(offers, script, args, env, hook = () => [200, '{"success":true}']) {
  const asked = [], server = createServer((q, r) => {
    if (q.method === "POST") { asked.push(q.url); const [status, says] = hook(); return r.writeHead(status).end(says); }
    const v = q.url.startsWith("/install.sh") && offers(asked.length); r.writeHead(v ? 200 : 404).end(v ? `#!/bin/sh\nleast=${v}\n` : "");
  });
  await new Promise(r => server.listen(0, "127.0.0.1", r));
  const at = `http://127.0.0.1:${server.address().port}`;
  try { return { asked, ...await new Promise(r => execFile(process.execPath, [script, ...args], { env: { ...process.env, SITE: at, ...env(at) } }, (e, out, err) => r({ code: e ? e.code : 0, out: out + err }))) }; } finally { server.close(); }
}
/** What `online.mjs` has pnpm do, and where: "main" for the checkout that Cloudflare made, "tag" for that of the release. */
async function online({ offers, out = true, tagged = "0.10.0", fails = "" }) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "vein-online-test-"))), repo = join(dir, "repo"), site = join(repo, "web/site"), log = join(dir, "log"), git = (...a) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", "-c", "tag.gpgsign=false", ...a], { cwd: repo, stdio: "pipe" }).toString();
  const version = v => writeFileSync(join(site, "src/data/release.json"), JSON.stringify({ version: v }));
  try {
    for (const d of ["repo/web/site/scripts", "repo/web/site/src/data", "bin"]) mkdirSync(join(dir, d), { recursive: true });
    for (const f of ["online.mjs", "offered.mjs"]) copyFileSync(join(scripts, f), join(site, "scripts", f));
    writeFileSync(join(site, "scripts/released.mjs"), `process.exit(${out ? 0 : 1});`);
    const says = `require("fs").appendFileSync(${JSON.stringify(log)}, (process.cwd() === ${JSON.stringify(site)} ? "main " : "tag ")`;
    writeFileSync(join(site, "scripts/rule.mjs"), `import { appendFileSync } from "node:fs"; appendFileSync(${JSON.stringify(log)}, "rule " + process.argv[2] + "\\n");`);
    writeFileSync(join(dir, "bin/pnpm"), `#!${process.execPath}\nconst a = process.argv.slice(2).join(" ");\n${says} + a + "\\n");\nprocess.exitCode = a === ${JSON.stringify(fails)} ? 1 : 0;\n`); chmodSync(join(dir, "bin/pnpm"), 0o755);
    execFileSync("git", ["init", "-q", "-b", "main", repo]);
    version(tagged); git("add", "."); git("commit", "-qm", "the release"); git("tag", "v0.10.0"); version("0.10.0"); writeFileSync(join(site, "later"), ""); git("add", "."); git("commit", "-qm", "later");
    const r = await against(() => offers, join(site, "scripts/online.mjs"), [], () => ({ REPO: repo, PATH: join(dir, "bin") + delimiter + process.env.PATH }));
    return { ...r, did: existsSync(log) ? readFileSync(log, "utf8").trim().split("\n") : [], trees: git("worktree", "list").trim().split("\n").length };
  } finally { rmSync(dir, { recursive: true }); }
}
const MAIN = "main exec cf previews deploy dist --preview-name main", RELEASE = ["tag install --frozen-lockfile", "tag build", "tag exec cf deploy dist", "rule --look"];

test("a build of main puts a new release online, and otherwise only main at its own address", async () => {
  const [newer, same, ahead, early, blind, wrong, broken] = await Promise.all([{ offers: "0.9.0" }, { offers: "0.10.0" }, { offers: "0.11.0" }, { offers: "0.9.0", out: false }, { offers: "" }, { offers: "0.9.0", tagged: "0.8.0" }, { offers: "0.9.0", fails: "build" }].map(online));
  assert.equal(newer.code, 0, newer.out); assert.deepEqual(newer.did, [MAIN, ...RELEASE], "what has the tag goes online");
  for (const r of [same, ahead, early]) { assert.equal(r.code, 0, r.out); assert.deepEqual(r.did, [MAIN]); }
  for (const [r, what] of [[blind, /does not say which version/], [wrong, /has the site of 0\.8\.0/], [broken, /pnpm build ended with 1/]]) { assert.equal(r.code, 1, r.out); assert.match(r.out, what); assert.ok(!r.did.some(l => l.includes("cf deploy"))); }
  for (const r of [newer, wrong, broken]) assert.equal(r.trees, 1, "nothing is left of the other checkout");
});
test("GitHub asks for a build, waits for the site, and never says whom it asks", async () => {
  const ask = (offers, { hook, secret = true, version = "0.10.0" } = {}) => against(offers, join(scripts, "ask.mjs"), [version], at => ({ HOOK: secret ? `${at}/hidden` : "", WAIT: "1", TRIES: "5" }), hook);
  const [good, there, none, refused, never, bad] = await Promise.all([ask(n => n ? "0.10.0" : "0.9.0"), ask(() => "0.10.0"), ask(() => "0.9.0", { secret: false }), ask(() => "0.9.0", { hook: () => [404, "{}"] }), ask(() => "0.9.0"), ask(() => "0.9.0", { version: "v1" })]);
  assert.equal(good.code, 0, good.out); assert.deepEqual(good.asked, ["/hidden"]);
  assert.equal(there.code, 0, there.out); assert.deepEqual(there.asked, []);
  assert.equal(none.code, 0, none.out); assert.match(none.out, /::warning::.*no secret SITE_HOOK/);
  for (const [r, code, what] of [[refused, 1, /did not take the request/], [never, 1, /still does not offer 0\.10\.0/], [bad, 2, /usage/]]) { assert.equal(r.code, code, r.out); assert.match(r.out, what); }
  for (const r of [good, refused, never]) assert.ok(!r.out.includes("hidden"));
});
