// Takes the engine out of web/index.html, where web/build.sh put it, so that the site runs the very same module.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";

const page = readFileSync(new URL("../../web/index.html", import.meta.url), "utf8");
const packed = /id="engine">([^<]+)</.exec(page);
if (!packed) throw new Error("web/index.html has no engine in it: run web/build.sh");
const plain = gunzipSync(Buffer.from(packed[1], "base64"));
if (WebAssembly.Module.imports(new WebAssembly.Module(plain)).length) throw new Error("the engine wants something from the page");
mkdirSync(new URL("../public/", import.meta.url), { recursive: true });
writeFileSync(new URL("../public/vein.wasm", import.meta.url), plain);
console.log(`engine: ${Math.round(plain.length / 1024)} KB`);

// One packet that really went through a heart, for the page to show before its own engine runs.
import { copyFileSync } from "node:fs";
const e = new WebAssembly.Instance(new WebAssembly.Module(plain), {}).exports, room = 1 << 20;
e.__wasm_call_ctors?.();
const at = e.blood_alloc(room, 16) >>> 0, demo = e.vein_new(20261224n);
const read = call => JSON.parse(Buffer.from(e.memory.buffer, at, call(demo, at, room) >>> 0).toString());
const add = (name, nat, delay) => { const b = Buffer.from(name), p = e.blood_alloc(b.length, 16) >>> 0; new Uint8Array(e.memory.buffer, p, b.length).set(b); return e.vein_add(demo, nat, delay, p, b.length) >>> 0; };
const run = seconds => { for (let i = 0; i < seconds * 10; i++) e.vein_step(demo, 100000); };
const home = add("Home PC", 3, 20), laptop = add("Laptop", 4, 35);
for (const h of [home, laptop]) { e.vein_join(demo, h); run(1); }
run(3);
e.vein_ping(demo, home, laptop);
run(1);
const { sample } = read(e.vein_log);
if (!sample || sample.opened) throw new Error("the engine gave no sealed packet to show");
mkdirSync(new URL("../.docs/", import.meta.url), { recursive: true });
writeFileSync(new URL("../.docs/sample.json", import.meta.url), JSON.stringify({ sample, names: { [home]: "Home PC", [laptop]: "Laptop" } }));
copyFileSync(new URL("../../node/page/icon.svg", import.meta.url), new URL("../public/icon.svg", import.meta.url));
console.log("sample: a sealed packet of", sample.size, "bytes");
