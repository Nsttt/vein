// Uses the built site as a visitor does: BASE=http://localhost:4321 node scripts/drive.mjs   Needs Chrome. The checks run side by side.
// AT=ADDRESS says where the host of BASE is, for a site that is so new that its name is not known here yet.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { PAGES } from "../src/data/sidebar.mjs";
const base = process.env.BASE ?? "http://localhost:4321", browser = await chromium.launch({ channel: "chrome", args: ["--use-angle=metal", "--enable-gpu", ...(process.env.AT ? [`--host-resolver-rules=MAP ${new URL(base).host} ${process.env.AT}`] : [])] });
// The demo with a clock that `until` and `runFor` put forward, so that half a minute of it does not take half a minute. It also ticks
// by itself: one that stands still draws no frame, and what waits for a frame would wait forever.
const demo = async p => { await p.clock.install(); await p.goto(base); await p.waitForSelector("[data-seat]:not([disabled])", { state: "attached" }); };
const until = async (p, f, arg) => { for (let i = 0; !await p.evaluate(f, arg); i++) { assert.ok(i < 240, `a minute went by without ${JSON.stringify(arg) ?? f}`); await p.clock.runFor(250); } };
// Measure the link without a click or focus that could scroll it into view for us.
const visibleLink = (p, selector) => p.waitForFunction(selector => {
  const link = document.querySelector(selector);
  if (!link || link.closest("details:not([open])")) return false;
  const { top, bottom, height } = link.getBoundingClientRect();
  return height > 0 && top >= document.querySelector("header.header").getBoundingClientRect().bottom && bottom <= innerHeight;
}, selector);
const openGroups = p => p.locator(".sidebar-content details[open] > summary").allTextContents().then(labels => labels.map(s => s.trim()));
const checks = {
  "a screen reader hears what was asked, and not each packet": async p => {
    await demo(p); await p.clock.runFor(15000); assert.equal(await p.textContent("[data-heard]"), "");
    await p.click('[data-seat="2"]'); await until(p, () => /^Server reached/.test(document.querySelector("[data-heard]").textContent));
  },
  "the tree rests while nobody sees it, and goes on with one clock": async p => {
    await p.addInitScript(() => { window.frames_ = 0; const ask = requestAnimationFrame; window.requestAnimationFrame = f => ask(t => { window.frames_++; f(t); }); });
    // How many frames all of the page asked for, while this asked for 30.
    const count = () => p.evaluate(() => new Promise(r => { let n = 0, from = window.frames_; const tick = () => { if (++n < 30) requestAnimationFrame(tick); else r(window.frames_ - from); }; requestAnimationFrame(tick); }));
    const scroll = async to => { await p.evaluate(y => scrollTo(0, y), to); await p.waitForTimeout(150); };
    await p.goto(base); await p.waitForTimeout(1200); await scroll(3000); const away = await count(); assert.ok(away <= 32, `${away} for 30 out of sight`);
    for (let i = 0; i < 4; i++) { await scroll(0); await scroll(3000); }
    await scroll(0); const back = await count(); assert.ok(back > 45 && back <= 62, `${back} for 30 in sight`);
  },
  "less motion: the tree is there at once": async p => {
    await p.emulateMedia({ reducedMotion: "reduce" }); await demo(p); await p.clock.runFor(900);
    const red = await p.evaluate(() => { const c = document.querySelector("canvas"), t = document.createElement("canvas"); t.width = 60; t.height = 60; return new Promise(r => requestAnimationFrame(() => { r(c.width); })); }); assert.ok(red > 300);
    await p.clock.runFor(15000); await p.click('[data-seat="2"]'); await until(p, () => /^Server reached/.test(document.querySelector("[data-heard]").textContent));
  },
  "without the engine the tree and the machines are there": async p => {
    await p.route("**/vein.wasm", r => r.abort()); await p.goto(base); await p.waitForTimeout(3500); assert.ok(await p.isVisible(".hero canvas"));
    assert.equal(await p.locator("[data-seat]:disabled").count(), 4);
  },
  "without WebGL the page is complete": async p => {
    await p.addInitScript(() => { const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (k, ...a) { return k === "webgl2" ? null : get.call(this, k, ...a); }; });
    await p.goto(base); await p.waitForTimeout(500); assert.ok(await p.isVisible("h1")); assert.ok(await p.isVisible(".words .pill")); assert.ok(!await p.isVisible(".seat"));
  },
  "what fails is the real engine: the detour is slower, the network goes on without its server, and who is removed is out": async p => {
    await p.goto(base); await p.locator("#how").scrollIntoViewIfNeeded(); await p.waitForSelector('[data-do="block"]:not([disabled])');
    const said = words => p.waitForFunction(w => document.querySelector("[data-said]").textContent.includes(w), words), time = async () => parseInt(await p.textContent(".wide [data-time]")), press = what => p.click(`[data-do="${what}"]`);
    const direct = await time(); assert.ok(direct > 0);
    await press("block"); await said("passes the messages on"); assert.ok(await time() > direct);
    await press("off"); await said("Both are gone"); assert.ok(await time() > direct); assert.ok(await p.isDisabled('[data-do="out"]'));
    await press("off"); await press("block"); await said("talk directly"); assert.equal(await time(), direct);
    await press("out"); await said("You removed the laptop"); assert.ok(Number.isNaN(await time()));
    await press("out"); await said("talk directly"); assert.equal(await time(), direct);
  },
  "each use has its drawing, and one is open at a time": async p => {
    await p.goto(base); const uses = p.locator(".uses details"), shown = () => p.locator(".scenes svg").evaluateAll(all => all.map(s => getComputedStyle(s).visibility === "visible"));
    const n = await uses.count(); assert.ok(n > 3); assert.equal(await p.locator(".scenes svg").count(), n);
    for (let i = n - 1; i >= 0; i--) { await uses.nth(i).locator("summary").click(); assert.deepEqual(await shown(), Array.from({ length: n }, (_, k) => k === i)); assert.equal(await p.locator(".uses details[open]").count(), 1); }
  },
  "Approve, the tabs and the example of an agent work with keys alone": async p => {
    await p.goto(base); await p.focus("[data-approve] button"); await p.keyboard.press("Enter"); assert.equal(await p.textContent("[data-approve] [role=status]"), "Approved");
    await p.focus("#tab-set-up"); await p.keyboard.press("ArrowRight"); assert.equal(await p.evaluate(() => document.activeElement.id), "tab-rules"); assert.ok(await p.isVisible("#example-rules")); assert.ok(!await p.isVisible("#example-set-up"));
    await p.focus('#example-rules [data-answer="yes"]'); await p.keyboard.press("Enter"); assert.ok(await p.isVisible('#example-rules [data-after="yes"]')); assert.ok(!await p.isVisible("#example-rules [data-asks]"));
    await p.focus("#tab-mac"); await p.keyboard.press("End"); assert.ok(await p.isVisible("#get-container")); assert.equal(await p.locator("[data-system]:visible").count(), 1);
  },
  "installed docs open unvisited pages, screenshots and search offline": async p => {
    await p.goto(base + "/docs/");
    assert.equal(await p.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length), 0);
    // Exercise the install event without installing an app on the test machine.
    await p.evaluate(async () => {
      await caches.open("vein-docs-obsolete");
      await caches.open("unrelated");
      window.dispatchEvent(new Event("appinstalled"));
    });
    await p.waitForFunction(() => navigator.serviceWorker.controller);
    assert.equal(await p.evaluate(async () => (await navigator.serviceWorker.ready).scope), base + "/docs/");
    const keys = await p.evaluate(() => caches.keys());
    assert.ok(keys.includes("unrelated") && !keys.includes("vein-docs-obsolete"));
    await p.context().setOffline(true);
    await p.goto(base + "/docs/network/controller-screenshots/");
    await p.locator(".screenshot").first().click();
    await p.waitForURL(/\/docs\/screenshots\/[^/]+\.webp$/);
    await p.locator("img").evaluate(img => img.decode());
    await p.goto(base + "/docs/");
    await p.keyboard.press("ControlOrMeta+k");
    await p.waitForSelector("#starlight__search input");
    await p.keyboard.type("allowDefault");
    await p.waitForSelector(".pagefind-ui__result-link");
    await p.click(".pagefind-ui__result-link");
    await p.waitForURL(/\/docs\/[a-z-]+\//);
    const markdown = await p.evaluate(() => fetch("/docs/", { headers: { Accept: "text/markdown" } }).then(() => true, () => false));
    assert.equal(markdown, false);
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
    await p.goto(base + "/docs/network/console/"); assert.equal(await p.locator(".sidebar-content .top-level a").count(), PAGES.length); assert.equal((await p.textContent('.sidebar-content a[aria-current="page"]')).trim(), (await p.textContent("h1")).trim());
    assert.ok(await p.locator("starlight-toc a").count() > 5); assert.equal(await p.locator(".pagination-links a").count(), 2);
  },
  "the docs index leads to installation with Getting started open": async p => {
    await p.goto(base + "/docs/");
    assert.deepEqual(await openGroups(p), ["Getting started"]);
    await p.locator(".sidebar-content summary", { hasText: "Reference" }).click();
    assert.deepEqual(await openGroups(p), ["Getting started", "Reference"]);
    await p.locator('.pagination-links a[rel="next"]').click();
    await p.waitForURL(base + "/docs/start/install/");
    assert.deepEqual(await openGroups(p), ["Getting started"]);
    await p.goBack();
    assert.deepEqual(await openGroups(p), ["Getting started"]);
  },
  "sidebar links preserve open groups until the reader closes them": async p => {
    await p.setViewportSize({ width: 1280, height: 480 });
    await p.goto(base + "/docs/start/install/");
    const toggle = label => p.locator(".sidebar-content summary", { hasText: label }).click();
    const link = path => p.locator(`.sidebar-content a[href="${path}"]`);
    await toggle("Apps and permissions");
    await toggle("Reference");
    const expanded = ["Getting started", "Apps and permissions", "Reference"];
    assert.deepEqual(await openGroups(p), expanded);
    await link("/docs/reference/api/").click();
    await p.waitForURL(base + "/docs/reference/api/");
    assert.deepEqual(await openGroups(p), expanded);
    await visibleLink(p, '.sidebar-content a[aria-current="page"]');
    await link("/docs/reference/settings/").press("Enter");
    await p.waitForURL(base + "/docs/reference/settings/");
    assert.deepEqual(await openGroups(p), expanded);
    await toggle("Getting started");
    await link("/docs/machine/app/").click();
    await p.waitForURL(base + "/docs/machine/app/");
    assert.deepEqual(await openGroups(p), ["Apps and permissions", "Reference"]);
    await p.click('header a[href="/docs/inside/how-it-works/"]');
    await p.waitForURL(base + "/docs/inside/how-it-works/");
    assert.deepEqual(await openGroups(p), ["Concepts and labs"]);
    await toggle("Reference");
    await link("/docs/reference/api/").click();
    await p.waitForURL(base + "/docs/reference/api/");
    assert.deepEqual(await openGroups(p), ["Concepts and labs", "Reference"]);
    await p.goto(base + "/docs/start/install/");
    assert.deepEqual(await openGroups(p), ["Getting started"]);
    await p.goBack();
    assert.deepEqual(await openGroups(p), ["Reference"]);
  },
  "How it works reveals the first page even after scrolling and closing its group": async p => {
    const how = "/docs/inside/how-it-works/";
    await p.setViewportSize({ width: 1280, height: 420 });
    await p.goto(base + "/docs/inside/security/");
    const group = p.locator(".sidebar-content details").filter({ has: p.locator(`a[href="${how}"]`) });
    await group.locator("summary").click();
    await p.locator(".sidebar-content summary", { hasText: "Reference" }).click();
    await p.locator(".sidebar-pane").evaluate(el => el.scrollTop = el.scrollHeight);
    await p.click(`header a[href="${how}"]`);
    await p.waitForURL(base + how);
    assert.deepEqual(await openGroups(p), ["Concepts and labs"]);
    await visibleLink(p, `.sidebar-content a[aria-current="page"][href="${how}"]`);
    assert.equal(await p.locator(".sidebar-content .top-level a").first().getAttribute("href"), how);
    assert.equal(await p.evaluate(() => scrollY), 0);
    await p.click('header a[href="/docs/"]');
    await p.waitForURL(base + "/docs/");
    assert.deepEqual(await openGroups(p), ["Getting started"]);
  },
  "the section list follows a long article in both directions": async p => {
    await p.setViewportSize({ width: 1280, height: 420 });
    await p.goto(base + "/docs/reference/api/");
    await p.evaluate(() => document.fonts.ready);
    await p.locator("#testing-rules").evaluate(el => el.scrollIntoView());
    await visibleLink(p, 'starlight-toc a[aria-current="true"][href="#testing-rules"]');
    await p.evaluate(() => scrollTo(0, 0));
    await visibleLink(p, 'starlight-toc a[aria-current="true"][href="#_top"]');
  },
  "opening the mobile menu reveals the current page without moving the article": async p => {
    await p.setViewportSize({ width: 390, height: 640 });
    await p.goto(base + "/docs/reference/api/#testing-rules");
    await p.evaluate(() => document.fonts.ready);
    await p.waitForFunction(() => scrollY > 0);
    const top = await p.evaluate(() => scrollY);
    await p.click("button.sl-menu-button");
    await visibleLink(p, '.sidebar-content a[aria-current="page"]');
    assert.equal(await p.evaluate(() => scrollY), top);
  },
  "console and desktop screenshots open at full size and fit a phone": async p => {
    await p.setViewportSize({ width: 320, height: 640 });
    for (const [page, count] of [["network/controller-screenshots", 7], ["machine/app", 5]]) {
      await p.goto(`${base}/docs/${page}/`);
      const images = p.locator(".sl-markdown-content .screenshot img");
      assert.equal(await images.count(), count);
      assert.ok(await images.evaluateAll(async all => {
        await Promise.all(all.map(img => { img.loading = "eager"; return img.decode(); }));
        return all.every(img => img.alt.trim() && img.closest("a").href === img.src && img.getBoundingClientRect().right <= innerWidth);
      }));
    }
  },
  "on a phone the reader can open a second group and follow a link": async p => {
    await p.setViewportSize({ width: 390, height: 844 });
    await p.goto(base + "/docs/start/install/");
    await p.click("button.sl-menu-button");
    assert.deepEqual(await openGroups(p), ["Getting started"]);
    assert.ok(await p.isVisible('.sidebar-pane a[href="/get/"]'));
    await p.locator(".sidebar-content summary", { hasText: "Reference" }).click();
    await p.click('.sidebar-content a[href="/docs/reference/api/"]');
    await p.waitForURL(base + "/docs/reference/api/");
    await p.click("button.sl-menu-button");
    assert.deepEqual(await openGroups(p), ["Getting started", "Reference"]);
    await visibleLink(p, '.sidebar-content a[aria-current="page"]');
    await p.reload();
    await p.click("button.sl-menu-button");
    assert.deepEqual(await openGroups(p), ["Reference"]);
  },
  "returning to a cached page before opening its mobile menu discards the old scroll position": async p => {
    await p.setViewportSize({ width: 390, height: 400 });
    await p.goto(base + "/docs/start/install/");
    await p.click("button.sl-menu-button");
    for (const label of ["Concepts and labs", "Apps and permissions"]) {
      await p.locator(".sidebar-content summary", { hasText: label }).click();
    }
    const app = p.locator('.sidebar-content a[href="/docs/machine/app/"]');
    await app.evaluate(el => el.scrollIntoView({ block: "start" }));
    await app.click();
    await p.waitForURL(base + "/docs/machine/app/");
    // Playwright disables the back/forward cache by default. Simulate its pageshow event.
    await p.evaluate(async () => {
      await document.fonts.ready;
      window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }));
      const panel = document.querySelector(".sidebar-pane");
      panel.addEventListener("toggle", () => { window.scrollOnOpen = panel.scrollTop; }, { once: true });
    });
    await p.click("button.sl-menu-button");
    await p.waitForFunction(() => window.scrollOnOpen !== undefined);
    assert.equal(await p.evaluate(() => window.scrollOnOpen), 0);
    assert.deepEqual(await openGroups(p), ["Apps and permissions"]);
    await visibleLink(p, '.sidebar-content a[aria-current="page"]');
  },
  // One check for both, since all of them share one clipboard.
  "a command is copied, and a prompt whole and as plain text": async p => {
    const copied = async (path, box) => { await p.goto(base + path); await p.click(`${box} .copy`); await p.waitForSelector(`${box} .copy[data-done]`); return p.evaluate(() => navigator.clipboard.readText()); };
    await p.context().grantPermissions(["clipboard-read", "clipboard-write"]);
    assert.equal(await copied("/get/", '[data-system="windows"]'), "irm https://vein.nstlopez.com/install.ps1 | iex");
    // This one is closed, and copies all the same.
    await p.goto(base); await p.click("#example-set-up [data-prompt]"); await p.waitForFunction(() => document.querySelector("#example-set-up [data-prompt]").textContent === "Copied"); assert.match(await p.evaluate(() => navigator.clipboard.readText()), /^Read these first[^]*wait for my yes/);
    assert.deepEqual(await p.locator("#example-set-up [data-prompt] img").evaluateAll(all => all.map(i => i.naturalWidth > 0)), Array(5).fill(true), "the marks stay in the button");
    const text = await copied("/agents/", '[data-copy="ssh"]');
    assert.match(text, /^Read these first/); assert.match(text, /`ssh USER@SERVER`/); assert.match(text, /let me run it\.$/); assert.ok(!/[{}<>]/.test(text));
  },
  "compose.yaml leads to the docs, which say how to use it": async p => {
    for (const path of ["/", "/get/"]) {
      await p.goto(base + path); if (path === "/") await p.click("#tab-container");
      await p.click('[data-system="container"] a:text-is("compose.yaml")'); await p.waitForURL(base + "/docs/network/console/#start-the-services"); assert.ok(await p.isVisible("#start-the-services"));
    }
  },
  "a wrong address says so": async p => { const r = await p.goto(base + "/nowhere/"); assert.equal(r.status(), 404); assert.match(await p.textContent("h1"), /leads nowhere/); },
};
for (const path of ["/", "/get/", "/agents/", "/docs/", "/docs/inside/security/", "/docs/reference/api/", "/docs/reference/commands/", "/docs/reference/settings/", "/docs/start/troubleshooting/", "/docs/reference/from-tailscale/", "/docs/network/controller-screenshots/", "/docs/machine/app/"]) checks[`${path} fits 320 pixels, and nobody has to guess a name`] = async p => {
  await p.setViewportSize({ width: 320, height: 640 }); await p.goto(base + path); await p.waitForTimeout(300);
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
  // An old heading ID is a destination. A linked screenshot gets its name from the image.
  assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll("a[href], button, input")].filter(e => !(e.textContent.trim() || e.getAttribute("aria-label") || e.querySelector("[aria-label]") || e.querySelector("img")?.alt.trim() || e.title || e.labels?.length)).map(e => e.outerHTML)), []);
};
let bad = 0;
await Promise.all(Object.entries(checks).map(async ([name, run]) => {
  const p = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage(), errors = [];
  p.setDefaultTimeout(12000); p.on("pageerror", e => errors.push(e.message)); p.on("console", m => /Content Security|Refused/.test(m.text()) && errors.push(m.text()));
  try { await run(p); assert.deepEqual(errors, []); console.log("ok  ", name); } catch (e) { bad++; console.log("FAIL", name, "\n    ", e.message.split("\n").slice(0, 6).join("\n     ")); }
}));
await browser.close(); process.exit(bad ? 1 : 0);
