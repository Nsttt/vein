// Whether people can get the release that the site is about to offer: published, with all its packages and its image. `pnpm run deploy` asks this first. A site that is
// online too early offers files that nobody can load, and install.sh and install.ps1 would refuse the release before it.
//   node scripts/released.mjs [VERSION]      without it, the one that the build puts into the site
import { readFileSync } from "node:fs";

const RELEASES = process.env.RELEASES ?? "https://github.com/Nsttt/vein/releases", REGISTRY = process.env.REGISTRY ?? "https://ghcr.io", IMAGE = "nsttt/vein";
const [version = JSON.parse(readFileSync(new URL("../src/data/release.json", import.meta.url), "utf8")).version] = process.argv.slice(2);
const get = (url, more) => fetch(url, { signal: AbortSignal.timeout(20_000), ...more });
/** What is wrong with the list of the newest release, or nothing. */
async function list() {
  const a = await get(`${RELEASES}/latest/download/vein-release.txt`);
  if (!a.ok) return "the newest release on GitHub has no list, or there is none: publish it first";
  const text = await a.text();
  if (!text.startsWith("vein-release 2\n")) return "the list of the newest release has a format that the scripts of the site do not read";
  const is = /^version (.+)$/m.exec(text)?.[1];
  if (is !== version) return `the newest release on GitHub is ${is}, and the site would offer ${version}`;
  const files = [...text.matchAll(/^\S+ [0-9a-f]{64}  (\S+)$/gm)].map(m => m[1]), there = await Promise.all(files.map(async f => (await get(`${RELEASES}/download/v${version}/${f}`, { method: "HEAD" })).ok));
  return !files.length ? "the list names no package" : files.filter((_, i) => !there[i]).map(f => `${f} is on the list, and nobody can load it`).join("\n  ");
}
/** The same for the image, asked for as somebody without an account. */
async function image() {
  const t = await get(`${REGISTRY}/token?scope=repository:${IMAGE}:pull`), { token } = t.ok ? await t.json() : {};
  const a = await get(`${REGISTRY}/v2/${IMAGE}/manifests/${version}`, { method: "HEAD", headers: { Accept: "application/vnd.oci.image.index.v1+json", ...(token && { Authorization: `Bearer ${token}` }) } });
  return a.ok ? "" : `nobody can load the image ${IMAGE}:${version} yet (${a.status}): wait for the workflow image, and see that the package is public`;
}
const bad = (await Promise.all([list, image].map(f => f().catch(e => `it cannot be found out: ${e.cause?.message ?? e.message}`)))).filter(Boolean);
if (bad.length) { console.error(`released: the site stays as it is.\n  ${bad.join("\n  ")}`); process.exit(1); }
console.log(`released: ${version} is published, and its image can be loaded`);
