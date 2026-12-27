/** Where somebody is on the page, and how they get to another view.
 *
 * Each view has an address below `/console/`, such as `/console/hosted/ID`. Before 0.2 it was `/console/#hosted/ID`, and the start
 * page leads such an address on, since people keep them. */
import type { AnyRouter } from "@tanstack/react-router";
import { poll } from "./ask";
import { cells, draw, drafts, errors, leaving, say, secrets, state } from "./state";
import { jumped } from "./clicks";

const BASE = "/console/";
/** The address that somebody came with. The router may write it in another way. */
export const arrival = typeof location === "undefined" ? { path: "", search: "", hash: "" } : { path: location.pathname, search: location.search, hash: location.hash };

/** The parts of the address after `/console/`: the name of the view, and what it shows. */
const parts = () => location.pathname.startsWith(BASE) ? location.pathname.slice(BASE.length).split("/") : [];
export const viewName = () => parts()[0] || "hosted";
/** The hosted network on the screen, if one is. */
export const shownNetwork = () => { const [view, id] = parts(); return view === "hosted" && id && /^[0-9a-z]{20}$/.test(id) ? id : ""; };

/** Whether the settings of that network are on the screen, and not its members. */
export const onSettings = () => shownNetwork() !== "" && parts()[2] === "settings";

/** The view that an address from before means, such as `#hosted/ID`. */
export const fromBefore = (hash: string) => /^#(hosted|networks|peers|arteries|machine|users|account)(\/[0-9a-z]{20})?$/.test(hash) ? `/${hash.slice(1)}` : "";

let router: AnyRouter | null = null, there: (() => void)[] = [];

/** Goes to another view, and comes back when it is there. */
export const go = (to: string) => new Promise<void>(done => {
  if (location.pathname === BASE + to.slice(1)) { done(); return; }
  there.push(done);
  void router!.navigate({ to });
});
/** Goes there in the place of where somebody is, so that the Back button does not lead here again. */
export const goInstead = (to: string) => { void router!.navigate({ to, replace: true }); };

/** Everything that one view leaves behind for the next. */
export function follow(r: AnyRouter) {
  router = r;
  let left: string[] = [], down = false;
  r.subscribe("onBeforeNavigate", e => {
    if (!e.pathChanged) return;
    // Who goes by a link leaves the field first, which saves it. The Back button does not.
    left = [...cells].filter(id => drafts.has(id) && document.getElementById(id));
    down = scrollY > 0;
  });
  r.subscribe("onRendered", e => {
    if (!e.fromLocation || !e.pathChanged) return;
    state.asking = ""; secrets.clear(); state.focusNext = "title";
    for (const id of [...cells]) if (!drafts.has(id)) cells.delete(id);
    for (const id of [...errors.keys()]) if (!cells.has(id)) errors.delete(id);
    say("");
    draw();
    for (const id of left) leaving.get(id)?.();
    left = [];
    if (down) jumped();
    scrollTo(0, 0);
    for (const f of there.splice(0)) f();
    void poll();
  });
}

/** Where the login was asked for, if that is a place on this site. Anybody can put anything into a link. */
export function wayBack() {
  const to = new URLSearchParams(arrival.search).get("to");
  // Somebody opened the login itself.
  if (to === null) return arrival.hash ? "" : new URL("../", location.href).href;
  if (!/^\/(?![/\\])[\x21-\x7e]*$/.test(to)) return "";
  const at = new URL(to, location.origin);
  // The browser keeps what follows the # to itself when it is sent here.
  if (!at.hash) at.hash = arrival.hash;
  // As a whole address, because a path may start with two slashes once its dots are worked out.
  return at.origin === location.origin && !/\/login$/.test(at.pathname) ? at.href : "";
}
export const onLoginPath = () => viewName() === "login";
