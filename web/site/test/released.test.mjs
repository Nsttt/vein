// scripts/released.mjs with a stand-in for GitHub and its registry.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { createServer } from "node:http";
import { join } from "node:path";
import test from "node:test";

const script = join(import.meta.dirname, "../scripts/released.mjs");
/** Runs it for 0.2.0. Without a `version` there is no release, and `image` and `file` say whether those are there. */
async function run({ version, format = 2, image = true, file = true, rows = `windows-msi ${"0".repeat(64)}  vein-0.2.0.msi\n` }) {
  const server = createServer((q, r) => {
    const [status, says] = q.url === "/latest/download/vein-release.txt" && version ? [200, `vein-release ${format}\nversion ${version}\nreleased 2026-12-31\n${rows}`]
      : q.url === "/download/v0.2.0/vein-0.2.0.msi" && file ? [200, ""] : q.url.startsWith("/token?") ? [200, '{"token":"t"}'] : q.url === "/v2/nsttt/vein/manifests/0.2.0" && q.headers.authorization === "Bearer t" && image ? [200, ""] : [404, ""];
    r.writeHead(status).end(says);
  });
  await new Promise(r => server.listen(0, "127.0.0.1", r));
  const at = `http://127.0.0.1:${server.address().port}`;
  try { return await new Promise(r => execFile(process.execPath, [script, "0.2.0"], { env: { ...process.env, RELEASES: at, REGISTRY: at } }, (e, out, err) => r({ code: e ? e.code : 0, out: out + err }))); } finally { server.close(); }
}
test("the site goes online only with a release that people can get", async () => {
  const [good, none, other, older, empty, bare, missing] = await Promise.all([{ version: "0.2.0" }, {}, { version: "0.2.0", format: 1 }, { version: "0.1.0" }, { version: "0.2.0", rows: "" }, { version: "0.2.0", image: false }, { version: "0.2.0", file: false }].map(run));
  assert.equal(good.code, 0, good.out);
  for (const [r, what] of [[none, /has no list/], [other, /a format that/], [older, /is 0\.1\.0, and the site would offer 0\.2\.0/], [empty, /names no package/], [bare, /nobody can load the image/], [missing, /vein-0\.2\.0\.msi is on the list/]]) { assert.equal(r.code, 1, r.out); assert.match(r.out, what); }
});
