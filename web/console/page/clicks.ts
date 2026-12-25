/** Clicks that were meant for something else.
 *
 * The page changes by itself, and then another button may lie under the pointer than the one that somebody aims at. So a click counts
 * only on a control that has been at that point for a while. This holds for all of them, now and later ones. */
import { say } from "./state";

const SETTLED = 500;
const CONTROL = "button, a, summary, label, input[type=checkbox], input[type=radio]";
interface Box { left: number; top: number; right: number; bottom: number }
/** What a control is, where it is, since when, and the part that it has covered for longer. */
const spots = new WeakMap<Element, { what: string | null; box: Box; since: number; sure: Box | null }>();
let jumpedAt = -Infinity;

/** Says that the page itself has just scrolled. */
export const jumped = () => { jumpedAt = performance.now(); };

const within = (box: Box | null, x: number, y: number) => box !== null && x >= box.left && x < box.right && y >= box.top && y < box.bottom;
const shared = (a: Box | null, b: Box) => a && { left: Math.max(a.left, b.left), top: Math.max(a.top, b.top), right: Math.min(a.right, b.right), bottom: Math.min(a.bottom, b.bottom) };

/** Notes where each control is after the page has changed. */
function survey(app: Element) {
  const now = performance.now(), dx = scrollX, dy = scrollY;
  for (const e of app.querySelectorAll(CONTROL)) {
    const r = e.getBoundingClientRect(), box = { left: r.left + dx, top: r.top + dy, right: r.right + dx, bottom: r.bottom + dy };
    const what = e.localName === "a" ? e.getAttribute("href") : e.getAttribute("aria-label") || e.textContent, old = spots.get(e);
    if (!old || old.what !== what) spots.set(e, { what, box, since: now, sure: null });
    else if ((["left", "top", "right", "bottom"] as const).some(k => Math.abs(old.box[k] - box[k]) > 0.5)) spots.set(e, { what, box, since: now, sure: now - old.since < SETTLED ? shared(old.sure, old.box) : old.box });
  }
}

/** Watches over the controls in `app` from now on. It hears of a click before React does. */
export function guardClicks(app: Element) {
  const look = () => survey(app), eyes = new MutationObserver(look);
  const check = (e: MouseEvent) => {
    const control = e.target instanceof Element && app.contains(e.target) ? e.target.closest(CONTROL) : null;
    // A key makes a click without a count. A label passes its click on to its box, with the point where the label is.
    if (!control || e.detail === 0 || !within(control.getBoundingClientRect(), e.clientX, e.clientY)) return;
    const spot = spots.get(control), at = e.timeStamp, again = e.detail > 1;
    const settled = at - jumpedAt >= SETTLED && (!spot || at - spot.since >= SETTLED || within(spot.sure, e.pageX, e.pageY));
    if (settled && !again) return;
    e.preventDefault(); e.stopImmediatePropagation();
    // The second click of a double click is no news to anybody.
    if (!again) say("The page changed there just before your click, so nothing was done.");
  };
  look();
  eyes.observe(app, { subtree: true, childList: true, characterData: true, attributes: true });
  // Another width moves the controls without a change to the page.
  addEventListener("resize", look);
  addEventListener("click", check, true);
  return () => { eyes.disconnect(); removeEventListener("resize", look); removeEventListener("click", check, true); };
}
