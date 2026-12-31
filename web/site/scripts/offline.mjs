// Run after Starlight writes the search index. Only the public manual and its assets belong in the app.
import { createHash } from "node:crypto";
import { globSync, readFileSync, writeFileSync } from "node:fs";
import { PAGES } from "../src/data/sidebar.mjs";

export function buildWorker({ dir }) {
  const assets = globSync(["_astro/**/*.{css,js,woff2}", "docs/screenshots/*.webp", "pagefind/**/*.*"], { cwd: dir });
  const files = [
    "docs/index.html", ...PAGES.map(page => `docs/${page}/index.html`),
    "docs/manifest.webmanifest", "docs/icon-180.png", "docs/icon-192.png", "docs/icon-512.png", "icon.svg",
    ...assets.map(path => path.replaceAll("\\", "/")),
  ].sort();
  const worker = readFileSync(new URL("./docs-sw.js", import.meta.url), "utf8");
  const revision = createHash("sha256").update(worker);
  for (const file of files) revision.update(file).update(readFileSync(new URL(file, dir)));
  const paths = files.map(file => "/" + file.replace(/index\.html$/, ""));
  writeFileSync(new URL("docs/sw.js", dir),
    `const version = "${revision.digest("hex")}";\nconst paths = new Set(${JSON.stringify(paths)});\n${worker}`);
}
