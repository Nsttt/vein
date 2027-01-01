// Has Bombadil use our pages at random, and looks whether what always has to hold does (https://antithesishq.github.io/bombadil/):
//   pnpm install && pnpm explore [NAME...]      in web/bombadil/. NAME is one of WHO below, by default all of them
// The console and the example have web/console/test/mock_console.mjs behind them, which goes away, gets slow, ends sessions and has somebody else change things.
// SECONDS is how long each takes, 40 by default, and SEED repeats what the mock does. What Bombadil does is new each time. When something is wrong, it
// stays in out/bombadil/NAME.trace, and this prints how to look at it. CHROME names a browser, or Playwright's is used.
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { availableParallelism, homedir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { startMock } from "../console/test/mock_console.mjs";

const HERE = import.meta.dirname, ROOT = join(HERE, "../.."), OUT = join(ROOT, "out/bombadil"), BOMBADIL = join(HERE, "node_modules/@antithesishq/bombadil/bin/bombadil.js");
const SECONDS = Number(process.env.SECONDS || 40), SEED = Number(process.env.SEED || Math.floor(Math.random() * 2 ** 31));
const PASSWORD = "open sesame", sleep = ms => new Promise(done => setTimeout(done, ms));

/** Each has a browser and a console of its own. */
const WHO = {
  network: { spec: "console.ts", user: "admin", access: "controller", size: [1200, 900], at: "/ID" },
  settings: { spec: "console.ts", user: "admin", access: "full", size: [1000, 800], at: "/ID/settings" },
  admin: { spec: "console.ts", user: "admin", access: "full", size: [1200, 900] },
  phone: { spec: "console.ts", user: "admin", access: "controller", size: [375, 800] },
  networks: { spec: "console.ts", user: "ada", access: "full", size: [1000, 800], at: "/ID" },
  viewer: { spec: "console.ts", user: "viewer", access: "full", size: [1200, 900] },
  example: { spec: "example.ts", user: "admin", ui: join(ROOT, "web/example"), size: [800, 800] },
  demo: { spec: "demo.ts", size: [1200, 900] },
};

function browserPath() {
  if (process.env.CHROME) return process.env.CHROME;
  for (const base of [join(homedir(), "Library/Caches/ms-playwright"), join(homedir(), ".cache/ms-playwright")]) {
    if (!existsSync(base)) continue;
    for (const d of readdirSync(base).filter(n => n.startsWith("chromium_headless_shell-")).sort().reverse())
      for (const p of readdirSync(join(base, d))) if (existsSync(join(base, d, p, "chrome-headless-shell"))) return join(base, d, p, "chrome-headless-shell");
  }
  throw new Error("no browser: set CHROME");
}

/** The same numbers for the same seed. */
function dice(seed) { return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; }; }

/** What goes wrong around a page while somebody uses it, one thing after the other, until `over`. */
async function trouble(mock, who, roll, over) {
  const { state } = mock, pick = list => list[Math.floor(roll() * list.length)], accounts = structuredClone(state.users);
  const some = [
    async () => { state.down = true; await sleep(100 + roll() * 800); state.down = false; },
    async () => { state.slow = Math.floor(roll() * 400); await sleep(1500); state.slow = 0; },
    () => { state.sessions.clear(); },
    () => { const n = pick(state.networks); if (n) mock.addMember(n, { on: true, claimedName: pick(["tablet", "<b>x</b>", "", "\u202eabc"]), claimedSystem: "Linux" }); },
    () => { const n = pick(state.networks), m = n && pick(n.members); if (m) { m.name = `renamed ${Math.floor(roll() * 1000)}`; n.revision++; } },
    () => { const n = pick(state.networks); if (n) { n.description = `Changed by somebody else, ${Math.floor(roll() * 1000)}`; n.revision++; } },
    () => { for (const n of state.networks) for (const m of n.members) if (roll() < 0.3) m.on = !m.on; },
  ];
  while (!over()) {
    await sleep(400 + roll() * 1600);
    await pick(some)();
    // Whoever plays it has to get in again, whatever became of the user or of too many wrong passwords.
    state.users.set(who.user, accounts.get(who.user));
    state.tries.clear();
  }
}

/** What the page asked for although it has to know better. All else that is refused is an answer to what somebody typed.
 * A browser asks for the icon by itself, and the example has none. */
const offends = r => r.what !== "GET /favicon.ico" && (r.status === 500 || r.status === 405 || /no such path|unknown field|has the wrong type|the body is not|no such file/.test(r.why) || (r.role === "viewer" && r.why.startsWith("viewers cannot")));

async function serveDemo() {
  const page = readFileSync(join(ROOT, "web/demo/index.html"));
  const server = createServer((q, r) => { r.writeHead(200, { "Content-Type": q.url === "/" ? "text/html; charset=utf-8" : "image/x-icon" }); r.end(q.url === "/" ? page : ""); });
  await new Promise(done => server.listen(0, "127.0.0.1", done));
  return { url: `http://127.0.0.1:${server.address().port}`, close: () => { server.closeAllConnections(); server.close(); } };
}

const children = new Set();
process.on("exit", () => { for (const c of children) c.kill(); });
for (const s of ["SIGINT", "SIGTERM"]) process.on(s, () => process.exit(1));
function run(args) {
  const child = spawn(process.execPath, [BOMBADIL, ...args], { cwd: HERE, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, CHROME: browserPath(), NO_COLOR: "1" } });
  children.add(child);
  let said = "";
  for (const s of [child.stdout, child.stderr]) s.on("data", d => { said += d; });
  return new Promise((done, no) => { child.on("error", no); child.on("close", code => { children.delete(child); done({ code, said }); }); });
}

async function explore(name) {
  const who = WHO[name], bad = [], trace = join(OUT, `${name}.trace`), cookies = [];
  let over = false, troubles, mock, changes = 0;
  if (who.user) {
    mock = await startMock({ quick: true, hasty: true, ui: who.ui, access: who.access, refused: r => { if (offends(r)) bad.push(`${r.what} was refused with ${r.status}: ${r.why}`); } });
    mock.state.users.set("ada", { password: PASSWORD, role: "networks", networks: [mock.state.networks[0].id] });
    const session = "5".repeat(64);
    mock.state.sessions.set(session, who.user);
    cookies.push("--cookie", `vein_session=${session}`, "--cookie", `explore_user=${who.user}`);
    troubles = trouble(mock, who, dice(SEED), () => over);
  } else mock = await serveDemo();
  const [width, height] = who.size, url = `${mock.url}/${who.spec !== "console.ts" ? "" : who.at ? `console/hosted${who.at.replace("ID", mock.state.networks[0].id)}` : "console/"}`;
  const shell = /headless[-_]shell/.test(browserPath()) ? ["--chrome-variant", "headless-shell"] : [];
  const { code, said } = await run(["browser", "test", "--headless", ...shell, "--exit-on-violation", "--time-limit", `${SECONDS}s`, "--width", width, "--height", height,
    "--output-path", trace, "--output-path-overwrite", ...cookies, url, join(HERE, who.spec)].map(String));
  over = true;
  await troubles;
  if (mock.state) changes = mock.state.changes.filter(c => c.from === "user" && c.at > began).length;
  await mock.close();
  // A line for each state with the address of the page. As JSON it would have all of each state, which is too much after some minutes.
  const states = code === 1 ? [] : [...(await run(["trace", trace])).said.matchAll(/^ +url: "(.*)"$/gm)].map(m => new URL(m[1]).pathname);
  const views = new Set(states.map(path => path.replace(/[0-9a-z]{20}/, "ID")));
  const line = `${name}: ${states.length} states, ${views.size} views, ${changes} changes`;
  if (code === 2) bad.push(`what always has to hold did not:\n${said.split("\n").filter(l => l.trim()).slice(-45).join("\n")}`);
  else if (code !== 0) bad.push(`Bombadil ended with ${code}:\n${said.slice(-3000)}`);
  else if (!states.length) bad.push("its trace has no states, so nobody knows what it did");
  else if (SECONDS >= 40 && who.spec === "console.ts" && views.size < 2 && !changes) bad.push(`it never left ${[...views].join()}, and changed nothing there`);
  return { name, line, bad, trace, views, changes };
}

const began = Date.now();
const { positionals } = parseArgs({ allowPositionals: true }), names = positionals.length ? positionals : Object.keys(WHO);
for (const n of names) if (!Object.hasOwn(WHO, n)) { console.error(`there is no ${n}: take ${Object.keys(WHO).join(", ")}`); process.exit(2); }
mkdirSync(OUT, { recursive: true });
console.log(`SEED=${SEED}`);
// Each wants about half a processor.
const left = [...names], results = [];
await Promise.all(Array.from({ length: Math.min(names.length, availableParallelism()) }, async () => {
  while (left.length) { const r = await explore(left.shift()); results.push(r); console.log(`${r.bad.length ? "FAIL" : "  ok"}  ${r.line}${[...new Set(r.bad)].map(b => `\n  ${b}`).join("")}`); }
}));
const failed = results.filter(r => r.bad.length);
// Runs that stay at the door have tested nothing, and would pass. One alone may change little by chance, but not all of them: together they usually change more than twenty things.
const seen = new Set(results.flatMap(r => [...r.views])), changed = results.reduce((n, r) => n + r.changes, 0);
if (!failed.length && !positionals.length && SECONDS >= 40 && (seen.size < 8 || changed < 5)) {
  console.log(`FAIL  they got to see and to change too little: ${changed} changes in ${[...seen].join(" ")}`);
  process.exit(1);
}
// What went well is of no more use.
for (const r of results) if (!r.bad.length) rmSync(r.trace, { force: true });
if (failed.length) console.log(`\nTo see what happened: cd web/bombadil && pnpm bombadil browser inspect ../../out/bombadil/${failed[0].name}.trace`);
process.exit(failed.length ? 1 : 0);
