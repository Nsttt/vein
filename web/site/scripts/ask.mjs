// Has Cloudflare build `main`, and waits until the site offers VERSION: scripts/online.mjs does the rest there. image.yml runs this after a release.
//   HOOK=ADDRESS node scripts/ask.mjs VERSION      whoever knows ADDRESS can start such a build, and nothing else. It is never printed.
import { after, offered } from "./offered.mjs";

const [version] = process.argv.slice(2), { HOOK, WAIT = "10000", TRIES = "90" } = process.env;
const there = async () => !after(version, await offered());
const stop = (kind, text, code) => { console.log(`::${kind}::${text}`); process.exit(code); };
if (!/^\d+(\.\d+)*$/.test(version ?? "")) stop("error", "usage: HOOK=ADDRESS node scripts/ask.mjs VERSION", 2);
if (await there().catch(() => false)) { console.log(`ask: the site offers ${version} already`); process.exit(0); }
if (!HOOK) stop("warning", `the site does not offer ${version} yet, and there is no secret SITE_HOOK: pnpm run deploy in web/site puts it online`, 0);
const a = await fetch(HOOK, { method: "POST", signal: AbortSignal.timeout(20_000) }).then(async r => r.ok && (await r.json()).success, () => false);
if (!a) stop("error", "Cloudflare did not take the request for a build: look at the deploy hook of vein-site, and at the secret SITE_HOOK", 1);
for (let i = 0; i < Number(TRIES); i++) {
  await new Promise(r => setTimeout(r, Number(WAIT)));
  if (await there().catch(() => false)) { console.log(`ask: the site offers ${version}`); process.exit(0); }
}
stop("error", `the site still does not offer ${version}: the builds of vein-site at Cloudflare say why`, 1);
