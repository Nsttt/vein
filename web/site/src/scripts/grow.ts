// Grows a vascular tree around the words of a page. No DOM in here: boxes and points go in, vessels come out.
export interface Point { x: number; y: number }
export interface Box { x: number; y: number; w: number; h: number }
/** A piece of vessel from `a` to `b`. `da` and `db` are the way along the vessel from its start, `routes` a bit for each machine behind it. */
export interface Piece { a: Point; b: Point; ra: number; rb: number; da: number; db: number; vessel: number; routes: number; lift: number }
export interface Tree { pieces: Piece[]; reach: number[]; longest: number }

interface Node extends Point { up: number; kids: number; d: number; routes: number; main: boolean }
export interface Plan {
  w: number; h: number; seed: number; root: Point;
  /** Where the trunk goes, from the root on. */
  trunk: Point[];
  /** Where a vessel has to arrive, one for each machine. */
  ends: Point[];
  /** No vessel enters these. */
  keep: Box[];
  /** How likely a capillary is at a place, 0 to 1. */
  dense(x: number, y: number): number;
  count: number; thick: number;
  /** Arteries that arch over to a machine stay below this height, where the words end. */
  roof?: number;
}

const STEP = 5;
/** The root is this far below the edge, so that nobody sees how it ends. */
export const BELOW = 40;
export function dice(a: number) {
  return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
const inside = (p: Point, b: Box) => p.x > b.x && p.x < b.x + b.w && p.y > b.y && p.y < b.y + b.h;
const bezier = (p: Point, q: Point, r: Point, s: Point, t: number): Point => {
  const u = 1 - t, a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t;
  return { x: a * p.x + b * q.x + c * r.x + d * s.x, y: a * p.y + b * q.y + c * r.y + d * s.y };
};
/** Points a step apart along a curve, with a slow wander that is nothing at both ends. */
function trace(curve: (t: number) => Point, wander: number, phase: number): Point[] {
  const fine = Array.from({ length: 201 }, (_, i) => curve(i / 200)), out = [fine[0]];
  let left = STEP;
  for (let i = 1; i < fine.length; i++) {
    const l = Math.hypot(fine[i].x - fine[i - 1].x, fine[i].y - fine[i - 1].y);
    left -= l;
    if (left <= 0 || i === 200) { out.push(fine[i]); left += STEP; }
  }
  const n = out.length - 1;
  return out.map((p, i) => {
    const q = out[Math.min(n, i + 1)], o = out[Math.max(0, i - 1)], l = Math.hypot(q.x - o.x, q.y - o.y) || 1;
    const off = wander * Math.sin(Math.PI * i / n) * (Math.sin(i * .09 + phase) + .5 * Math.sin(i * .21 + phase * 2.3));
    return { x: p.x - (q.y - o.y) / l * off, y: p.y + (q.x - o.x) / l * off };
  });
}

export function growTree(plan: Plan): Tree {
  const r = dice(plan.seed), nodes: Node[] = [];
  const add = (p: Point, up: number, main = false) => {
    nodes.push({ x: p.x, y: p.y, up, kids: 0, d: up < 0 ? 0 : nodes[up].d + Math.hypot(p.x - nodes[up].x, p.y - nodes[up].y), routes: 0, main });
    if (up >= 0) nodes[up].kids++;
    return nodes.length - 1;
  };
  const follow = (points: Point[], from: number) => { for (const p of points.slice(1)) from = add(p, from, true); return from; };

  // The trunk and one artery to each machine come first. All else grows out of them.
  let at = add(plan.root, -1, true);
  const trunk = plan.trunk;
  trunk.forEach((p, i) => {
    const from = i ? trunk[i - 1] : plan.root, before = i > 1 ? trunk[i - 2] : i ? plan.root : { x: from.x, y: from.y + 60 }, after = trunk[i + 1] ?? { x: 2 * p.x - from.x, y: 2 * p.y - from.y };
    at = follow(trace(t => bezier(from, { x: from.x + (p.x - before.x) / 5, y: from.y + (p.y - before.y) / 5 }, { x: p.x - (after.x - from.x) / 5, y: p.y - (after.y - from.y) / 5 }, p, t), 3, i + 1), at);
  });
  const stem = nodes.length, reach: number[] = [], top = trunk[trunk.length - 1].y;
  plan.ends.forEach((end, m) => {
    // An artery leaves the trunk below its machine and climbs, as a branch does.
    const far = Math.abs(end.x - plan.root.x), leave = Math.max(top + 40, Math.min(plan.root.y - 34 - m * 13, end.y + 60 + far * .28));
    let from = 0;
    for (let i = 0; i < stem; i++) if (Math.abs(nodes[i].y - leave) < Math.abs(nodes[from].y - leave)) from = i;
    const p = nodes[from], over = end.y > p.y - 220, dx = end.x - p.x;
    const q = { x: p.x + dx * (over ? .22 : .3), y: p.y - (over ? 50 + far * .3 : 70) }, s = over ? { x: end.x - dx * (far > 500 ? .3 : .16), y: Math.max(end.y - 46 - far * .1, Math.min(plan.roof ?? 0, end.y - 20)) } : { x: end.x - dx * .3, y: end.y + 14 };
    const last = follow(trace(t => bezier(p, q, s, end, t), Math.min(7, far * .02), m * 1.7 + 2), from);
    reach.push(nodes[last].d);
    for (let i = last; i >= 0; i = nodes[i].up) nodes[i].routes |= 1 << m;
  });

  // Capillaries: scattered points pull the nearest vessel toward them, until each has one near. Three generations, few and far
  // first, so that small vessels branch from middling ones and not all from the trunk.
  for (const [share, pull, kill] of [[.02, 260, 62], [.13, 130, 25], [.85, 75, 9]]) {
    const cell = pull, wide = Math.ceil(plan.w / cell) + 6, spot = (x: number, y: number) => Math.floor(x / cell + 3) + Math.floor(y / cell + 3) * wide;
    const around = [-wide - 1, -wide, 1 - wide, -1, 0, 1, wide - 1, wide, wide + 1];
    let food: (Point & { near: number; d: number })[] = [], fresh = 0;
    const most = plan.count * share;
    for (let i = 0; food.length < most && i < most * 30; i++) {
      const p = { x: r() * (plan.w + 60) - 30, y: r() * plan.h, near: -1, d: pull * pull };
      if (r() < plan.dense(p.x, p.y) && !plan.keep.some(b => inside(p, b))) food.push(p);
    }
    for (let round = 0; round < 260 && food.length; round++) {
      // Each point remembers its nearest vessel, so a round only looks at the vessels that are new.
      const young = new Map<number, number[]>();
      for (let i = fresh; i < nodes.length; i++) { const k = spot(nodes[i].x, nodes[i].y), l = young.get(k); l ? l.push(i) : young.set(k, [i]); }
      for (const p of food) {
        const k = spot(p.x, p.y);
        for (const s of around) for (const i of young.get(k + s) ?? []) { const d = (nodes[i].x - p.x) ** 2 + (nodes[i].y - p.y) ** 2; if (d < p.d) { p.d = d; p.near = i; } }
      }
      fresh = nodes.length;
      food = food.filter(p => p.d > kill * kill);
      const want = new Map<number, Point>();
      for (const p of food) if (p.near >= 0) { const l = Math.sqrt(p.d), n = nodes[p.near], v = want.get(p.near) ?? { x: 0, y: 0 }; v.x += (p.x - n.x) / l; v.y += (p.y - n.y) / l; want.set(p.near, v); }
      for (const [i, v] of want) {
        if (nodes[i].kids > 2) continue;
        const n = nodes[i], o = n.up >= 0 ? nodes[n.up] : n, l = Math.hypot(v.x, v.y) || 1, a = Math.atan2(v.y / l + (n.y - o.y) / STEP * .9, v.x / l + (n.x - o.x) / STEP * .9) + (r() - .5) * .42;
        const p = { x: n.x + Math.cos(a) * STEP, y: n.y + Math.sin(a) * STEP };
        if (!plan.keep.some(b => inside(p, b))) add(p, i);
      }
      if (nodes.length === fresh) break;
    }
  }

  // Stubs look like thorns, so what never got long goes again. Then Murray's law: a vessel carries what its branches carry.
  const last = nodes.length, gone = new Uint8Array(last), long = new Uint16Array(last), flow = new Float64Array(last), power = 2.35, slope = 1.95;
  for (let i = last - 1; i > 0; i--) long[nodes[i].up] = Math.max(long[nodes[i].up], long[i] + 1);
  for (let i = 1; i < last; i++) { const n = nodes[i]; gone[i] = gone[n.up] || (!n.main && (n.up < stem || nodes[n.up].kids > 1) && long[i] < 5) ? 1 : 0; }
  for (let i = last - 1; i > 0; i--) if (!gone[i]) { if (!flow[i]) flow[i] = .55 ** power; flow[nodes[i].up] += flow[i]; }
  const most = flow[0] || 1, size = (i: number) => {
    const n = nodes[i], w = (flow[i] / most) ** (1 / slope) * plan.thick, flare = i < stem ? plan.thick * 2.1 * Math.exp(-n.d / (plan.thick * 3)) : 0;
    return Math.max(n.routes ? plan.thick * .22 + .6 : .55, w) + flare;
  };
  // Small vessels lose their corners.
  for (let turn = 0; turn < 2; turn++) for (let i = last - 1; i > 0; i--) { const n = nodes[i], o = nodes[n.up]; if (!n.main && !gone[i] && !o.main && o.up >= 0) { o.x = o.x * .5 + (n.x + nodes[o.up].x) * .25; o.y = o.y * .5 + (n.y + nodes[o.up].y) * .25; } }
  const pieces: Piece[] = [];
  let longest = 0;
  for (let i = 1; i < last; i++) if (!gone[i]) {
    const n = nodes[i], o = nodes[n.up];
    longest = Math.max(longest, n.d);
    // A branch starts as thick as itself, not as thick as the trunk it leaves.
    const rb = size(i), ra = Math.min(size(n.up), rb * 1.25 + .2);
    pieces.push({ a: o, b: n, ra, rb, da: o.d, db: n.d, vessel: 0, routes: n.routes, lift: 0 });
  }
  return { pieces, reach, longest };
}

/** A vessel between two machines, which hangs a little. It starts half way, so it can grow from both ends or from one. */
export function growVessel(from: Point, to: Point, sag: Point, vessel: number, thick: number): { pieces: Piece[]; length: number } {
  const points = trace(t => bezier(from, { x: from.x + (to.x - from.x) * .25 + sag.x, y: from.y + (to.y - from.y) * .25 + sag.y }, { x: from.x + (to.x - from.x) * .75 + sag.x, y: from.y + (to.y - from.y) * .75 + sag.y }, to, t), 3, vessel);
  let d = 0;
  const pieces = points.slice(1).map((b, i) => { const a = points[i], da = d; d += Math.hypot(b.x - a.x, b.y - a.y); return { a, b, ra: thick, rb: thick, da, db: d, vessel, routes: 0, lift: 60 }; });
  return { pieces, length: d };
}
