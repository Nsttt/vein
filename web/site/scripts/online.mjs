// What Cloudflare runs after each build of `main`, as `pnpm run online`: puts `main` at its own address, and a new release at the address of the site. The site
// changes only when there is a release that is newer than what it offers, and it gets what has the tag of that release, not what `main` has by then.
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, offered } from "./offered.mjs";

const REPO = process.env.REPO ?? "https://github.com/Nsttt/vein.git", here = join(import.meta.dirname, "..");
const run = (cwd, cmd, ...args) => { const r = spawnSync(cmd, args, { cwd, stdio: "inherit" }); if (r.status !== 0) throw new Error(`${cmd} ${args.join(" ")} ended with ${r.status ?? r.signal ?? r.error?.code}`); };
const versionOf = site => JSON.parse(readFileSync(join(site, "src/data/release.json"), "utf8")).version;

async function release() {
  const version = versionOf(here), now = await offered();
  if (!after(version, now)) return `online: the site offers ${now}, and there is nothing newer`;
  // The merge of a release comes here too, long before somebody has signed and published it.
  if (spawnSync(process.execPath, [join(here, "scripts/released.mjs")], { stdio: "inherit" }).status !== 0) return `online: the site goes on offering ${now}`;
  const dir = mkdtempSync(join(tmpdir(), "vein-online-")), site = join(dir, "web/site");
  try {
    run(here, "git", "fetch", "--depth", "1", REPO, `refs/tags/v${version}`);
    run(here, "git", "worktree", "add", "--detach", dir, "FETCH_HEAD");
    if (versionOf(site) !== version) throw new Error(`the tag v${version} has the site of ${versionOf(site)}`);
    run(site, "pnpm", "install", "--frozen-lockfile");
    run(site, "pnpm", "build");
    run(site, "pnpm", "exec", "cf", "deploy", "dist");
  } finally {
    spawnSync("git", ["worktree", "remove", "--force", dir], { cwd: here });
    rmSync(dir, { recursive: true, force: true });
  }
  run(here, process.execPath, "scripts/rule.mjs", "--look");
  return `online: the site offers ${version}`;
}
try {
  run(here, "pnpm", "exec", "cf", "previews", "deploy", "dist", "--preview-name", "main");
  console.log(await release());
} catch (e) { console.error(`online: ${e.message}`); process.exit(1); }
