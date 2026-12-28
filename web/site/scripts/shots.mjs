// Pictures of the built site, all at once: node scripts/shots.mjs OUT_DIR [NAME...]   Needs Chrome and `astro preview` on port 4399.
import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs";
const [out, ...only] = process.argv.slice(2), base = process.env.BASE ?? "http://localhost:4399";
const all = [
  { name: "hero", path: "/", w: 1440, h: 900, wait: 9000 }, { name: "hero-1280", path: "/", w: 1280, h: 720, wait: 6000 }, { name: "hero-1920", path: "/", w: 1920, h: 1080, wait: 6000 },
  { name: "desktop", path: "/", w: 1440, h: 900, full: true, wait: 7000 }, { name: "mobile", path: "/", w: 390, h: 844, full: true, wait: 7000 }, { name: "tablet", path: "/", w: 820, h: 1180, full: true, wait: 7000 },
  { name: "stopped", path: "/", w: 1440, h: 900, wait: 9000, then: async p => { await p.click("[data-power]"); await p.clock.runFor(9000); await p.waitForTimeout(400); } },
  { name: "docs", path: "/docs/", w: 1440, h: 900 }, { name: "docs-page", path: "/docs/start/first-network/", w: 1440, h: 1000 }, { name: "docs-table", path: "/docs/network/console/#consoleconf", w: 1440, h: 1000 }, { name: "docs-mobile", path: "/docs/reference/from-zerotier/", w: 390, h: 844, full: true },
  { name: "search", path: "/docs/", w: 1440, h: 900, then: async p => { await p.keyboard.press("ControlOrMeta+k"); await p.waitForSelector("#starlight__search input"); await p.keyboard.type("allowDefault"); await p.waitForSelector(".pagefind-ui__result-link"); await p.waitForTimeout(300); } },
  { name: "get", path: "/get/", w: 1440, h: 900, full: true }, { name: "security", path: "/security/", w: 1440, h: 900, full: true }, { name: "get-mobile", path: "/get/", w: 390, h: 844, full: true }, { name: "lost", path: "/404.html", w: 1440, h: 900 },
  { name: "og", path: "/", w: 1200, h: 630, wait: 7000, style: ".desk, .hero small, .say { display: none !important } .hero { height: 630px !important } .words { padding-top: 6rem !important } h1 { font-size: 100px !important } .say .lead { font-size: 22px !important }" },
].filter(s => !only.length || only.includes(s.name));
mkdirSync(out, { recursive: true });
if (!(await fetch(base + "/vein.wasm", { signal: AbortSignal.timeout(3000) })).ok) throw new Error(`the built site is not at ${base}`);
const browser = await chromium.launch({ channel: "chrome", args: ["--use-angle=metal", "--enable-gpu"] });
await Promise.all(all.map(async s => {
  const p = await browser.newPage({ viewport: { width: s.w, height: s.h }, deviceScaleFactor: s.name === "mobile" ? 1.5 : s.w < 900 ? 2 : 1 });
  p.setDefaultTimeout(5000);
  p.on("console", m => m.type() === "error" && console.log(s.name, "console:", m.text())); p.on("pageerror", e => console.log(s.name, "error:", e.message));
  if (s.style) await p.addInitScript(css => addEventListener("DOMContentLoaded", () => { const t = document.createElement("style"); t.textContent = css; document.head.append(t); }), s.style);
  if (s.wait) await p.clock.install();
  const got = await p.goto(base + s.path); if (!got.ok()) throw new Error(`${s.path}: ${got.status()}`);
  // The clock of the demo is put forward. What the style sheet moves takes its real time.
  if (s.wait) { await p.waitForSelector("[data-power]:not([disabled])", { state: "attached" }); await p.clock.runFor(s.wait); }
  await p.waitForTimeout(600); await s.then?.(p);
  if (s.full) { await p.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 700) { scrollTo(0, y); await new Promise(r => setTimeout(r, 40)); } scrollTo(0, 0); }); await p.waitForTimeout(400); }
  const wide = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  if (wide > 0) console.log(`${s.name}: ${wide}px too wide`);
  if (s.wait) console.log(s.name, await p.evaluate(() => document.querySelector("[data-said]")?.textContent));
  await p.screenshot({ path: `${out}/${s.name}.png`, fullPage: !!s.full });
}));
await browser.close();
