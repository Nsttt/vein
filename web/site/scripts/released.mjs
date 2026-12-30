// Whether people can get the release that the site is about to offer: published, signed, and with its image. `pnpm run deploy` asks this first. A site that is
// online too early offers files that nobody can load, and install.sh and install.ps1 would refuse the release before it.
//   node scripts/released.mjs [VERSION SIGNERS]      the two are for its test. Without them it takes those that the build puts into the site.
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const RELEASES = process.env.RELEASES ?? "https://github.com/Nsttt/vein/releases", REGISTRY = process.env.REGISTRY ?? "https://ghcr.io", IMAGE = "nsttt/vein";
const [version = JSON.parse(readFileSync(new URL("../src/data/release.json", import.meta.url), "utf8")).version, signers = fileURLToPath(new URL("../../../docs/release-signers", import.meta.url))] = process.argv.slice(2);
const get = (url, more) => fetch(url, { signal: AbortSignal.timeout(20_000), ...more });
/** Whether one of the keys that the scripts of the site know has signed `text`, asked in the way in which they do. */
function good(text, sig) {
  const dir = mkdtempSync(join(tmpdir(), "vein-released-"));
  try {
    writeFileSync(join(dir, "sig"), sig);
    return spawnSync("ssh-keygen", ["-Y", "verify", "-f", signers, "-I", "releases@vein", "-n", "vein-release", "-s", join(dir, "sig")], { input: text }).status === 0;
  } finally { rmSync(dir, { recursive: true }); }
}
/** What is wrong with the signed list of the newest release, or nothing. */
async function list() {
  const at = `${RELEASES}/latest/download/vein-release.txt`, [a, sig] = await Promise.all([get(at), get(`${at}.sig`)]);
  if (!a.ok || !sig.ok) return "the newest release on GitHub is not signed, or there is none: publish it first";
  const text = await a.text();
  if (!good(text, await sig.text())) return "none of the keys in docs/release-signers has signed the list of the newest release";
  const is = /^version (.+)$/m.exec(text)?.[1], signed = Date.parse(/^signed (.+)$/m.exec(text)?.[1] ?? "");
  if (is !== version) return `the newest release on GitHub is ${is}, and the site would offer ${version}`;
  if (!(Date.now() - signed < 90 * 86_400_000)) return "the list was signed more than 90 days ago, so the commands of the site would refuse it: tools/release.sh renew";
  const files = [...text.matchAll(/^\S+ [0-9a-f]{64}  (\S+)$/gm)].map(m => m[1]), there = await Promise.all(files.map(async f => (await get(`${RELEASES}/download/v${version}/${f}`, { method: "HEAD" })).ok));
  return !files.length ? "the signed list names no package" : files.filter((_, i) => !there[i]).map(f => `${f} is on the signed list, and nobody can load it`).join("\n  ");
}
/** The same for the image, asked for as somebody without an account. */
async function image() {
  const t = await get(`${REGISTRY}/token?scope=repository:${IMAGE}:pull`), { token } = t.ok ? await t.json() : {};
  const a = await get(`${REGISTRY}/v2/${IMAGE}/manifests/${version}`, { method: "HEAD", headers: { Accept: "application/vnd.oci.image.index.v1+json", ...(token && { Authorization: `Bearer ${token}` }) } });
  return a.ok ? "" : `nobody can load the image ${IMAGE}:${version} yet (${a.status}): wait for the workflow image, and see that the package is public`;
}
const bad = (await Promise.all([list, image].map(f => f().catch(e => `it cannot be found out: ${e.cause?.message ?? e.message}`)))).filter(Boolean);
if (bad.length) { console.error(`released: the site stays as it is.\n  ${bad.join("\n  ")}`); process.exit(1); }
console.log(`released: ${version} is signed, published, and its image can be loaded`);
