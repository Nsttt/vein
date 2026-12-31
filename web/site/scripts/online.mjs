// What Cloudflare runs after each build of `main`, as `pnpm run online`: puts `main` at its own address, and a new release at the address of the site. The site
// changes only when there is a published release that is newer than what it offers, and it gets what has the tag of that release, not what `main` has by then.
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, offered } from "./offered.mjs";

const REPO = process.env.REPO ?? "https://github.com/Nsttt/vein.git", RELEASES = process.env.RELEASES ?? "https://github.com/Nsttt/vein/releases", here = join(import.meta.dirname, "..");
const run = (cwd, cmd, ...args) => { const r = spawnSync(cmd, args, { cwd, stdio: "inherit" }); if (r.status !== 0) throw new Error(`${cmd} ${args.join(" ")} ended with ${r.status ?? r.signal ?? r.error?.code}`); };
/** The version that the newest published release says it is, or nothing. `main` can be further than that. released.mjs looks whether people can get it. */
async function newest() {
  const a = await fetch(`${RELEASES}/latest/download/vein-release.txt`, { signal: AbortSignal.timeout(20_000) });
  return a.ok ? /^version (\d+(?:\.\d+)*)$/m.exec(await a.text())?.[1] : undefined;
}

async function release() {
  const [version, now] = await Promise.all([newest(), offered()]);
  if (!version || !after(version, now)) return `online: the site offers ${now}, and there is nothing newer`;
  if (spawnSync(process.execPath, [join(here, "scripts/released.mjs"), version], { stdio: "inherit" }).status !== 0) return `online: the site goes on offering ${now}`;
  const dir = mkdtempSync(join(tmpdir(), "vein-online-")), site = join(dir, "web/site");
  try {
    run(here, "git", "clone", "--quiet", "--filter=blob:none", "--no-checkout", "--branch", "main", REPO, dir);
    // A tag can be moved to anything, and what is on `main` came through a pull request. Nothing of the tag runs before this.
    run(dir, "git", "merge-base", "--is-ancestor", `refs/tags/v${version}^{commit}`, "refs/remotes/origin/main");
    run(dir, "git", "checkout", "--quiet", "--detach", `refs/tags/v${version}`);
    const is = JSON.parse(readFileSync(join(site, "src/data/release.json"), "utf8")).version;
    if (is !== version) throw new Error(`the tag v${version} has the site of ${is}`);
    run(site, "pnpm", "install", "--frozen-lockfile");
    run(site, "pnpm", "build");
    run(site, "pnpm", "exec", "cf", "deploy", "dist");
  } finally { rmSync(dir, { recursive: true, force: true }); }
  run(here, process.execPath, "scripts/rule.mjs", "--look");
  return `online: the site offers ${version}`;
}
try {
  run(here, "pnpm", "exec", "cf", "previews", "deploy", "dist", "--preview-name", "main");
  console.log(await release());
} catch (e) { console.error(`online: ${e.message}`); process.exit(1); }
