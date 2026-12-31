// scripts/rule.mjs with a stand-in for `cf` and one for the site, so it needs no account and changes nothing.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import test from "node:test";

const [rule] = JSON.parse(readFileSync(new URL("../markdown-rule.json", import.meta.url), "utf8")), script = join(import.meta.dirname, "../scripts/rule.mjs");
/** Runs it. `rules` is what Cloudflare has, or null without a list of rewrite rules. `site` says how the site answers: [status, type, vary]. Gives what `cf` was told to change. */
async function run(rules, { site, args = [] } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "vein-rule-")), log = join(dir, "log");
  const says = rules ? { code: 0, text: JSON.stringify({ id: "list", rules }) } : { code: 1, text: '{"error":{"message":"could not find entrypoint ruleset in the phase"}}' };
  writeFileSync(join(dir, "cf"), `#!${process.execPath}\nconst a = process.argv.slice(2);\nif (a[1] === "entrypoint") { console.log(${JSON.stringify(says.text)}); process.exitCode = ${says.code}; }\nelse require("fs").appendFileSync(${JSON.stringify(log)}, JSON.stringify(a) + "\\n");\n`);
  chmodSync(join(dir, "cf"), 0o755);
  const md = "text/markdown; charset=utf-8";
  const server = createServer((q, r) => { const [status, type, vary] = (site ?? ((path, accept) => [200, path.endsWith(".md") || accept.includes("markdown") ? md : "text/html", "Accept"]))(q.url, q.headers.accept); r.writeHead(status, { "content-type": type, ...(vary && { vary }) }).end("x"); });
  await new Promise(r => server.listen(0, "127.0.0.1", r));
  try {
    const { code, out } = await new Promise(r => execFile(process.execPath, [script, ...args], { env: { ...process.env, PATH: dir + delimiter + process.env.PATH, SITE: `http://127.0.0.1:${server.address().port}`, WAIT: "1" } }, (e, stdout, stderr) => r({ code: e ? e.code : 0, out: stdout + stderr })));
    return { code, out, told: existsSync(log) ? readFileSync(log, "utf8").trim().split("\n").map(l => JSON.parse(l)) : [] };
  } finally { server.close(); rmSync(dir, { recursive: true }); }
}
const other = { id: "other", ref: "other", expression: "true", action: "rewrite" };

test("the rule is made, added beside others, changed, or left alone", async () => {
  const [fresh, beside, old, off, same] = await Promise.all([run(null), run([other]), run([other, { ...rule, id: "mine", expression: "false" }]), run([{ ...rule, id: "mine", enabled: false }]), run([other, { ...rule, id: "mine", enabled: true }])]);
  for (const r of [fresh, beside, old, off, same]) assert.equal(r.code, 0, r.out);
  assert.deepEqual(fresh.told.map(a => a.slice(0, 2)), [["rulesets", "create"]]);
  assert.deepEqual(beside.told.map(a => a.slice(0, 4)), [["rulesets", "rules", "create", "list"]], "the others stay as they are");
  for (const r of [old, off]) assert.deepEqual(r.told.map(a => a.slice(0, 4)), [["rulesets", "rules", "update", "mine"]]);
  assert.deepEqual(same.told, []);
});
test("without the Markdown online nothing is changed", async () => {
  const { code, out, told } = await run(null, { site: path => [path.endsWith(".md") ? 404 : 200, "text/html", "Accept"] });
  assert.equal(code, 1); assert.match(out, /not online yet/); assert.deepEqual(told, []);
});
test("a site that answers wrongly is said to", async () => {
  const md = "text/markdown; charset=utf-8", is = (path, accept) => path.endsWith(".md") || accept.includes("markdown");
  const [html, all, vary, charset] = await Promise.all([
    path => [200, path.endsWith(".md") ? md : "text/html", "Accept"], () => [200, md, "Accept"], (p, a) => [200, is(p, a) ? md : "text/html", p.endsWith(".md") && "Accept"], (p, a) => [200, p.endsWith(".md") ? md : is(p, a) ? "text/markdown" : "text/html", "Accept"],
  ].map(site => run([{ ...rule, id: "mine" }], { site })));
  for (const [r, what] of [[html, /gives text\/html to text\/markdown/], [all, /gives text\/markdown.* to text\/html/], [vary, /has no Vary/], [charset, /gives text\/markdown to/]]) { assert.equal(r.code, 1); assert.match(r.out, what); }
});
test("--validate-only is handed on, and the rest of what it is given too", async () => {
  const { code, told: [a] } = await run(null, { args: ["--profile", "somebody", "--validate-only"], site: () => [404, "text/html", ""] });
  assert.equal(code, 0); assert.ok(a.includes("--validate-only") && a.join(" ").includes("--profile somebody"));
});
test("--look asks Cloudflare nothing, and still says what is wrong", async () => {
  const [good, bad] = await Promise.all([run(null, { args: ["--look"] }), run(null, { args: ["--look"], site: () => [200, "text/html", "Accept"] })]);
  assert.equal(good.code, 0, good.out); assert.equal(bad.code, 1); assert.match(bad.out, /gives text\/html to text\/markdown/);
  for (const r of [good, bad]) assert.deepEqual(r.told, []);
});
