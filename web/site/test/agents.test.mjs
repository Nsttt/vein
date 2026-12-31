// What the site has for AI agents: each page as Markdown, the two lists of them, and what says that they are there. Needs `pnpm build`.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import GithubSlugger from "github-slugger";
import { asMarkdown, markdown } from "../src/data/agents.mjs";
import { MOVED } from "../src/data/moved.mjs";
import { full, GROUPS, plain } from "../src/data/prompts.mjs";
import { PAGES } from "../src/data/sidebar.mjs";

const dist = new URL("../dist/", import.meta.url), SITE = "https://vein.nstlopez.com", skip = !existsSync(dist) && "there is no dist yet";
const read = path => readFileSync(new URL("." + path, dist), "utf8"), there = path => existsSync(new URL("." + path, dist));
const docs = ["/docs/index.md", ...PAGES.map(p => `/docs/${p}/index.md`)], made = ["/index.md", "/get/index.md", "/agents/index.md", "/llms.txt", "/llms-full.txt", "/.well-known/agent-skills/vein/SKILL.md", ...docs];
/** The text without its blocks of code, and whether the last one was closed. */
const prose = text => { let code = false; const lines = text.split("\n").filter(l => { if (/^[\s>]*```/.test(l)) { code = !code; return false; } return !code; }); return { lines, closed: !code }; };
const headings = text => { const s = new GithubSlugger(); return new Set(prose(text).lines.flatMap(l => { const m = /^#{1,6} (.+)$/.exec(l); return m ? [s.slug(m[1].replace(/[`*]/g, "").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1"))] : []; })); };

test("Markdown for the site becomes Markdown for everybody", () => {
  const to = text => markdown(text, "/docs/reach/routes/", SITE);
  assert.equal(to(":::caution[Warning]\nOne.\n\n```sh\nls\n```\n:::\nAfter."), "> **Warning**\n>\n> One.\n>\n> ```sh\n> ls\n> ```\n\nAfter.");
  assert.equal(to(":::note\nOne.\n:::"), "> **Note**\n>\n> One.");
  assert.equal(to("[a](/docs/reach/exit/#b) [c](/docs/) [d](/get/) [e](/compose.yaml) [f](#g) [h](https://example.com/)"),
    `[a](${SITE}/docs/reach/exit/index.md#b) [c](${SITE}/docs/index.md) [d](${SITE}/get/index.md) [e](${SITE}/compose.yaml) [f](${SITE}/docs/reach/routes/index.md#g) [h](https://example.com/)`);
  assert.equal(to('![A laptop.](../../../../assets/docs/a.svg "It reaches a server.")'), "Drawing: A laptop. It reaches a server.");
  assert.equal(to("![The page.](../../../../assets/docs/a.png)"), "Picture: The page.");
  assert.equal(to("```md\n:::note\n[a](/docs/)\n```"), "```md\n:::note\n[a](/docs/)\n```", "code stays as it is");
});
test("each page is there as Markdown, whole, and with nothing that only the site understands", { skip }, () => {
  const bad = [];
  for (const path of made) {
    const text = read(path), { lines, closed } = prose(text);
    if (!closed) bad.push(`${path} ends inside a block of code`);
    if (lines.some(l => /^\s*:::/.test(l)) || /assets\/docs/.test(text)) bad.push(`${path} has something for the site in it`);
    // More than this is cut off by some agents, without a word.
    if (path !== "/llms-full.txt" && text.length > 50_000) bad.push(`${path} has ${text.length} characters`);
  }
  assert.deepEqual(bad, []);
});
test("links in the Markdown say the whole address, and lead to Markdown that is there", { skip }, () => {
  const bad = [];
  for (const path of made) for (const [, link] of prose(read(path)).lines.join("\n").replace(/`[^`\n]*`/g, "").matchAll(/\]\(([^)\s]+)\)/g)) {
    if (!/^https?:\/\//.test(link)) { bad.push(`${path} -> ${link} is not whole`); continue; }
    if (!link.startsWith(`${SITE}/`)) continue;
    const { pathname, hash } = new URL(link);
    if (!there(pathname) || pathname.endsWith("/")) bad.push(`${path} -> ${link}`);
    else if (hash && !headings(read(pathname)).has(hash.slice(1))) bad.push(`${path} -> ${link}: no such heading`);
  }
  assert.deepEqual(bad, []);
});
test("llms.txt has every page, with what it is about", { skip }, () => {
  const text = read("/llms.txt");
  assert.match(text, /^# Vein\n\n> \S/);
  for (const path of [...docs, "/get/index.md", "/agents/index.md"]) assert.match(text, new RegExp(`^- \\[.+\\]\\(${SITE}${path.replaceAll(".", "\\.")}\\): \\S`, "m"), path);
  assert.ok(text.includes(`${SITE}/llms-full.txt`));
  const full = read("/llms-full.txt");
  for (const path of docs) assert.ok(full.includes(`\nSource: ${SITE}${path.replace("index.md", "")}\n`), path);
});
test("each page tells an agent of its Markdown, and nobody hears that from a screen reader", { skip }, () => {
  for (const path of ["/index.md", "/get/index.md", "/agents/index.md", ...docs]) {
    const page = read(path.replace(".md", ".html"));
    assert.ok(page.includes(`<link rel="alternate" type="text/markdown" href="${SITE}${path}"`), path);
    assert.match(page, new RegExp(`<p[^>]*aria-hidden="true"[^>]*>[^<]*${SITE}${path}[^<]*${SITE}/llms\\.txt`), path);
  }
});
test("robots.txt lets everybody in, and says where the list of pages is", { skip }, () => {
  const text = read("/robots.txt"), [, map] = /^Sitemap: (.+)$/m.exec(text);
  assert.match(text, /^User-agent: \*\nContent-Signal: search=yes, ai-input=yes, ai-train=yes\nAllow: \/$/m);
  assert.ok(map.startsWith(`${SITE}/`) && there(new URL(map).pathname));
});
test("old addresses are redirects of the server, with and without a slash and as Markdown", { skip }, () => {
  const lines = read("/_redirects").trim().split("\n").filter(l => !l.startsWith("#")).map(l => l.split(" ")), from = new Map(lines.map(([a, b]) => [a, b]));
  assert.ok(lines.every(l => l.length === 3 && l[2] === "301"));
  for (const [old, to] of Object.entries(MOVED)) {
    assert.ok(!there(old), `${old} is still a page, which says 200`);
    const md = to.startsWith("/") ? `${to}index.md` : to;
    assert.deepEqual([from.get(old), from.get(old.slice(0, -1)), from.get(`${old}index.md`)], [to, to, md]);
    if (to.startsWith("/")) assert.ok(there(to) && there(md), to);
  }
});
test("_headers has the list of pages, and the charset of each file of text, in less than 100 rules", { skip }, () => {
  const text = read("/_headers"); assert.ok(text.split("\n").filter(l => /^\S/.test(l)).length < 100);
  assert.match(text, /^\/\*\n(?: {2}.+\n)*? {2}Link: <\/llms\.txt>; rel="describedby"/m);
  // Cloudflare's local runtime adds the charset by itself, and the real one does not.
  for (const path of ["/index.md", "/get/index.md", "/agents/index.md", "/docs/*index.md", "/.well-known/agent-skills/vein/SKILL.md", "/llms.txt", "/llms-full.txt"]) assert.match(text.split(`\n${path}\n`)[1]?.split(/\n(?=\S)/)[0] ?? "", /Content-Type: text\/(markdown|plain); charset=utf-8/, path);
});
test("the rule of Cloudflare covers what is there as Markdown", () => {
  const [{ expression, action_parameters }] = JSON.parse(readFileSync(new URL("../markdown-rule.json", import.meta.url), "utf8"));
  for (const path of ["/", "/get/", "/agents/", "/docs/"]) assert.ok(asMarkdown(path) && expression.includes(`"${path}"`), path);
  assert.equal(asMarkdown("/404/"), undefined);
  assert.equal(action_parameters.uri.path.expression, 'concat(http.request.uri.path, "index.md")');
});
test("the skill is listed as it is, and has only commands and pages that are there", { skip }, () => {
  const path = "/.well-known/agent-skills/vein/SKILL.md", text = read(path), { $schema, skills: [skill] } = JSON.parse(read("/.well-known/agent-skills/index.json"));
  assert.equal($schema, "https://schemas.agentskills.io/discovery/0.2.0/schema.json");
  assert.deepEqual([skill.name, skill.type, skill.url, skill.digest], ["vein", "skill-md", path, `sha256:${createHash("sha256").update(text).digest("hex")}`]);
  assert.ok(skill.description.length > 50 && skill.description.length <= 1024);
  const commands = read("/docs/reference/commands/index.md"), said = [...text.matchAll(/`(vein [^`]+)`/g)].map(m => m[1]);
  assert.ok(said.length > 10); assert.deepEqual(said.filter(c => !commands.includes(`\`${c}`)), []);
  assert.deepEqual([...text.matchAll(/https:\/\/vein\.nstlopez\.com(\/[^\s)]+)/g)].map(m => m[1]).filter(p => !there(p)), []);
});
test("the prompts lead to pages and commands that are there, and are the same on the page and in its Markdown", { skip }, () => {
  const all = GROUPS.flatMap(g => g.prompts), commands = read("/docs/reference/commands/index.md"), md = read("/agents/index.md"), bad = [];
  const html = [...read("/agents/index.html").matchAll(/<pre[^>]*>([\s\S]*?)<\/pre>/g)].map(m => m[1].replace(/<[^>]+>/g, "").replace(/&lt;/g, "<").replace(/&amp;/g, "&"));
  assert.deepEqual(html, all.map(p => plain(full(p, SITE))));
  assert.equal(new Set([...GROUPS, ...all].map(x => x.id)).size, GROUPS.length + all.length, "two have one id");
  for (const p of all) {
    const text = plain(full(p, SITE));
    if (!md.includes(`\n\`\`\`text\n${text}\n\`\`\`\n`)) bad.push(`${p.id} is not in the Markdown`);
    for (const [, path] of text.matchAll(/https:\/\/vein\.nstlopez\.com(\/\S+)/g)) if (!there(path)) bad.push(`${p.id} -> ${path}`);
    // Without the words to fill in, a command is the start of one in the docs.
    for (const [, said] of p.text.matchAll(/`(vein [^`]+)`/g)) if (!commands.includes(`\`${said.split(" {")[0]}`)) bad.push(`${p.id}: ${said}`);
    if (!/wait for my yes|change nothing/.test(text)) bad.push(`${p.id} does not say to ask first`);
  }
  assert.deepEqual(bad, []);
});
test("the examples of an agent on the home page use commands that are there", { skip }, () => {
  const commands = read("/docs/reference/commands/index.md"), said = [...read("/index.html").matchAll(/<li[^>]*>(vein [^<]+)<\/li>/g)].map(m => m[1]);
  // A command of a network has its name in the third place, and the start of it is in the docs.
  assert.ok(said.length > 10); assert.deepEqual(said.filter(c => !commands.includes(`\`${c.split(" ").slice(0, c.startsWith("vein net ") ? 3 : 2).join(" ")}`)), []);
});
