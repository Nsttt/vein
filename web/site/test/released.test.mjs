// scripts/released.mjs with a stand-in for GitHub and its registry.
import assert from "node:assert/strict";
import { execFile, execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

const script = join(import.meta.dirname, "../scripts/released.mjs"), days = n => new Date(Date.now() - n * 86_400_000).toISOString();
const dir = mkdtempSync(join(tmpdir(), "vein-released-")), keygen = (...args) => execFileSync("ssh-keygen", ["-q", ...args], { stdio: "ignore" });
test.after(() => rmSync(dir, { recursive: true }));
for (const k of ["ours", "strange"]) keygen("-t", "ed25519", "-N", "", "-f", join(dir, k));
writeFileSync(join(dir, "signers"), `releases@vein namespaces="vein-release" ${readFileSync(join(dir, "ours.pub"), "utf8")}`);
let lists = 0;
/** The signature of `text` by the key `who`. */
const sign = (text, who) => { const f = join(dir, `list${lists++}`); writeFileSync(f, text); keygen("-Y", "sign", "-f", join(dir, who), "-n", "vein-release", f); return readFileSync(`${f}.sig`, "utf8"); };
/** Runs it for 0.2.0. Without a `version` there is no signed release, and `image` says whether that is there. */
async function run({ version, signed = days(1), by = "ours", changed = "", image = true, file = true }) {
  const text = `vein-release 1\nversion ${version}\nreleased 2026-12-31\nsigned ${signed}\nwindows-msi ${"0".repeat(64)}  vein-0.2.0.msi\n`, sig = version && by && sign(text, by);
  const server = createServer((q, r) => {
    const [status, says] = q.url.endsWith("/vein-release.txt") && version ? [200, text + changed] : q.url.endsWith(".sig") && sig ? [200, sig]
      : q.url === "/download/v0.2.0/vein-0.2.0.msi" && file ? [200, ""] : q.url.startsWith("/token?") ? [200, '{"token":"t"}'] : q.url === "/v2/nsttt/vein/manifests/0.2.0" && q.headers.authorization === "Bearer t" && image ? [200, ""] : [404, ""];
    r.writeHead(status).end(says);
  });
  await new Promise(r => server.listen(0, "127.0.0.1", r));
  const at = `http://127.0.0.1:${server.address().port}`;
  try { return await new Promise(r => execFile(process.execPath, [script, "0.2.0", join(dir, "signers")], { env: { ...process.env, RELEASES: at, REGISTRY: at } }, (e, out, err) => r({ code: e ? e.code : 0, out: out + err }))); } finally { server.close(); }
}
test("the site goes online only with a release that people can get", async () => {
  const [good, none, unsigned, strange, changed, older, stale, bare, missing] = await Promise.all([{ version: "0.2.0" }, {}, { version: "0.2.0", by: "" }, { version: "0.2.0", by: "strange" }, { version: "0.2.0", changed: "more\n" }, { version: "0.1.0" }, { version: "0.2.0", signed: days(91) }, { version: "0.2.0", image: false }, { version: "0.2.0", file: false }].map(run));
  assert.equal(good.code, 0, good.out);
  for (const [r, what] of [[none, /not signed/], [unsigned, /not signed/], [strange, /none of the keys/], [changed, /none of the keys/], [older, /is 0\.1\.0, and the site would offer 0\.2\.0/], [stale, /more than 90 days ago/], [bare, /nobody can load the image/], [missing, /vein-0\.2\.0\.msi is on the signed list/]]) { assert.equal(r.code, 1, r.out); assert.match(r.out, what); }
});
