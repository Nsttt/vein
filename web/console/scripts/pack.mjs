// Puts what `pnpm build` has made into node/console/page_files.blood, so that the page is part of the program. tools/page.sh runs it:
//   node scripts/pack.mjs SUM      SUM stands for the files that the page was built from
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dirname, "../../.."), built = join(import.meta.dirname, "../dist/client"), page = join(import.meta.dirname, "../page");
const fail = why => { console.error(`the page cannot be packed: ${why}`); process.exit(1); };
const once = (text, what, found) => found.length === 1 ? found[0] : fail(`${text} has ${found.length} of ${what}, and not one`);

// Names from the network become text and nothing else. The policy sees to that in a browser, and this before it gets there.
for (const f of readdirSync(page, { recursive: true }).filter(f => /\.tsx?$/.test(f))) {
  const word = /innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\(|new Function|https?:/i.exec(readFileSync(join(page, f), "utf8"));
  if (word) fail(`page/${f} has ${word[0]}`);
}

let html = readFileSync(join(built, "_shell.html"), "utf8");
// The policy of the page allows no script inside the document, so the one that starts the app goes into a file.
const inside = once("the shell", "its own scripts", [...html.matchAll(/<script(?![^>]*\ssrc=)[^>]*>([\s\S]*?)<\/script>/g)]);
html = html.replace(inside[0], () => '<script src="/console/start.js"></script>');
// It says when it was built. Whoever builds it again has to get the same bytes.
const time = once("the script", "its times", inside[1].match(/\bu:\d{13}\b/g) ?? []);
const start = inside[1].replace(time, "u:0");
if (/<style|\sstyle=|\son\w+=|javascript:/i.test(html)) fail("the shell has something that its policy forbids");

const text = (name, value) => value.includes('"###') ? fail(`${name} has "###, which would end the text early`) : `\npriv const PAGE_${name}: str = r###"${value}"###\n`;
const font = (name, file) => `\npriv const PAGE_${name}: str = "${readFileSync(join(page, file)).toString("base64")}"\n`;
const read = (dir, file) => readFileSync(join(dir, file), "utf8");
writeFileSync(join(root, "node/console/page_files.blood"), [
  `/// The files of the page, as tools/page.sh built them from web/console. Change those and run it again.\n/// sum: ${process.argv[2]}\nnamespace veind\n`,
  text("HTML", html), text("START", start), text("CSS", read(built, "page.css")), text("JS", read(built, "page.js")), text("ICON", read(page, "icon.svg")), text("MARK", read(page, "mark.svg")),
  font("TEXT", "text.woff2"), font("CODE", "code.woff2"),
].join(""));
