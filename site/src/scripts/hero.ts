// Ties the real engine to the tree: a packet that the engine sends is a pulse in a vessel, and a direct path is a new vessel.
import { Engine, HEART, NAT, type State } from "./engine";
import { BELOW, growTree, growVessel, type Box, type Piece, type Point, type Tree } from "./grow";
import { Resin, type Look } from "./resin";

const MACHINES = [["Home PC", NAT.port, 20], ["Office PC", NAT.address, 14], ["Server", NAT.open, 8], ["Laptop", NAT.symmetric, 35]] as const;
/** The pairs that have a place for a vessel of their own. The laptop on its hotspot and the home PC never find a direct path. */
const PAIRS = [[0, 1], [1, 2], [2, 3]] as const;
const TALK = [[0, 1], [3, 0], [2, 3], [1, 2], [0, 3], [1, 0], [3, 2], [2, 1]] as const;
/** Seconds of the simulation for each second of the page: slow while a packet is under way. */
const SLOW = .07, MIDDLING = .3, FAST = 1.2;

export async function startHero(hero: HTMLElement) {
  const canvas = hero.querySelector("canvas")!, said = hero.querySelector<HTMLElement>("[data-said]")!, power = hero.querySelector<HTMLButtonElement>("[data-power]")!, pause = hero.querySelector<HTMLButtonElement>("[data-pause]")!;
  const seats = [...hero.querySelectorAll<HTMLButtonElement>("[data-seat]")], still = matchMedia("(prefers-reduced-motion: reduce)");
  const resin = Resin.on(canvas);
  // Without WebGL 2 there is no tree and nothing to press in it. The engine runs all the same, for the packet below.
  if (!resin) hero.dataset.plain = "";

  let tree: Tree = { pieces: [], reach: PAIRS.map(() => 0).concat(0), longest: 0 }, lengths: number[] = [], width = 0;
  const look: Look = { grown: [0, 0, 0, 0], empty: [0, 0, 0, 0], pulses: [] }, open = [false, false, false];
  const box = (el: Element, pad = 0): Box => { const a = el.getBoundingClientRect(), o = hero.getBoundingClientRect(); return { x: a.left - o.left - pad, y: a.top - o.top - pad, w: a.width + 2 * pad, h: a.height + 2 * pad }; };

  function plant() {
    if (!resin) return;
    const w = hero.clientWidth, h = hero.clientHeight, small = w < 992, seat = seats.map(s => box(s.querySelector("svg")!));
    const root = { x: w * (small ? .5 : .715), y: h + BELOW }, top = small ? box(said).y + box(said).h : 0, tall = h - top;
    const middle = (b: Box): Point => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });
    const ends = seat.map(b => { const m = middle(b); return m.y > h - tall * .45 ? { x: m.x, y: b.y + Math.min(16, b.h * .2) } : { x: m.x > root.x ? b.x + b.w * .1 : b.x + b.w * .9, y: b.y + b.h * .78 }; });
    const cx = small ? w * .5 : w * .7, cy = top + tall * (small ? .55 : .5);
    tree = growTree({
      w, h, seed: 21, root, ends, roof: small ? 0 : box(hero.querySelector(".say")!).y + box(hero.querySelector(".say")!).h + 24, thick: small ? 9 : 17, count: small ? 1900 : 5200,
      trunk: [{ x: root.x - w * .004, y: h - tall * .24 }, { x: root.x + w * .012, y: h - tall * .52 }, { x: root.x - w * .012, y: h - tall * .78 }],
      // Words at the left edge keep the margin beside them clear too.
      keep: [...document.querySelectorAll("[data-keep]")].map(el => box(el, 16)).map(b => b.x < 70 && b.w > w * .2 ? { ...b, x: -99, w: b.x + b.w + 99 } : b),
      dense: (x, y) => .1 + .9 * Math.exp(-(((x - cx) / (w * (small ? .42 : .27))) ** 2 + ((y - cy) / (tall * .4)) ** 2)),
    });
    const pieces: Piece[] = [...tree.pieces];
    lengths = PAIRS.map(([a, b], i) => {
      const p = seat[a], q = seat[b], flat = Math.abs(middle(q).x - middle(p).x) > Math.abs(middle(q).y - middle(p).y), right = middle(q).x > middle(p).x;
      const from = flat ? { x: right ? p.x + p.w - 16 : p.x + 16, y: p.y + p.h * .8 } : { x: middle(p).x + p.w * .3, y: p.y + 4 }, to = flat ? { x: right ? q.x + 12 : q.x + q.w - 12, y: q.y + q.h * .8 } : { x: middle(q).x + q.w * .3, y: q.y + q.h - 4 };
      const v = growVessel(from, to, flat ? { x: 0, y: small ? 22 : 40 } : { x: small ? 18 : 46, y: 0 }, i + 1, small ? 3.6 : 5.5);
      pieces.push(...v.pieces);
      return v.length;
    });
    resin.load(pieces, w, h);
    width = w;
  }
  await document.fonts.ready;
  plant();

  // Seconds since the page began, for what grows.
  let grownAt = still.matches ? -1e6 : performance.now(), running = true, seen = true, before = -1, next = 0, clockLeft = 0, turn = 0, wait = still.matches ? 0 : 1300, heartOn = true;
  let engine: Engine | null = null, state: State | null = null;
  const seatOf = (h: number) => h - 2, flights: { vessel: number; route: number; from: number; to: number; sent: number; lands: number; shown: number }[] = [];
  const draw = () => resin?.draw(look);
  const say = (words: string) => { if (said.textContent !== words) said.textContent = words; };
  // The line on the page changes by itself all the time. A screen reader only hears what the visitor asked for.
  const heard = hero.querySelector<HTMLElement>("[data-heard]")!, answer = (words: string) => { say(words); heard.textContent = words; };
  let waiting = 0;
  const ms = (us: number) => `${Math.round(us / 1000)} ms`;

  function ping(a: number, b: number, asked = false) {
    if (!engine) return;
    const id = engine.ping(a + 2, b + 2);
    if (asked) waiting = id;
    if (asked) answer(`${MACHINES[a][0]} is calling ${MACHINES[b][0]}.`);
  }
  function listen() {
    const news = engine!.news();
    state = engine!.state();
    for (const [, from, to, sent, lands, , kind, relayed, lost] of news.hops) {
      if (from === 1 || to === 1 || lost || kind !== 0x20 && kind < 0x80) continue;
      if (from === HEART || to === HEART) {
        if (!relayed) continue;
        const m = seatOf(from === HEART ? to : from), far = tree.reach[m];
        flights.push({ vessel: 0, route: m, from: from === HEART ? 0 : far, to: from === HEART ? far : 0, sent, lands, shown: 0 });
      } else {
        const a = seatOf(from), b = seatOf(to), i = PAIRS.findIndex(([p, q]) => p === a && q === b || p === b && q === a);
        if (i >= 0 && open[i]) flights.push({ vessel: i + 1, route: -1, from: PAIRS[i][0] === a ? 0 : lengths[i], to: PAIRS[i][0] === a ? lengths[i] : 0, sent, lands, shown: 0 });
      }
    }
    PAIRS.forEach(([a, b], i) => {
      const now = state!.hosts.find(h => h.i === a + 2)?.peers.some(p => p.h === b + 2 && p.path === "direct") ?? false;
      if (now && !open[i]) say(`${MACHINES[a][0]} and ${MACHINES[b][0]} found a direct path. The heart steps aside.`);
      open[i] = now;
    });
    for (const p of news.pings) {
      const a = MACHINES[seatOf(p.from)]?.[0], b = MACHINES[seatOf(p.to)]?.[0];
      if (!a || !b) continue;
      (p.id === waiting ? answer : say)(p.end === "answered" ? `${a} reached ${b} ${p.direct ? "directly" : "through the heart"} in ${ms(p.rtt)}.` : `${a} cannot reach ${b} ${heartOn ? "yet" : "without the heart. They have no direct path"}.`);
    }
    if (news.sample) window.dispatchEvent(new CustomEvent("vein-sample", { detail: { sample: news.sample, names: Object.fromEntries(state.hosts.map(h => [h.i, h.name])) } }));
  }

  const near = (a: number, b: number, k: number) => Math.abs(b - a) < .5 ? b : a + (b - a) * k;
  function frame(now: number) {
    if (!running || !seen) return;
    next = requestAnimationFrame(frame);
    // The first frame after a rest has nothing to measure from.
    const dt = before < 0 ? 0 : Math.max(0, Math.min(50, now - before)) / 1000;
    before = now;
    const age = Math.max(0, (now - grownAt) / 2600);
    look.grown[0] = still.matches ? 1e5 : (tree.longest + 160) * (1 - 2 ** (-7 * Math.min(1, age))) / (1 - 2 ** -7);
    look.empty[0] = near(look.empty[0] * 1000, heartOn ? 0 : 1000, 1 - .02 ** dt) / 1000;
    open.forEach((on, i) => { look.grown[i + 1] = near(look.grown[i + 1], on ? lengths[i] + 170 : 0, still.matches ? 1 : 1 - .06 ** dt); });
    look.pulses = [];
    if (engine && state) {
      clockLeft = engine.step(dt * 1e6 * (flights.length ? SLOW : clockLeft ? MIDDLING : FAST));
      wait -= dt * 1000;
      if (!clockLeft && wait <= 0) { const [a, b] = TALK[turn++ % TALK.length]; ping(a, b); wait = 1100; }
      listen();
      for (let i = flights.length - 1; i >= 0; i--) {
        const f = flights[i], t = (state.t - f.sent) / Math.max(1, f.lands - f.sent);
        if (t >= 1 || f.vessel && !open[f.vessel - 1]) { flights.splice(i, 1); continue; }
        if (t >= 0 && !still.matches) look.pulses.push({ vessel: f.vessel, route: f.route, at: f.from + (f.to - f.from) * t });
      }
    }
    draw();
  }
  const go = () => { if (!resin) return; cancelAnimationFrame(next); before = -1; next = requestAnimationFrame(frame); };

  new ResizeObserver(() => { if (Math.abs(hero.clientWidth - width) > 1) { plant(); grownAt = -1e6; if (!running || !seen) draw(); } }).observe(hero);
  new IntersectionObserver(([e]) => { const was = seen; seen = e.isIntersecting; if (seen && !was && running) go(); }).observe(hero);
  pause.onclick = () => { running = !running; pause.textContent = running ? "Pause" : "Play"; if (running) go(); };
  go();

  engine = await Engine.load("/vein.wasm");
  const made = MACHINES.map(m => engine!.add(...m));
  engine.step(400_000);
  for (const h of made) { engine.join(h); engine.step(150_000); }
  engine.skip(3);
  engine.news();
  state = engine.state();
  power.disabled = false;
  window.dispatchEvent(new Event("vein-ready"));
  power.onclick = () => {
    heartOn = !heartOn;
    engine!.power(HEART, heartOn);
    power.textContent = heartOn ? "Stop the heart" : "Start the heart";
    answer(heartOn ? "The heart beats again. Everybody can reach everybody." : "The heart has stopped. Whoever has a direct path keeps talking.");
    wait = 2200;
  };
  seats.forEach((s, i) => { s.disabled = false; let k = 0; s.onclick = () => { const others = [0, 1, 2, 3].filter(x => x !== i); ping(i, others[k++ % 3], true); wait = 2500; if (!running) pause.click(); }; });
  // The tree rests while nobody sees it, so this packet makes its way at once.
  window.addEventListener("vein-send", () => { if (heartOn) { ping(0, 3); engine!.skip(.8); listen(); } });
}
