// Takes the engine out of web/demo/index.html, where web/demo/build.sh put it, so that the site runs the very same module.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import sharp from "astro/assets/services/sharp";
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

// Leave room around the console mark for launchers that crop icons to a circle.
// Only this local SVG is rasterized. Astro keeps its default policy for other SVGs.
const mark = readFileSync(new URL("../public/icon.svg", import.meta.url), "utf8");
const padded = mark.replace('viewBox="0 0 32 32"', 'width="512" height="512" viewBox="-8 -8 48 48"');
for (const size of [180, 192, 512]) {
  const icon = await sharp.transform(Buffer.from(padded),
    { src: "icon.svg", width: size, height: size, format: "png", background: "#0b0a0a" },
    { service: { config: {} }, dangerouslyProcessSVG: true }, console);
  if (icon.format !== "png") throw new Error("Could not render the docs app icon");
  writeFileSync(new URL(`../public/docs/icon-${size}.png`, import.meta.url), icon.data);
}

// The container for whoever does not build it: the same file, with the image of the release that the site offers.
const { version } = JSON.parse(readFileSync(new URL("../src/data/release.json", import.meta.url), "utf8"));
const compose = readFileSync(new URL("../../../packaging/container/compose.yaml", import.meta.url), "utf8"), built = "${VEIN_IMAGE:-vein}";
const about = /^#   VEIN_IMAGE .*$/m;
if (compose.split(built).length !== 4 || !about.test(compose)) throw new Error("packaging/container/compose.yaml names its image in another way now");
writeFileSync(new URL("../public/compose.yaml", import.meta.url), compose.replaceAll(built, `\${VEIN_IMAGE:-ghcr.io/nsttt/vein:${version}}`).replace(about, "#   VEIN_IMAGE                         another image than the one of this release"));

// The scripts that install Vein, with the version that the site offers and the keys that sign releases. ssh-keygen does not know the quantum-safe ones, which are comments in that file.
const signers = readFileSync(new URL("../../../docs/release-signers", import.meta.url), "utf8").split("\n").filter(l => l.startsWith("releases@vein ")).join("\n");
for (const name of ["install.sh", "install.ps1"]) {
  const script = readFileSync(new URL(`../../../packaging/get/${name}`, import.meta.url), "utf8"), place = /^RELEASE_SIGNERS$/m;
  if (!signers || !place.test(script) || script.split("RELEASE_VERSION").length !== 2) throw new Error(`packaging/get/${name} has no place for the keys or the version, or docs/release-signers has no keys`);
  writeFileSync(new URL(`../public/${name}`, import.meta.url), script.replace(place, () => signers).replace("RELEASE_VERSION", version));
}

writeFileSync(new URL("../public/_redirects", import.meta.url), redirects());
