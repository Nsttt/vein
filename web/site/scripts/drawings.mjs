// Puts the drawings of the docs into the page itself, so that they have its letters. In Markdown a drawing is a picture with a title:
//   ![What it shows, for who cannot see it](../../../../assets/docs/meet-1.svg "What it says below it.")
// Several in one paragraph are the steps of one drawing. They stand side by side, or below each other on a phone.
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { imageMetadata } from "astro/assets/utils";

const safe = text => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
const isDrawing = n => n.type === "image" && n.url.endsWith(".svg");

export function drawings() {
  return async (tree, file) => {
    // Screenshots in public/ are already lossless WebP. Reserve their space without encoding them again.
    for (const p of tree.children) {
      if (p.type !== "paragraph") continue;
      for (const [i, image] of p.children.entries()) {
        if (image.type !== "image" || !/^\/screenshots\/[a-z0-9-]+\.webp$/.test(image.url)) continue;
        const { width, height } = await imageMetadata(readFileSync(new URL("../public" + image.url, import.meta.url)), image.url);
        image.url = "/docs" + image.url;
        image.data = { hProperties: { width, height, loading: "lazy", decoding: "async" } };
        p.children[i] = {
          type: "link", url: image.url, title: "Open full-size screenshot",
          data: { hProperties: { className: ["screenshot"] } }, children: [image],
        };
      }
    }
    tree.children = tree.children.map(p => {
      if (p.type !== "paragraph" || !p.children.some(isDrawing)) return p;
      const shown = p.children.filter(n => n.type !== "text" || n.value.trim());
      if (!shown.every(isDrawing)) throw new Error(`${file.path}: a drawing needs a paragraph of its own`);
      const panels = shown.map(({ url, alt, title }) => {
        if (!alt || !title) throw new Error(`${file.path}: ${url} needs words for who cannot see it, and a title`);
        const svg = readFileSync(resolve(dirname(file.path), url), "utf8").trim().replace("<svg ", `<svg role="img" aria-label="${safe(alt)}" `);
        return `<figure>${svg}<figcaption>${safe(title)}</figcaption></figure>`;
      });
      return { type: "html", value: `<div class="drawing not-content"><div>${panels.join("")}</div></div>` };
    });
  };
}
