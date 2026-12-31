// Has Cloudflare answer with the index.md of a page when an agent asks for it with "Accept: text/markdown", and looks whether it does. The files of the site alone cannot
// tell who asks. `pnpm run deploy` runs this once the files are online: the rule leads to them, so without them agents would get nothing at all.
//   node scripts/rule.mjs [--profile NAME] [--validate-only]      what follows goes to cf. The last one keeps nothing.
//   node scripts/rule.mjs --look      asks Cloudflare nothing, and only looks whether the site answers as it should
import { execFile } from "node:child_process";
import { readFileSync } from "node:fs";
import { promisify } from "node:util";

const SITE = process.env.SITE ?? "https://vein.nstlopez.com", PHASE = "http_request_transform", more = process.argv.slice(2), dry = more.includes("--validate-only"), look = more.includes("--look");
const [rule] = JSON.parse(readFileSync(new URL("../markdown-rule.json", import.meta.url), "utf8"));
const run = promisify(execFile), to = [...more.filter(a => a !== "--validate-only"), "--zone", "nstlopez.com"];
/** What cf says, as JSON. It may put a line for people before that. */
const cf = async (...args) => { const { stdout } = await run("cf", [...args, ...to]); const at = stdout.search(/^[[{]/m); return at < 0 ? undefined : JSON.parse(stdout.slice(at)); };
const change = (...args) => cf(...args, ...(dry ? ["--validate-only"] : []));
/** What is wrong with the answer for `path`, or nothing. */
const wrong = async (path, accept, type) => {
  const a = await fetch(SITE + path, { headers: { Accept: accept } }), is = a.headers.get("content-type") ?? "", vary = a.headers.get("vary") ?? "";
  await a.body?.cancel();
  return a.status !== 200 ? `${path} says ${a.status} to ${accept}` : !is.startsWith(type) ? `${path} gives ${is} to ${accept}` : !/\baccept\b/i.test(vary) ? `${path} has no Vary: Accept` : "";
};
const all = async list => (await Promise.all(list.map(l => wrong(...l)))).filter(Boolean);
const PAGES = ["/", "/get/", "/agents/", "/docs/", "/docs/start/install/"], MD = "text/markdown; charset=utf-8";

const early = dry || look ? [] : (await all(["/index.md", "/agents/index.md", "/docs/index.md", "/docs/start/install/index.md"].map(p => [p, "*/*", MD])));
if (early.length) { console.error(`rule: the Markdown is not online yet, so nothing was changed.\n  ${early.join("\n  ")}`); process.exit(1); }

const now = look ? null : await cf("rulesets", "entrypoint", "get", PHASE).catch(e => { if (/could not find entrypoint ruleset/.test(e.stdout + e.stderr)) return null; throw e; });
const mine = now?.rules?.find(r => r.ref === rule.ref);
const same = mine && mine.enabled !== false && mine.expression === rule.expression && mine.action === rule.action && mine.action_parameters?.uri?.path?.expression === rule.action_parameters.uri.path.expression;
if (same) console.log("rule: it is there already");
else if (!look) {
  if (!now) await change("rulesets", "create", "--name", "default", "--kind", "zone", "--phase", PHASE, "--rules", JSON.stringify([rule]));
  else if (mine) await change("rulesets", "rules", "update", mine.id, "--ruleset-id", now.id, "--body", JSON.stringify(rule));
  else await change("rulesets", "rules", "create", now.id, "--body", JSON.stringify(rule));
  console.log(dry ? "rule: Cloudflare would take it. Nothing was changed" : `rule: ${mine ? "changed" : "made"}`);
}
if (!dry) {
  // Browsers go on getting HTML. A new rule takes some seconds to be everywhere.
  const want = PAGES.flatMap(p => [[p, "text/markdown", MD], [p, "text/html,*/*;q=0.8", "text/html"]]);
  let bad = await all(want);
  for (let i = 0; bad.length && i < 10; i++) { await new Promise(r => setTimeout(r, Number(process.env.WAIT ?? 3000))); bad = await all(want); }
  if (bad.length) { console.error(`rule: it is there, and the site does not answer as it should:\n  ${bad.join("\n  ")}`); process.exit(1); }
  console.log("rule: agents get Markdown, and browsers get HTML");
}
