import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import { imageMetadata } from "astro/assets/utils";
import { PAGES } from "../src/data/sidebar.mjs";

const dist = new URL("../dist/", import.meta.url);
const built = { skip: !existsSync(dist) && "there is no dist yet" };
const read = file => readFileSync(new URL(file, dist), "utf8");

test("only the docs advertise an installable app with static launcher icons", built, async () => {
  const manifest = JSON.parse(read("docs/manifest.webmanifest"));
  assert.equal(manifest.start_url, "/docs/");
  assert.equal(manifest.scope, "/docs/");
  assert.equal(manifest.display, "standalone");
  for (const file of ["index.html", "agents/index.html", "get/index.html"]) assert.doesNotMatch(read(file), /rel="manifest"/);
  for (const path of ["", ...PAGES.map(p => p + "/")]) {
    const page = read(`docs/${path}index.html`);
    assert.match(page, /rel="manifest"[^>]*href="\/docs\/manifest.webmanifest"/);
    assert.match(page, /rel="apple-touch-icon"[^>]*href="\/docs\/icon-180.png"/);
  }
  assert.match(read("_headers"), /manifest-src 'self'/);
  for (const size of [180, 192, 512]) {
    const file = `icon-${size}.png`;
    if (size !== 180) assert.ok(manifest.icons.some(i => i.src === file && i.sizes === `${size}x${size}` && i.type === "image/png"));
    const { width, height, format } = await imageMetadata(readFileSync(new URL("docs/" + file, dist)), file);
    assert.deepEqual([width, height, format], [size, size, "png"]);
  }
});

test("the offline bundle includes every article and excludes installers and Markdown", built, () => {
  const worker = read("docs/sw.js");
  for (const path of ["/docs/", ...PAGES.map(p => `/docs/${p}/`), "/pagefind/pagefind-entry.json"]) {
    assert.ok(worker.includes(JSON.stringify(path)), path);
  }
  assert.doesNotMatch(worker, /\/(?:install\.(?:sh|ps1)|compose\.yaml|vein\.wasm|index\.md|get\/|agents\/)/);
});
