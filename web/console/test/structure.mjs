/** What is wrong with how the page in this tab is built, for a screen reader or a small screen. It runs in the browser, for page_test.mjs and for web/bombadil/,
 * and may use nothing from outside of it.
 * @returns {string[]} */
export function structure() {
  const bad = [], ids = new Set();
  for (const e of document.querySelectorAll("[id]")) { if (ids.has(e.id)) bad.push("two elements are called " + e.id); ids.add(e.id); }
  for (const e of document.querySelectorAll(":is(input, textarea, select):not([hidden])")) if (!e.labels.length) bad.push("no label: " + e.id);
  for (const e of document.querySelectorAll("button, a")) if (!(e.getAttribute("aria-label") || e.innerText).trim()) bad.push("no name: " + e.outerHTML);
  for (const e of document.querySelectorAll("[aria-describedby]")) for (const i of e.getAttribute("aria-describedby").split(" ")) if (i && !document.getElementById(i)) bad.push("described by nothing: " + i);
  // Nothing has come from the console yet, or nothing any more.
  const waits = /^(Loading…|(Console|Node) not responding. Reconnecting…)$/.test(document.getElementById("app")?.innerText.trim() ?? "");
  if (!waits && document.querySelectorAll("h1").length !== 1) bad.push("not one h1");
  // Not innerWidth: on a phone that grows with what is too wide, so the two would always be the same.
  const wide = document.documentElement.scrollWidth - document.documentElement.clientWidth;
  if (wide > 0) bad.push("wider than the screen by " + wide);
  return bad;
}
