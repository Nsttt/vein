// The scripts that install Vein, as the site has them. Needs `pnpm build`, or `pnpm sources`.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";

const at = name => new URL(`../public/${name}`, import.meta.url), skip = !existsSync(at("install.sh")) && "they are not made yet";
const keys = readFileSync(new URL("../../../docs/release-signers", import.meta.url), "utf8").split("\n").filter(l => l.startsWith("releases@vein "));
const { version } = JSON.parse(readFileSync(new URL("../src/data/release.json", import.meta.url), "utf8"));

test("they know the keys that sign releases, and no others", { skip }, () => {
  assert.ok(keys.length >= 2);
  for (const name of ["install.sh", "install.ps1"]) {
    const text = readFileSync(at(name), "utf8");
    assert.deepEqual(text.split("\n").filter(l => l.startsWith("releases@vein ")), keys, name);
    assert.ok(!/^RELEASE_SIGNERS$/m.test(text) && text.includes("https://github.com/Nsttt/vein/releases"), name);
    assert.match(text, new RegExp(`least = ?'?${version.replaceAll(".", "\\.")}'?$|^least=${version.replaceAll(".", "\\.")}$`, "m"), name);
    // Windows PowerShell 5 may take other letters for something else.
    assert.ok(/^[\n -~]*$/.test(text), `${name} has more than ASCII in it`);
  }
  execFileSync("sh", ["-n"], { input: readFileSync(at("install.sh")) });
});
test("a browser shows them as text", () => {
  const rules = readFileSync(at("_headers"), "utf8");
  for (const name of ["install.sh", "install.ps1"]) assert.ok(rules.includes(`\n/${name}\n  Content-Type: text/plain; charset=utf-8\n`), name);
});
