// The pages of the docs, and the links between them and the repository. None of this needs a build.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import GithubSlugger from "github-slugger";
import { PAGES } from "../src/data/sidebar.mjs";

const repo = join(import.meta.dirname, "../../.."), pages = join(import.meta.dirname, "../src/content/docs/docs");
const SITE = "https://vein.nstlopez.com", HUB = /^https:\/\/github\.com\/Nsttt\/vein\/(?:blob|tree)\/main\/([^#]+)(?:#(.+))?$/;
/** The text without its blocks of code, where a # is no heading and a link is none. */
const prose = text => { let code = false; return text.split("\n").filter(l => { if (/^\s*```/.test(l)) { code = !code; return false; } return !code; }); };
const links = text => prose(text).flatMap(l => [...l.replace(/`[^`]*`/g, "").matchAll(/\]\(([^)\s]+)(?: "[^"]*")?\)/g)].map(m => m[1]));
const headings = text => { const s = new GithubSlugger(); return new Set(prose(text).flatMap(l => { const m = /^#{1,6} (.+)$/.exec(l); return m ? [s.slug(m[1].replace(/[`*]/g, "").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1"))] : [...l.matchAll(/<a id="([^"]+)">/g)].map(a => a[1]); })); };
/** Every page as a file under `pages`. */
const all = readdirSync(pages, { recursive: true }).filter(f => f.endsWith(".md"));
const read = file => readFileSync(file, "utf8");
/** Why `/docs/PAGE/#PLACE` leads nowhere, or nothing. */
const page = path => {
  const [, name, place] = /^\/docs\/((?:[a-z-]+\/)*)(?:#(.+))?$/.exec(path) ?? [], file = [join(pages, name ?? "none", "index.md"), join(pages, `${name?.slice(0, -1)}.md`)].find(f => existsSync(f));
  return !file ? "no such page" : place && !headings(read(file)).has(place) ? "no such heading" : "";
};

test("the menu has every page, once", () => {
  assert.deepEqual([...PAGES, "index"].sort(), all.map(f => f.replace(/(\/index)?\.md$/, "")).sort());
});
test("what the site says about the repository is there", () => {
  const bad = [];
  for (const f of all) for (const link of links(read(join(pages, f)))) {
    const [, path, place] = HUB.exec(link) ?? [];
    if (path && (!existsSync(join(repo, path)) || (place && !headings(read(join(repo, path))).has(place)))) bad.push(`${f} -> ${link}`);
    if (link.startsWith("/docs/") && page(link)) bad.push(`${f} -> ${link}: ${page(link)}`);
  }
  assert.deepEqual(bad, []);
});
test("the drawings have the colours of the site and letters that can be read, and each is shown", () => {
  const dir = join(import.meta.dirname, "../src/assets/docs"), text = all.map(f => read(join(pages, f))).join("\n"), look = read(join(import.meta.dirname, "../src/styles/look.css")) + "#ffffff", bad = [];
  for (const f of readdirSync(dir).filter(f => f.endsWith(".svg"))) {
    const svg = read(join(dir, f));
    if (!text.includes(`/docs/${f} "`)) bad.push(`${f} is on no page, or has no words below it`);
    for (const [c] of svg.matchAll(/#[0-9a-f]{6}\b/gi)) if (!look.includes(c.toLowerCase())) bad.push(`${f} has ${c}`);
    // A drawing is 360 wide, and gets at least 336 pixels where two stand side by side.
    if (!svg.includes('viewBox="0 0 360 ')) bad.push(`${f} is not 360 wide`);
    for (const [, size] of svg.matchAll(/font-size="([\d.]+)"/g)) if (size * 336 / 360 < 15) bad.push(`${f} has letters of ${size}`);
    if (/ id="|<style|<script/.test(svg)) bad.push(`${f} has an id, a style or a script, which would count for the whole page`);
  }
  assert.deepEqual([...new Set(bad)], []);
});
test("what the repository says about the site is there", () => {
  const files = execFileSync("git", ["grep", "-lF", `${SITE}/docs/`, "--", ".", ":!CHANGELOG.md", ":!web/site"], { cwd: repo, encoding: "utf8" }).trim().split("\n"), bad = [];
  assert.ok(files.length > 5);
  for (const f of files) for (const [, path] of read(join(repo, f)).matchAll(/https:\/\/vein\.nstlopez\.com(\/docs\/(?:[a-z-]+\/)*(?:#[a-z0-9-]+)?)/g)) if (page(path)) bad.push(`${f} -> ${path}: ${page(path)}`);
  assert.deepEqual(bad, []);
});
test("the packages get pages whose links lead somewhere, and nothing that only the site understands", () => {
  const dir = mkdtempSync(join(tmpdir(), "vein-docs-"));
  try {
    execFileSync(join(repo, "packaging/linux/docs.sh"), [dir]);
    const files = readdirSync(dir), bad = [];
    assert.equal(files.length, all.length + 2, "two pages have one name");
    for (const p of [...PAGES, "index"]) assert.match(read(join(dir, `${p.split("/").at(-1)}.md`)), /^# \S/);
    for (const f of files) {
      const text = read(join(dir, f));
      if (/^:::|^---$/m.test(prose(text).join("\n"))) bad.push(`${f} has something for the site in it`);
      for (const link of links(text)) if (!/^(https?:|#)/.test(link) && !existsSync(join(dir, link.split("#")[0]))) bad.push(`${f} -> ${link}`);
    }
    assert.deepEqual(bad, []);
  } finally { rmSync(dir, { recursive: true }); }
});
