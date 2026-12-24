import assert from "node:assert/strict";
import test from "node:test";
import { growTree } from "../src/scripts/grow.ts";

const plan = {
  w: 1440, h: 900, seed: 21, root: { x: 1030, y: 940 }, thick: 17, count: 5200, trunk: [{ x: 1024, y: 690 }, { x: 1047, y: 430 }, { x: 1012, y: 200 }],
  ends: [{ x: 134, y: 733 }, { x: 623, y: 733 }, { x: 1312, y: 739 }, { x: 1279, y: 156 }], keep: [{ x: -99, y: 90, w: 940, h: 320 }, { x: -99, y: 440, w: 620, h: 190 }],
  dense: (x, y) => .1 + .9 * Math.exp(-(((x - 1000) / 390) ** 2 + ((y - 450) / 360) ** 2)),
};
/** The first screen at two sizes, as the page measures it: 1440 by 900, and 1280 by 720. */
const screens = [
  { ...plan, roof: 688, keep: [{ x: 56, y: 100, w: 780, h: 320 }, { x: 56, y: 440, w: 430, h: 224 }] },
  { ...plan, w: 1280, h: 720, root: { x: 915, y: 760 }, trunk: [{ x: 910, y: 550 }, { x: 930, y: 345 }, { x: 900, y: 160 }], ends: [{ x: 125, y: 580 }, { x: 562, y: 580 }, { x: 1160, y: 585 }, { x: 1112, y: 180 }], roof: 550, keep: [{ x: 51, y: 88, w: 640, h: 262 }, { x: 51, y: 364, w: 496, h: 162 }] },
];
const t0 = performance.now(), tree = growTree(plan), took = performance.now() - t0;
test("a vessel reaches every machine", () => plan.ends.forEach((e, m) => {
  assert.ok(tree.reach[m] > 100);
  assert.ok(tree.pieces.some(p => p.routes >> m & 1 && Math.hypot(p.b.x - e.x, p.b.y - e.y) < 6), `machine ${m}`);
}));
test("no capillary goes through the words", () => assert.equal(tree.pieces.filter(p => !p.routes && plan.keep.some(b => p.b.x > b.x + 4 && p.b.x < b.x + b.w - 4 && p.b.y > b.y + 4 && p.b.y < b.y + b.h - 4)).length, 0));
test("no artery goes through them either", () => screens.forEach(p => assert.deepEqual(growTree(p).pieces.filter(q => q.routes && p.keep.some(b => q.b.x > b.x && q.b.x < b.x + b.w && q.b.y - q.rb > b.y && q.b.y - q.rb < b.y + b.h)).map(q => q.b), [])));
test("the same seed grows the same tree, and quickly", () => { assert.deepEqual(growTree(plan).pieces.length, tree.pieces.length); assert.ok(tree.pieces.length > 4000); assert.ok(took < 1500, `${took} ms`); console.log(`${tree.pieces.length} pieces, ${Math.round(took)} ms`); });
