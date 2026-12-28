// Uses the built site as a visitor does: BASE=http://localhost:4321 node scripts/drive.mjs   Needs Chrome. The checks run side by side.
// AT=ADDRESS says where the host of BASE is, for a site that is so new that its name is not known here yet.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { PAGES } from "../src/data/sidebar.mjs";
const base = process.env.BASE ?? "http://localhost:4321", browser = await chromium.launch({ channel: "chrome", args: ["--use-angle=metal", "--enable-gpu", ...(process.env.AT ? [`--host-resolver-rules=MAP ${new URL(base).host} ${process.env.AT}`] : [])] });
// The demo with a clock that `until` and `runFor` put forward, so that half a minute of it does not take half a minute. It also ticks
// by itself: one that stands still draws no frame, and what waits for a frame would wait forever.
const demo = async p => { await p.clock.install(); await p.goto(base); await p.waitForSelector("[data-power]:not([disabled])", { state: "attached" }); };
const until = async (p, f, arg) => { for (let i = 0; !await p.evaluate(f, arg); i++) { assert.ok(i < 240, `a minute went by without ${JSON.stringify(arg) ?? f}`); await p.clock.runFor(250); } };
const checks = {
  "the heart stops, direct pairs go on, the laptop on its hotspot does not": async p => {
    // The line changes all the time, so this keeps everything it said.
    await p.addInitScript(() => addEventListener("DOMContentLoaded", () => { window.all_ = []; const el = document.querySelector("[data-said]"); if (el) new MutationObserver(() => window.all_.push(el.textContent)).observe(el, { childList: true, characterData: true, subtree: true }); }));
    const heard = (what, from = 0) => until(p, ([w, n]) => window.all_.slice(n).some(t => new RegExp(w).test(t)), [what, from]), now = () => p.evaluate(() => window.all_.length);
    await demo(p); await heard("connected directly now");
    let n = await now(); await p.click("[data-power]"); await heard("keep talking", n); await heard("reached .* directly", n); await heard("cannot reach", n);
    n = await now(); await p.click("[data-power]"); await heard("Laptop reached Home PC|Home PC reached Laptop", n);
  },
  "a screen reader hears what was asked, and not each packet": async p => {
    await demo(p); await until(p, () => /reached/.test(document.querySelector("[data-said]").textContent)); assert.equal(await p.textContent("[data-heard]"), "");
    await p.click('[data-seat="2"]'); await until(p, () => /^Server reached/.test(document.querySelector("[data-heard]").textContent));
  },
  "pause and play at once run one clock": async p => {
    await p.addInitScript(() => { window.frames_ = 0; const ask = requestAnimationFrame; window.requestAnimationFrame = f => ask(t => { window.frames_++; f(t); }); });
    await p.goto(base); await p.waitForTimeout(1200); await p.evaluate(() => { const b = document.querySelector("[data-pause]"); for (let i = 0; i < 10; i++) b.click(); });
    const [mine, all] = await p.evaluate(() => new Promise(r => { let n = 0, from = window.frames_; const tick = () => { if (++n < 30) requestAnimationFrame(tick); else r([n, window.frames_ - from]); }; requestAnimationFrame(tick); })); assert.ok(all <= mine * 2 + 2, `${all} for ${mine}`);
  },
  "pause holds the picture still": async p => {
    await demo(p); await p.clock.runFor(3500); await p.click("[data-pause]"); await p.mouse.move(5, 300); await p.waitForTimeout(300);
    const a = await p.screenshot(), b = (await Promise.all([p.clock.runFor(700), p.waitForTimeout(700)]), await p.screenshot()); assert.ok(a.equals(b)); assert.equal(await p.textContent("[data-pause]"), "Play");
  },
  "less motion: the tree is there at once": async p => {
    await p.emulateMedia({ reducedMotion: "reduce" }); await demo(p); await p.clock.runFor(900);
    const red = await p.evaluate(() => { const c = document.querySelector("canvas"), t = document.createElement("canvas"); t.width = 60; t.height = 60; return new Promise(r => requestAnimationFrame(() => { r(c.width); })); }); assert.ok(red > 300);
    await until(p, () => /reached/.test(document.querySelector("[data-said]").textContent));
  },
  "without WebGL the page is complete": async p => {
    await p.addInitScript(() => { const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (k, ...a) { return k === "webgl2" ? null : get.call(this, k, ...a); }; });
    await p.goto(base); await p.waitForTimeout(500); assert.ok(await p.isVisible("h1")); assert.ok(await p.isVisible(".words .pill")); assert.ok(!await p.isVisible(".desk")); assert.ok(!await p.isVisible(".seat"));
  },
  "the search answers, by keyboard alone": async p => {
    await p.goto(base + "/docs/"); await p.keyboard.press("ControlOrMeta+k"); await p.waitForSelector("#starlight__search input"); await p.keyboard.type("allowDefault");
    await p.waitForSelector(".pagefind-ui__result-link"); await p.click(".pagefind-ui__result-link"); await p.waitForURL(/\/docs\/[a-z-]+\//);
  },
  "who opens the search before its box is there can type once it is": async p => {
    // The box comes from a file of its own, which takes a while on a slow line.
    let held = 0; await p.route(/\/_astro\/ui-core.*\.js/, async r => { held++; await new Promise(f => setTimeout(f, 1000)); await r.continue(); });
    await p.goto(base + "/docs/", { waitUntil: "domcontentloaded" }); await p.waitForSelector("site-search button[data-open-modal]:not([disabled])"); assert.equal(await p.locator("#starlight__search input").count(), 0);
    await p.keyboard.press("ControlOrMeta+k"); await p.waitForSelector("#starlight__search input:focus"); assert.equal(held, 1); await p.keyboard.type("allowDefault"); await p.waitForSelector(".pagefind-ui__result-link");
  },
  "the docs have their pages, the place in the page, and the way on": async p => {
    await p.goto(base + "/docs/network/console/"); assert.equal(await p.locator(".sidebar-content .top-level a").count(), PAGES.length); assert.equal((await p.textContent('.sidebar-content a[aria-current="page"]')).trim(), "The container and its page");
    assert.ok(await p.locator("starlight-toc a").count() > 5); assert.equal(await p.locator(".pagination-links a").count(), 2);
  },
  "the menu stays where it is, whatever page is open": async p => {
    const at = async id => { await p.goto(`${base}/docs/${id}/`); await p.evaluate(() => document.fonts.ready); return p.evaluate(() => { const top = document.querySelector(".sidebar-pane").scrollTop; return [...document.querySelectorAll(".sidebar-content .top-level a")].map(a => Math.round(a.getBoundingClientRect().top + top)); }); };
    const first = await at("start/install"); for (const id of ["machine/permissions", "network/console", "reach/exit"]) assert.deepEqual(await at(id), first, id);
  },
  "on a phone the menu of the docs opens": async p => {
    await p.setViewportSize({ width: 390, height: 844 }); await p.goto(base + "/docs/start/install/"); await p.click("button.sl-menu-button"); assert.ok(await p.isVisible('.sidebar-content a[href="/docs/reference/api/"]')); assert.ok(await p.isVisible('.sidebar-pane a[href="/security/"]'));
  },
  "a command is copied": async p => {
    await p.context().grantPermissions(["clipboard-read", "clipboard-write"]); await p.goto(base + "/get/"); await p.click('[data-system="windows"] .copy');
    assert.equal(await p.evaluate(() => navigator.clipboard.readText()), "powershell -ExecutionPolicy Bypass -File install.ps1");
  },
  "a wrong address says so": async p => { const r = await p.goto(base + "/nowhere/"); assert.equal(r.status(), 404); assert.match(await p.textContent("h1"), /leads nowhere/); },
};
for (const path of ["/", "/get/", "/security/", "/docs/", "/docs/reference/api/", "/docs/reference/commands/", "/docs/reference/settings/", "/docs/start/troubleshooting/", "/docs/reference/from-zerotier/"]) checks[`${path} fits 320 pixels, and nobody has to guess a name`] = async p => {
  await p.setViewportSize({ width: 320, height: 640 }); await p.goto(base + path); await p.waitForTimeout(300);
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
  assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll("a, button, input")].filter(e => !(e.textContent.trim() || e.getAttribute("aria-label") || e.querySelector("svg[aria-label], [aria-label]") || e.title || e.labels?.length)).map(e => e.outerHTML)), []);
};
let bad = 0;
await Promise.all(Object.entries(checks).map(async ([name, run]) => {
  const p = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage(), errors = [];
  p.setDefaultTimeout(12000); p.on("pageerror", e => errors.push(e.message)); p.on("console", m => /Content Security|Refused/.test(m.text()) && errors.push(m.text()));
  try { await run(p); assert.deepEqual(errors, []); console.log("ok  ", name); } catch (e) { bad++; console.log("FAIL", name, "\n    ", e.message.split("\n").slice(0, 6).join("\n     ")); }
}));
await browser.close(); process.exit(bad ? 1 : 0);
