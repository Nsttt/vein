// A vessel that was cut: red below the cut, and drained above it.
import { BELOW, growTree, growVessel } from "./grow";
import { Resin } from "./resin";
export function startLost(canvas: HTMLCanvasElement) {
  const resin = Resin.on(canvas);
  if (!resin) return;
  let width = 0;
  const draw = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight, small = w < 800, root = { x: w * (small ? .6 : .76), y: h + BELOW }, keep = [...document.querySelectorAll("[data-keep]")].map(el => { const a = el.getBoundingClientRect(), o = canvas.getBoundingClientRect(); return { x: -99, y: a.top - o.top - 20, w: a.right - o.left + 130, h: a.height + 40 }; });
    const cut = h * (small ? .16 : .2) + BELOW, thick = small ? 9 : 17, top = small ? h * .45 : h * .3;
    const tree = growTree({ w, h, seed: 5, root, ends: [], thick, count: small ? 1100 : 3600, trunk: [{ x: root.x - 8, y: h - (h - top) * .4 }, { x: root.x + 14, y: top }], keep, dense: (x, y) => Math.exp(-(((x - root.x) / (w * (small ? .4 : .2))) ** 2 + ((y - h * .45) / (h * .4)) ** 2)) });
    const above = tree.pieces.filter(p => p.da > cut + thick * 2.4), stump = growVessel(root, { x: root.x - 4, y: h + BELOW - cut }, { x: 0, y: 0 }, 1, thick * 1.02);
    resin.load([...above, ...stump.pieces], w, h);
    resin.draw({ grown: [1e5, 1e5], empty: [1, 0], pulses: [] });
    width = w;
  };
  document.fonts.ready.then(() => { draw(); new ResizeObserver(() => { if (canvas.clientWidth !== width) draw(); }).observe(canvas); });
}
