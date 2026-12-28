// Takes the engine out of web/demo/index.html, where web/demo/build.sh put it, so that the site runs the very same module.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { redirects } from "../src/data/moved.mjs";

const page = readFileSync(new URL("../../demo/index.html", import.meta.url), "utf8");
const packed = /id="engine">([^<]+)</.exec(page);
if (!packed) throw new Error("web/demo/index.html has no engine in it: run web/demo/build.sh");
const plain = gunzipSync(Buffer.from(packed[1], "base64"));
if (WebAssembly.Module.imports(new WebAssembly.Module(plain)).length) throw new Error("the engine wants something from the page");
mkdirSync(new URL("../public/", import.meta.url), { recursive: true });
writeFileSync(new URL("../public/vein.wasm", import.meta.url), plain);
console.log(`engine: ${Math.round(plain.length / 1024)} KB`);
copyFileSync(new URL("../../console/page/icon.svg", import.meta.url), new URL("../public/icon.svg", import.meta.url));

// The container for whoever does not build it: the same file, with the image of the release that the site offers.
const { version } = JSON.parse(readFileSync(new URL("../src/data/release.json", import.meta.url), "utf8"));
const compose = readFileSync(new URL("../../../packaging/container/compose.yaml", import.meta.url), "utf8"), built = "${VEIN_IMAGE:-vein}";
const about = /^#   VEIN_IMAGE .*$/m;
if (compose.split(built).length !== 4 || !about.test(compose)) throw new Error("packaging/container/compose.yaml names its image in another way now");
writeFileSync(new URL("../public/compose.yaml", import.meta.url), compose.replaceAll(built, `\${VEIN_IMAGE:-ghcr.io/nsttt/vein:${version}}`).replace(about, "#   VEIN_IMAGE                         another image than the one of this release"));

// Where the pages of the first site are now.
writeFileSync(new URL("../public/_redirects", import.meta.url), redirects());
