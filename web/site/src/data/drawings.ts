// The drawings of the home page: outlined machines, and vessels between them. All of it is made while the site is built, so a page without scripts has them too.
import { dice } from "../scripts/grow";

type Point = readonly [number, number];
/** A cubic curve: where it starts, its two handles, and where it ends. */
export type Curve = readonly [Point, Point, Point, Point];

const OUTLINES = {
  pc: { d: '<path d="M4 4h120v70H4z"/><path d="M50 74l-4 16h36l-4-16M34 90h60"/>', w: 128, h: 94 },
  server: { d: '<path d="M4 6h112v34H4zM4 48h112v34H4z"/><path d="M18 23h42M18 65h42"/><circle cx="100" cy="23" r="4"/><circle cx="100" cy="65" r="4"/>', w: 120, h: 88 },
  laptop: { d: '<path d="M22 4h84v56H22zM4 78l18-18h84l18 18v8H4z"/>', w: 128, h: 90 },
  phone: { d: '<path d="M14 4h36a8 8 0 0 1 8 8v82a8 8 0 0 1-8 8H14a8 8 0 0 1-8-8V12a8 8 0 0 1 8-8z"/><path d="M26 90h12"/>', w: 64, h: 106 },
  globe: { d: '<circle cx="50" cy="50" r="46"/><path d="M4 50h92M50 4c-34 28-34 64 0 92M50 4c34 28 34 64 0 92"/>', w: 100, h: 100 },
  house: { d: '<path d="M4 78L90 6l86 72v112H4z"/>', w: 180, h: 194 },
} as const;

/** A machine with its top left corner at `x`, `y`, and its name below it. `id` is for a script that changes it. */
export function machine(kind: keyof typeof OUTLINES, x: number, y: number, size: number, name = "", id = "") {
  const { d, w, h } = OUTLINES[kind];
  return `<g${id && ` data-machine="${id}"`}><g class="machine" style="stroke-width:${(7 / size).toFixed(2)}" transform="translate(${x} ${y}) scale(${size})">${d}</g>${name && label(name, x + w * size / 2, y + h * size + 26)}</g>`;
}
export const label = (words: string, x: number, y: number) => `<text x="${x}" y="${y}" font-size="21">${words}</text>`;
/** What stands on a screen, in the letters for machines. */
export const typed = (words: string, x: number, y: number, more = "") => `<text class="typed ${more}" x="${x}" y="${y}" font-size="18">${words}</text>`;

const at = ([a, b, c, d]: Curve, t: number): Point => {
  const u = 1 - t, mix = (i: 0 | 1) => u * u * u * a[i] + 3 * u * u * t * b[i] + 3 * u * t * t * c[i] + t * t * t * d[i];
  return [mix(0), mix(1)];
};
/** A vessel with `twigs` capillaries, on both sides or on one (1 is to the right of its way). `state` is bone for one without blood. */
export function vessel(curve: Curve, thick: number, { twigs = 0, side = 0, state = "", id = "", seed = 7 } = {}) {
  const [a, b, c, e] = curve, d = `M${a}C${b} ${c} ${e}`, r = dice(seed), n = (x: number) => x.toFixed(1);
  let small = "";
  for (let i = 0; i < twigs; i++) {
    const t = .1 + .8 * (i + r() * .7) / twigs, from = at(curve, t), next = at(curve, t + .01), s = side || (i % 2 ? 1 : -1);
    let [x, y] = from, way = Math.atan2(next[1] - y, next[0] - x) + s * (.8 + r() * .5), path = `M${n(x)} ${n(y)}`, forks = "";
    for (let step = 0, steps = 5 + Math.floor(r() * 6); step < steps; step++) {
      way += (r() - .5) * .6; x += Math.cos(way) * 10; y += Math.sin(way) * 10; path += `L${n(x)} ${n(y)}`;
      if (step && r() < .45) { const off = way + s * (r() < .5 ? .9 : -.9), far = 9 + r() * 16; forks += `M${n(x)} ${n(y)}l${n(Math.cos(off) * far)} ${n(Math.sin(off) * far)}`; }
    }
    small += `<path class="twig" stroke-width="${n(2 + thick * .07)}" d="${path}"/>${forks && `<path class="twig" stroke-width="1.8" d="${forks}"/>`}`;
  }
  const line = (name: string, w: number, dx = 0, dy = 0) => `<path class="${name}" d="${d}" stroke-width="${n(w)}"${dx || dy ? ` transform="translate(${n(dx)} ${n(dy)})"` : ""}/>`;
  return `<g class="vessel ${state}"${id && ` data-vessel="${id}"`}>${small}${line("shade", thick, 5, 7)}${line("blood", thick)}${line("dots", thick * .4, thick * .1, thick * .24)}${line("gloss", Math.max(1.4, thick * .14), -thick * .05, -thick * .22)}<path class="pulse" pathLength="100" d="${d}" stroke-width="${n(thick * 1.3)}"/></g>`;
}

const LAPTOP = machine("laptop", 200, 20, 1.9);
/** One for each of the uses, 640 by 600. */
export const SCENES = {
  agents: [[[300, 185], [290, 290], [130, 270], [112, 385]], [[322, 185], [330, 260], [312, 310], [320, 385]], [[344, 185], [354, 290], [510, 270], [528, 385]]]
      .map((c, i) => vessel(c as unknown as Curve, 14, { twigs: 6, seed: 5 + i, state: "runs" })).join("")
    + LAPTOP + typed("3 agents", 270, 72) + typed("working", 270, 100, "lit")
    + machine("server", 40, 385, 1.2, "api") + machine("server", 248, 385, 1.2, "web") + machine("server", 456, 385, 1.2, "tests"),
  ade: vessel([[215, 235], [215, 340], [250, 390], [345, 420]], 17, { twigs: 7, seed: 12, state: "runs" }) + vessel([[520, 215], [520, 270], [470, 300], [465, 345]], 11, { twigs: 3, seed: 4, state: "runs" })
    // The window of an ADE: its list at the left, and the work beside it.
    + machine("laptop", 60, 50, 2.1) + '<path class="thin" d="M152 61v112M118 82h22M118 102h22M118 122h22M168 86h88M168 110h64M168 134h78"/>'
    + machine("phone", 478, 40, 1.35) + '<path class="thin" d="M500 74h42M500 96h30M500 118h38"/>'
    + machine("server", 345, 345, 2, "Your server") + label("T3 Code, Orca, …", 194, 34),
  homelab: vessel([[150, 205], [140, 310], [170, 375], [262, 398]], 17, { twigs: 7, seed: 9, state: "runs" })
    + machine("laptop", 40, 40, 1.75) + label("On the road", 150, 28) + machine("house", 258, 180, 1.95)
    + machine("server", 300, 350, 1.15, "NAS") + machine("pc", 460, 350, 1.05, "VMs"),
  share: vessel([[150, 205], [150, 330], [190, 400], [262, 420]], 17, { twigs: 7, seed: 15, state: "runs" })
    // Grey is where no blood runs: the internet has no way to it.
    + vessel([[505, 205], [505, 260], [500, 280], [494, 300]], 14, { state: "bone" }) + '<path class="cut" d="M470 318l44 22M470 340l44-22"/>'
    + machine("laptop", 40, 40, 1.75) + label("Your network", 150, 28) + machine("globe", 424, 40, 1.6) + label("The internet", 504, 28)
    + machine("server", 262, 360, 2, "Your service"),
};

/** What takes part when two machines talk: a wide drawing, and a tall one for phones. `src/scripts/fails.ts` changes both by the names in `id`. */
export const STAGES = {
  wide: { box: "0 0 1180 500", number: [590, 232, 80], art:
    vessel([[200, 190], [260, 90], [380, 62], [520, 60]], 11, { twigs: 8, id: "detour", state: "bone", seed: 31 }) + vessel([[985, 190], [920, 90], [800, 62], [660, 60]], 11, { twigs: 8, id: "detour", state: "bone", seed: 32 })
    + vessel([[222, 262], [420, 306], [760, 306], [962, 262]], 19, { twigs: 11, side: 1, id: "direct", seed: 33 })
    + vessel([[190, 330], [260, 410], [380, 428], [520, 428]], 7, { twigs: 3, id: "list", seed: 34 }) + vessel([[990, 330], [920, 410], [800, 428], [660, 428]], 7, { twigs: 3, id: "list", seed: 35 })
    + machine("server", 524, 10, 1.1, "Meeting point") + machine("pc", 16, 166, 1.65, "Home PC") + machine("laptop", 950, 172, 1.65, "Laptop", "laptop") + machine("server", 524, 374, 1.1, "Your server", "server") },
  tall: { box: "0 0 354 560", number: [177, 246, 54], art:
    vessel([[62, 250], [62, 180], [110, 90], [150, 70]], 7, { twigs: 3, id: "detour", state: "bone", seed: 31 }) + vessel([[292, 250], [292, 180], [250, 90], [205, 70]], 7, { twigs: 3, id: "detour", state: "bone", seed: 32 })
    + vessel([[100, 300], [150, 316], [200, 316], [252, 300]], 12, { twigs: 5, side: 1, id: "direct", seed: 33 })
    + vessel([[66, 356], [70, 420], [110, 470], [146, 480]], 5, { id: "list" }) + vessel([[290, 356], [286, 420], [246, 470], [208, 480]], 5, { id: "list" })
    + machine("server", 130, 20, .8, "Meeting point") + machine("pc", 8, 254, .85, "Home PC") + machine("laptop", 240, 256, .85, "Laptop", "laptop") + machine("server", 130, 440, .8, "Your server", "server") },
};
