/** What the specifications of all pages share. Only what a specification exports itself counts for Bombadil. */
import { always, now, next, type Formula } from "@antithesishq/bombadil";
import { type ActionGenerator, isAction } from "@antithesishq/bombadil/actions";
import { type ActionTemplate, actions, extract, type Fingerprint, getFingerprint, registerCustomAction, weighted } from "@antithesishq/bombadil/browser";
import { back, clicks, forward, inputs, lastAction, reload, scroll, viewports } from "@antithesishq/bombadil/browser/defaults/actions";
import { structure } from "../console/test/structure.mjs";

const faults = extract(() => structure());
/** Ids, labels and names are as a screen reader needs them, and nothing is wider than the screen. */
export const wellFormed: Formula = always(() => faults.current.length === 0);

const PAUSE = "pause";
/** Nobody is as fast as Bombadil, and the console takes no click on what has just moved. So it waits after each action. */
const pause = registerCustomAction(PAUSE, async (_document, _window, ms: number) => { await new Promise(done => setTimeout(done, ms)); });
const paused = () => { const last = lastAction.current; return last !== null && isAction(last, "Custom") && last.Custom.name === PAUSE; };

/** Then the pause is longer than the page needs to ask the node again and to draw what it says. */
const hasTyped = () => lastAction.current !== null && isAction(lastAction.current, "TypeText");

const focused = extract(({ document: { activeElement: e } }) =>
  (e instanceof HTMLInputElement && e.type === "text") || e instanceof HTMLTextAreaElement ? { id: e.id, value: e.value } : null);
const values = extract(({ document }) => Object.fromEntries([...document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("input[type=text], textarea")].map(e => [e.id, e.value])));
/** The page draws itself again all the time. That never changes what somebody has just typed. */
export const typedTextStays: Formula = always(() => {
  const field = focused.current, typed = hasTyped() && field !== null;
  return now(() => typed).implies(next(() => !paused() || values.current[field!.id] === undefined || values.current[field!.id] === field!.value));
});

/** Bombadil does not click on what folds out by itself. */
const summaries = extract(({ document, window }) => [...document.querySelectorAll("summary")].flatMap(e => {
  const r = e.getBoundingClientRect(), point = { x: r.left + Math.min(r.width / 2, 40), y: r.top + r.height / 2 };
  if (!r.width || point.x < 0 || point.y < 0 || point.x >= window.innerWidth || point.y >= window.innerHeight) return [];
  return e.contains(document.elementFromPoint(point.x, point.y)) ? [{ fingerprint: getFingerprint(e), point }] : [];
}));
const folds = actions(() => summaries.current.map(Click => ({ Click })));

/** Lists and sliders, which open no menu in a browser without a window. */
const choices = extract(({ document }) => [...document.querySelectorAll<HTMLSelectElement | HTMLInputElement>("select:enabled, input[type=range]:enabled")].flatMap(e =>
  !e.id ? [] : e instanceof HTMLSelectElement ? [...e.options].map(o => [e.id, o.value]) : [e.min, e.max].map(v => [e.id, v])));
const choose = registerCustomAction("choose", async (document, _window, id: string, value: string) => {
  const e = document.getElementById(id);
  if (!(e instanceof HTMLSelectElement || e instanceof HTMLInputElement)) return;
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(e), "value")!.set!.call(e, value);
  for (const kind of ["input", "change"]) e.dispatchEvent(new Event(kind, { bubbles: true }));
});
const choosing = actions(() => choices.current.map(([id, value]) => choose(id!, value!)));

const signedOut = extract(({ document }) => document.getElementById("login-password") !== null);
/** Nobody gets past a login by chance. explore.mjs says in a cookie who it is. */
const enter = registerCustomAction("sign in", async document => {
  const type = (id: string, text: string) => {
    const e = document.getElementById(id);
    if (!(e instanceof HTMLInputElement)) return;
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(e), "value")!.set!.call(e, text);
    e.dispatchEvent(new Event("input", { bubbles: true }));
  };
  type("login-user", /explore_user=(\w+)/.exec(document.cookie)![1]!);
  type("login-password", "open sesame");
  document.querySelector<HTMLButtonElement>("#login-form button[type=submit]")?.click();
});
/** The login of the console, which comes up whenever a session ends. For `own`. */
export const signIn: [number, ActionGenerator<ActionTemplate>] = [60, actions(() => signedOut.current ? [enter()] : [])];

interface Ways {
  /** What only this page has. */
  own?: [number, ActionGenerator<ActionTemplate>][];
  /** What leads away from where the work is. It is clicked too, but not as often as all else. */
  away?: (on: Fingerprint) => boolean;
}
/** All that a person may do, one thing at a time, with a pause of `ms` after each. */
export const person = (ms: number, { own = [], away = () => false }: Ways = {}): ActionGenerator<ActionTemplate> => weighted([
  [1, actions(() => [pause(hasTyped() ? 300 : ms)]).when(() => !paused())],
  [1, weighted([[12, clicks.filter(a => !isAction(a, "Click") || !away(a.Click.fingerprint))], [2, clicks.filter(a => isAction(a, "Click") && away(a.Click.fingerprint))], [5, folds], [3, choosing], [5, inputs], [3, scroll], [1, back], [1, forward], [1, reload], [1, viewports], ...own]).when(paused)],
]);
