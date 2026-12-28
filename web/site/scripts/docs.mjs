// Cuts the pages of the site's docs out of README.md and docs/, which stay the only source.
// Writes .docs/docs/*.md, which Starlight makes pages of. A section or sentence that is gone stops the build,
// so a change in the repo cannot leave the site behind without a word.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import GithubSlugger from "github-slugger";

const repo = new URL("../../../", import.meta.url), target = new URL("../.docs/", import.meta.url);

/**
 * A page takes whole files or sections of them. `edit` changes sentences that only make sense inside the repo.
 * `lift` is how many levels the headings of a section go up.
 */
export const PAGES = [
  { id: "install", group: "Start", title: "Install", about: "Put Vein on Linux, macOS or Windows, and take it off again.",
    parts: [{ from: "README.md", section: "Install", bare: true, edit: [
      ["Each [release](https://github.com/Nsttt/vein/releases) has the packages, and you can [build them](#build) with one command for each system. Each package starts a\nservice", "The packages are on [Get Vein](/get/). Each one starts a service"],
    ] }] },
  { id: "first-network", group: "Start", title: "Your first network", about: "Start the container, make a network, and let your machines in.",
    parts: [{ from: "README.md", section: "Set up your first network", bare: true, lift: 1, edit: [
      ["packaging/linux/build.sh && packaging/container/build.sh      # makes the image: see Build below\ncd packaging/container\n", "# in the directory that has compose.yaml\n"],
      ["**1. Start the container** on a machine that is always on and has Docker.", "**1. Start the container** on a machine that is always on and has Docker. [Get Vein](/get/) has its `compose.yaml`, which fetches the image."],
    ] }] },
  { id: "laptop-to-server", group: "Start", title: "From your laptop to your server", about: "Reach a server by its name with SSH, and close its port 22 to the internet.", parts: [{ from: "docs/LAPTOP_TO_SERVER.md" }] },
  { id: "app", group: "Use it", title: "The app in the tray", about: "Join and leave networks from the menu bar or the tray.", parts: [{ from: "docs/APP.md" }] },
  { id: "android", group: "Use it", title: "The app for Android", about: "Take a phone or a tablet onto your networks.", parts: [{ from: "docs/ANDROID.md", edit: [
    [" [THREATS.md](THREATS.md#whoever-has-your-phone) says what is on the phone, and\nwhat protects it.", ""],
  ] }] },
  { id: "console", group: "Use it", title: "Manage your networks", about: "The container with the page: settings, users, HTTPS and copies.", parts: [{ from: "docs/CONSOLE.md", edit: [
    ["```sh\npackaging/linux/build.sh && packaging/container/build.sh\ncd packaging/container\ndocker compose up -d", "[Get Vein](/get/) has the `compose.yaml`, which fetches the image. In the directory with that file:\n\n```sh\ndocker compose up -d"],
    ["[web/example](../web/example) has a longer one that approves members.\n\n", ""],
    ["Blood's TLS is young and nobody has audited it. On the open internet, use a web server in front.", "On the open internet, use a web server in front."],
    ["To work on a page without a node, `node web/console/test/mock_console.mjs --ui DIR` plays a console with made-up data.\n\n", ""],
  ] }] },
  { id: "more", group: "Use it", title: "Routes, names and rules", about: "Reach a whole LAN, send all traffic through a member, and set rules for everybody.",
    parts: [{ from: "docs/GUIDE.md" }] },
  { id: "bridge", group: "Use it", title: "Bring a home LAN in", about: "Let printers, media servers and games at home find your machines, and be found.", parts: [{ from: "docs/BRIDGE.md" }] },
  { id: "hearts", group: "Use it", title: "Hearts and arteries", about: "The servers that introduce your machines, and the signed lists of them.", parts: [{ from: "docs/ARTERIES.md" }] },
  { id: "what-a-heart-learns", group: "Use it", title: "What a heart learns", about: "What whoever runs a heart can know about your machines, what is kept, and what it never sees.", parts: [{ from: "docs/HEARTS.md" }] },
  { id: "from-zerotier", group: "Use it", title: "Moving from ZeroTier", about: "The words, commands, files and settings side by side.", parts: [{ from: "docs/FROM_ZEROTIER.md" }] },
  { id: "commands", group: "Reference", title: "Commands and settings", about: "Every command, the files a node keeps, and vein.conf.",
    parts: [{ from: "docs/COMMANDS.md" }] },
  { id: "api", group: "Reference", title: "The local API", about: "Write a program or a page of your own.", parts: [{ from: "docs/API.md" }] },
  { id: "how-it-works", group: "Inside", title: "How it works", about: "Identity, sessions, paths, networks and the switch, and what Vein cannot do.",
    parts: [{ from: "docs/HOW_IT_WORKS.md", edit: [
      [" [THREATS.md](THREATS.md#somebody-with-a-quantum-computer) has more.", ""],
      ["iPhones, for which there is [an app that nobody can install yet](IOS.md), FreeBSD", "iPhones, FreeBSD"],
    ] }] },
  { id: "protocol", group: "Inside", title: "The protocol", about: "Every byte on the wire, for people who want to check.",
    parts: [{ from: "docs/SPEC.md", until: "7. Module contract", edit: [
      ["\n\nWhat it costs, in nanoseconds for one packet through the switches of both ends, is in [SPEED.md](SPEED.md).", ""],
      ["\n\nThe core (`core/`, package `vein`) does no I/O and has no capabilities. The caller passes in datagrams,\nframes and the time, and gets back datagrams and frames to send. The same code runs in tests, in the\nsimulator, in a browser and in the daemon (`node/`, package `veind`).", ""],
    ] }] },
  { id: "certificates", group: "Inside", title: "Certificates", about: "Why the settings of a network come in pieces, and how to add one.", parts: [{ from: "docs/CERTIFICATES.md", edit: [
    ["\n[The decision](adr/0007-each-member-gets-its-part-of-the-list.md) says why, and what else we thought of. [SPEC.md]", "\n[SPEC.md]"],
    [" [SPEED.md](SPEED.md#thousands-of-members) has what 10,000 cost with the real program.", ""],
  ] }] },
  { id: "testing", group: "Inside", title: "How it is tested", about: "The simulator, the labs, and breaking the code on purpose.",
    parts: [{ from: "docs/TESTING.md", edit: [["[what a change costs there](SPEED.md#thousands-of-members)", "what a change costs there"], [" [THREATS.md](THREATS.md#everything-that-reads-bytes-from-others) has the list.", ""], [" [SPEED.md](SPEED.md) has how fast Vein is, and where the time goes.", ""], ["\n\nAll of these tests are by the authors of Vein, and none of them is an audit. [THREATS.md](THREATS.md) says what Vein is meant to withstand, and\n[SECURITY.md](../SECURITY.md) where to report a hole.", ""]] }, { from: "docs/MUTATIONS.md", heading: "Can the tests fail?", until: "Every mutant", lift: -1, edit: [["took the network over: [THREATS.md](THREATS.md#whoever-runs-a-controller).", "took the network over."]] }] },
  { id: "try", group: "Inside", title: "Three machines in one", about: "Run a heart and two machines inside one Linux machine.", parts: [{ from: "docs/TRY.md" }] },
];

export const GROUPS = [...new Set(PAGES.map(p => p.group))];

/** Lines with whether each is inside a code block, where a # is no heading. */
function* lines(text) {
  let fence = false;
  for (const line of text.split("\n")) {
    if (/^\s*```/.test(line)) { yield [line, true]; fence = !fence; } else yield [line, fence];
  }
}
export const headings = text => [...lines(text)].flatMap(([l, code]) => { const m = !code && /^(#{1,6}) (.+)$/.exec(l); return m ? [{ depth: m[1].length, text: m[2] }] : []; });
/** The names that <a id="..."> gives to places which are no headings. */
export const marks = text => [...lines(text)].flatMap(([l, code]) => code ? [] : [...l.matchAll(/<a id="([^"]+)">/g)].map(m => m[1]));
const plain = t => t.replace(/`/g, "").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1");

export function cut(text, part) {
  const out = [];
  let taking = !part.section, depth = 0;
  for (const [line, code] of lines(text)) {
    const m = !code && /^(#{1,6}) (.+)$/.exec(line);
    if (m && part.until === m[2]) return out.join("\n").trim();
    if (m && part.section) {
      if (!taking && m[2] === part.section) { taking = true; depth = m[1].length; if (part.bare) continue; }
      else if (taking && depth && m[1].length <= depth) break;
    }
    if (m && !part.section && m[1].length === 1) { if (part.heading) out.push("# " + part.heading); continue; }
    if (taking) out.push(line);
  }
  if (part.until) throw new Error(`${part.from} has no section "${part.until}" any more`);
  if (part.section && !depth) throw new Error(`${part.from} has no section "${part.section}" any more`);
  return out.join("\n").trim();
}
function shift(text, by = 0) {
  return [...lines(text)].map(([l, code]) => !code && /^#{1,6} /.test(l) ? "#".repeat(Math.min(6, Math.max(2, /^#+/.exec(l)[0].length - by))) + l.replace(/^#+/, "") : l).join("\n");
}

function build() {
  const read = new Map(), source = file => read.get(file) ?? read.set(file, readFileSync(new URL(file, repo), "utf8")).get(file);
  const places = new Map(), pages = [];
  for (const page of PAGES) {
    const slugger = new GithubSlugger(), chunks = [];
    for (const part of page.parts) {
      let text = cut(source(part.from), part);
      for (const [was, now] of part.edit ?? []) {
        if (!text.includes(was)) throw new Error(`docs.mjs changes a sentence that ${part.from} no longer has: "${was.slice(0, 70)}"`);
        text = text.replace(was, () => now);
      }
      // Where a link into the repo has to go: by file, and by file and heading as GitHub names it.
      if (!part.section && !places.has(part.from)) places.set(part.from, `/docs/${page.id}/`);
      if (part.section) places.set(`${part.from}#${new GithubSlugger().slug(plain(part.section))}`, `/docs/${page.id}/`);
      for (const h of headings(text)) { const s = new GithubSlugger().slug(plain(h.text)); places.set(`${part.from}#${s}`, `/docs/${page.id}/#${slugger.slug(plain(h.text))}`); }
      for (const m of marks(text)) places.set(`${part.from}#${m}`, `/docs/${page.id}/#${m}`);
      chunks.push([part, shift(text, part.lift)]);
    }
    pages.push({ page, chunks });
  }
  places.set("README.md", "/docs/");
  const go = (from, href) => {
    if (/^(https?:|\/)/.test(href)) return href;
    const [file, hash] = href.split("#"), path = file ? new URL(file, new URL(from, "file:///r/")).pathname.slice(3) : from;
    const to = hash ? places.get(`${path}#${hash}`) : places.get(path);
    if (!to) throw new Error(`${from} links to ${href}, which has no page on the site`);
    return to;
  };
  /** Pictures stay where they are, and Astro takes them from there. */
  const picture = (from, src) => {
    const path = new URL(src, new URL(from, "file:///r/")).pathname.slice(3);
    if (!existsSync(new URL(path, repo))) throw new Error(`${from} shows ${src}, which is not there`);
    return `../../../../${path}`;
  };
  rmSync(target, { recursive: true, force: true });
  mkdirSync(new URL("docs/", target), { recursive: true });
  const { version, out } = JSON.parse(readFileSync(new URL("../src/data/release.json", import.meta.url), "utf8"));
  pages.forEach(({ page, chunks }) => {
    const body = chunks.map(([part, text]) => [...lines(text)].map(([l, code]) => code ? l : l.replace(/(?<!`)(!?)\[([^\]]+)\]\(([^)\s]+)\)/g, (all, shows, words, href) => shows ? `![${words}](${picture(part.from, href)})` : `[${words.replace(/^(?:docs\/)?[A-Z_]+\.md$/, () => titleOf(go(part.from, href)))}](${go(part.from, href)})`)).join("\n")).join("\n\n");
    const head = { title: page.title, description: page.about, ...(!out && page.group === "Start" && { banner: { content: `Version ${version} is on its way. The packages will be on <a href="/get/">Get Vein</a>.` } }) };
    writeFileSync(new URL(`docs/${page.id}.md`, target), `---\n${Object.entries(head).map(([k, v]) => `${k}: ${JSON.stringify(v)}`).join("\n")}\n---\n\n${body}\n`);
  });
  const list = GROUPS.map(g => `## ${g}\n\n| | |\n|---|---|\n${PAGES.filter(p => p.group === g).map(p => `| [${p.title}](/docs/${p.id}/) | ${p.about} |`).join("\n")}`).join("\n\n");
  writeFileSync(new URL("docs/index.md", target), `---\ntitle: Docs\ndescription: Install Vein, make a network, and look up what a command or a setting does.\n---\n
New here? Read [Your first network](/docs/first-network/). It has the whole way, from the container to the first ping. [From your laptop to your server](/docs/laptop-to-server/) does it for one server, up to SSH by its name. If you know ZeroTier, [Moving from ZeroTier](/docs/from-zerotier/) puts the words and commands side by side.

Three words come up everywhere. A **heart** is a server that introduces your machines to each other. A **controller** decides who is in a network. An **artery** is the signed list of your hearts.

${list}\n`);
  console.log(`docs: ${pages.length} pages`);
}
const titleOf = href => PAGES.find(p => href.startsWith(`/docs/${p.id}/`))?.title ?? "the docs";

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) build();
