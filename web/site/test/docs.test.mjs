import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import test from "node:test";
import { cut, headings, marks, notes } from "../scripts/docs.mjs";

const text = "# Top\nintro\n\n## One\na\n\n```sh\n# no heading\n```\n\n### Inner\nb\n\n## Two\nc";
test("a section ends at the next heading of its level, and code is no heading", () => {
  assert.equal(cut(text, { from: "x", section: "One", bare: true }), "a\n\n```sh\n# no heading\n```\n\n### Inner\nb");
  assert.deepEqual(headings(text).map(h => h.text), ["Top", "One", "Inner", "Two"]);
});
test("a file loses its title, and can stop before a section", () => assert.equal(cut(text, { from: "x", until: "One" }), "intro"));
test("a section that is gone stops the build", () => {
  assert.throws(() => cut(text, { from: "x", section: "Three" }), /no section "Three"/);
  assert.throws(() => cut(text, { from: "x", until: "Three" }), /no section "Three"/);
});
test("a place with a name of its own can be linked to, but not one that is only shown in code", () => {
  assert.deepEqual(marks('a\n<a id="here"></a>**Here.** b\n\n```html\n<a id="not-here"></a>\n```'), ["here"]);
});
test("a note becomes one of Starlight's, and a quote or code stays as it is", () => {
  assert.equal(notes("a\n\n> [!WARNING]\n> b\n>\n> c\n\n> d"), "a\n\n:::caution[Warning]\nb\n\nc\n:::\n\n> d");
  assert.equal(notes("> [!NOTE]\n> b"), ":::note\nb\n:::");
  assert.equal(notes("```\n> [!NOTE]\n```"), "```\n> [!NOTE]\n```");
  assert.throws(() => notes("> [!LOUD]\n> b"), /LOUD/);
});
test("every link in the docs leads somewhere", () => { execFileSync(process.execPath, [new URL("../scripts/docs.mjs", import.meta.url).pathname], { stdio: "pipe" }); });
