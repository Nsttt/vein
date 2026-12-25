// Takes the engine out of web/demo/index.html, where web/demo/build.sh put it, so that the site runs the very same module.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";

const page = readFileSync(new URL("../../demo/index.html", import.meta.url), "utf8");
const packed = /id="engine">([^<]+)</.exec(page);
if (!packed) throw new Error("web/demo/index.html has no engine in it: run web/demo/build.sh");
const plain = gunzipSync(Buffer.from(packed[1], "base64"));
if (WebAssembly.Module.imports(new WebAssembly.Module(plain)).length) throw new Error("the engine wants something from the page");
mkdirSync(new URL("../public/", import.meta.url), { recursive: true });
writeFileSync(new URL("../public/vein.wasm", import.meta.url), plain);
console.log(`engine: ${Math.round(plain.length / 1024)} KB`);
copyFileSync(new URL("../../console/page/icon.svg", import.meta.url), new URL("../public/icon.svg", import.meta.url));
