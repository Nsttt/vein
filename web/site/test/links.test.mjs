// Every link inside the built site leads to a page or file that exists, and to a heading that is there. Needs `pnpm build`.
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import test from "node:test";

const dist = new URL("../dist/", import.meta.url);
test("the docs index has a Next link to Install Vein", { skip: !existsSync(dist) && "there is no dist yet" }, () => {
  const index = readFileSync(new URL("docs/index.html", dist), "utf8");
  const next = index.match(/<a\b[^>]*\brel="next"[^>]*>[\s\S]*?<\/a>/g) ?? [];
  assert.equal(next.length, 1);
  assert.match(next[0], /href="\/docs\/start\/install\/"/);
  assert.match(next[0].replace(/<[^>]+>/g, " "), /Next\s+Getting Started - Install Vein/);
});

test("each docs page builds with just its current group open", { skip: !existsSync(dist) && "there is no dist yet" }, () => {
  const docs = new URL("docs/", dist);
  for (const file of readdirSync(docs, { recursive: true }).filter(f => f.endsWith(".html"))) {
    const html = readFileSync(new URL(file, docs), "utf8");
    const menu = html.match(/<sl-sidebar-pane\b[\s\S]*?<\/sl-sidebar-pane>/)?.[0] ?? "";
    const groups = menu.match(/<details\b[^>]*\bopen\b[^>]*>[\s\S]*?<\/details>/g) ?? [];
    assert.equal(groups.length, 1, file);
    if (file === "index.html") assert.match(groups[0], /href="\/docs\/start\/install\/"/);
    else assert.match(groups[0], /aria-current="page"/, file);
  }
});

test("the built docs link each screenshot to its original lossless WebP", { skip: !existsSync(dist) && "there is no dist yet" }, () => {
  const source = new URL("../public/screenshots/", import.meta.url);
  const pages = ["machine/app", "network/controller-screenshots"].map(path => readFileSync(new URL(`docs/${path}/index.html`, dist), "utf8"));
  const linked = pages.flatMap(html => [...html.matchAll(/<a\b[^>]*href="(\/docs\/screenshots\/[^"]+\.webp)"[^>]*>\s*<img\b[^>]*src="\1"/g)].map(m => m[1]));
  const files = readdirSync(source).filter(name => name.endsWith(".webp"));
  assert.deepEqual([...new Set(linked)].sort(), files.map(name => `/docs/screenshots/${name}`).sort());
  for (const path of ["screenshots/", "docs/screenshots/"]) {
    const dir = new URL(path, dist);
    assert.deepEqual(readdirSync(dir).filter(name => name.endsWith(".webp")).sort(), files.sort(), path);
    for (const name of files) {
      assert.ok(readFileSync(new URL(name, source)).equals(readFileSync(new URL(name, dir))), name);
    }
  }
});

test("every column in a reference table has a heading", { skip: !existsSync(dist) && "there is no dist yet" }, () => {
  const ref = new URL("docs/reference/", dist), empty = [];
  for (const file of readdirSync(ref, { recursive: true }).filter(f => f.endsWith(".html"))) {
    const html = readFileSync(new URL(file, ref), "utf8");
    for (const [, head] of html.matchAll(/<th\b[^>]*>([\s\S]*?)<\/th>/g)) {
      if (!head.replace(/<[^>]*>/g, "").trim()) empty.push(file);
    }
  }
  assert.deepEqual(empty, []);
});

test("links, files and headings", { skip: !existsSync(dist) && "there is no dist yet" }, () => {
  const pages = readdirSync(dist, { recursive: true }).filter(f => f.endsWith(".html")), bad = [];
  const html = new Map(pages.map(f => ["/" + f.replace(/index\.html$/, ""), readFileSync(new URL(f, dist), "utf8")]));
  const ids = new Map([...html].map(([at, text]) => [at, new Set([...text.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]))]));
  for (const [at, text] of html) for (const [, link] of text.matchAll(/\s(?:href|src)="([^"]+)"/g)) {
    if (/^(https?:|mailto:|data:)/.test(link)) continue;
    const to = new URL(link.replaceAll("&amp;", "&"), "http://x" + at), hash = decodeURIComponent(to.hash.slice(1));
    if (html.has(to.pathname) ? hash && !ids.get(to.pathname).has(hash) : !existsSync(new URL("." + to.pathname, dist))) bad.push(`${at} -> ${link}`);
  }
  assert.deepEqual(bad, []);
  assert.ok(pages.length > 10);
});

test("the site speaks of a product", { skip: !existsSync(dist) && "there is no dist yet" }, () => {
  const text = readdirSync(dist, { recursive: true }).filter(f => /\.(html|md|txt)$/.test(f)).map(f => [f, readFileSync(new URL(f, dist), "utf8").replace(/<(script|style)[\s\S]*?<\/\1>/g, "").replace(/<[^>]+>/g, " ")]);
  assert.deepEqual(text.flatMap(([f, t]) => (t.match(/.{0,40}\b(experiment\w*|audit\w*|pre-alpha|pre-release|do not trust|young)\b.{0,40}/gi) ?? []).map(m => `${f}: ${m.trim()}`)), []);
});

// Try it, find out, or leave it out. What is still untested is noted in docs/TESTING.md, for whoever works on Vein.
test("no page leaves open whether something works", { skip: !existsSync(dist) && "there is no dist yet" }, () => {
  const text = readdirSync(dist, { recursive: true }).filter(f => /\.(html|md|txt)$/.test(f)).map(f => [f, readFileSync(new URL(f, dist), "utf8").replace(/<(script|style)[\s\S]*?<\/\1>/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ")]);
  assert.deepEqual(text.flatMap(([f, t]) => (t.match(/.{0,40}\b(untested|unreviewed|not (yet |been |yet been )?(tested|tried|reviewed)|not yet on an?|(nobody|no one)( \w+)? has (tested|tried|reviewed)|(it|this|that) (should|might) (work|show|keep)|(should|might) (work|show|keep),? but|perhaps|for now)\b.{0,40}/gi) ?? []).map(m => `${f}: ${m.trim()}`)), []);
});

test("a warning in the docs looks like one", { skip: !existsSync(dist) && "there is no dist yet" }, () => {
  assert.match(readFileSync(new URL("docs/reach/routes/index.html", dist), "utf8"), /<aside[^>]*starlight-aside--caution/);
});

test("the home page needs no glossary", { skip: !existsSync(dist) && "there is no dist yet" }, () => {
  const page = readFileSync(new URL("index.html", dist), "utf8").replace(/<(script|style)[\s\S]*?<\/\1>/g, "").replace(/<[^>]+>/g, " ");
  assert.deepEqual(page.match(/\b(arter\w*|aorta|graft|sever|controllers?|WireGuard|Tailscale|ZeroTier|NAT|UDP|Ethernet|hex\w*|handshake|protocol|packets?)\b/gi) ?? [], []);
});
