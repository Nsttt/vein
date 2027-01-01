/** What holds for the console, whatever somebody does there. explore.mjs plays the node, and breaks things meanwhile. */
import { always, eventually, now } from "@antithesishq/bombadil";
import { CharSet } from "@antithesishq/bombadil/actions";
import { actions, extract } from "@antithesishq/bombadil/browser";
import { person, signIn } from "./kit.ts";
export { noConsoleErrors, noHttpErrorCodes, noUncaughtExceptions, noUnhandledPromiseRejections } from "@antithesishq/bombadil/browser/defaults/properties";
export { typedTextStays, wellFormed } from "./kit.ts";

/** Machines choose their own names, and the node here has some that are HTML. A name is text. */
// The page has no <b> of its own, and one picture.
const foreign = extract(({ document }) => [...document.querySelectorAll("b, img:not([src='/console/mark.svg'])")].map(e => e.outerHTML));
export const namesAreText = always(() => foreign.current.length === 0);

const stuck = extract(({ document }) => /Loading…|Reconnecting…/.test(document.getElementById("app")?.innerText ?? ""));
/** The node here is never away for longer than a second. */
export const comesBack = always(now(() => stuck.current).implies(eventually(() => !stuck.current).within(15, "seconds")));

/** Since when a button says that it is doing something. This is kept in the page, so a reload forgets it, and another view does not. */
const began = new Map<string, number>();
const endless = extract(({ document }) => [...document.querySelectorAll("button")].flatMap(b => {
  const id = b.id || b.closest("form")?.id, at = performance.now();
  if (!id) return [];
  if (b.ariaDisabled !== "true" || !b.textContent?.endsWith("…")) { began.delete(id); return []; }
  if (!began.has(id)) began.set(id, at);
  return at - began.get(id)! > 10000 ? [id] : [];
}));
/** What somebody has sent gets an answer, or the page says that there is none. */
export const sendingEnds = always(() => endless.current.length === 0);

const field = extract(({ document: { activeElement: e } }) => e instanceof HTMLInputElement || e instanceof HTMLTextAreaElement ? { id: e.id, type: e.type } : null);
/** What gets past the first check of a field. Random text hardly ever does. */
const WORDS: [RegExp, string[]][] = [
  [/range|subnet|route|target/, ["10.90.4.0/24", "10.77.0.0/16", "192.168.1.0/24", "10.0.0.0/8", "0.0.0.0/0", "10.77.0.1"]],
  [/rule/, ["accept\n", "drop\n", "drop tcp dport 22\n", "accept from @laptops to @servers\n", "# nothing\n"]],
  [/dns|domain|server/, ["home.internal", "10.77.0.1", "fd00::53"]],
  [/./, ["nas", "laptops", "servers", "office", "0123456789abcdef", "0123456789abcdefghjk", "24", "1300"]],
];
const sensible = actions(() => {
  const at = field.current;
  if (!at || !["text", "textarea", "password"].includes(at.type)) return [];
  const words = at.type === "password" ? ["open sesame", "a longer password"] : WORDS.find(([id]) => id.test(at.id))![1];
  return [{ TypeText: { text: { CharSet: CharSet.fromLiterals(...words) } } }, { PressKey: { code: 13 } }];
});

// explore.mjs has the page take a click after 50 ms instead of 500.
export const somebody = person(70, {
  own: [[6, sensible], signIn],
  away: on => on.id === "sign-out" || /^\/console\/\w+$/.test(on.href ?? ""),
});
