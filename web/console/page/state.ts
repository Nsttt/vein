/** What the page knows. It keeps no state of its own but what somebody is typing: every two seconds it asks the node, and draws again
 * what has changed.
 *
 * All of it lives here and not in the parts that show it, because somebody who goes to another view and comes back finds what they were
 * typing, and because one answer of the node changes many parts at once. Whoever changes something calls `draw` after it. */
import { useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import { jumped } from "./clicks";
import type { Artery, Change, Copies, Handed, Joined, Links, Member, Move, Network, Peer, SecretInvite, Session, Sight, Status, User, Verdict, Way } from "./api";

export type System = "linux" | "mac" | "windows";

/** Why there is nothing new: nobody is signed in, the console is gone, or it has nothing from the node. */
type Problem = "" | "login" | "gone" | "lost";

export const state = {
  problem: "" as Problem,
  /** What the console says of a node that it does not reach. */
  lostSays: "",
  status: null as Status | null,
  networks: [] as Joined[],
  peers: [] as Peer[],
  peerAt: new Map<string, Peer>(),
  arteries: [] as Artery[],
  hosted: [] as Network[],
  /** How a new machine finds this controller, or null if that is not known. */
  ways: null as Way[] | null,
  /** Networks that this node controlled until they were handed over. */
  handed: [] as Handed[],
  /** Who gets copies of this controller, or null from an older node. */
  copies: null as Copies | null,
  session: null as Session | null,
  users: null as User[] | null,
  loginSays: "",
  /** When the next login may be tried, by the clock of `performance`. */
  waitUntil: 0,
  /** The button that waits for a yes. */
  asking: "",
  /** The field or button that gets the focus with the next drawing. */
  focusNext: "",
  /** The system of the machine that somebody adds. */
  system: "linux" as System,
  /** What an admin was typing when they became a viewer. */
  demoted: null as { what: string; text: string }[] | null,
};

/** Whether somebody chose networks for a user is a list, a box is on or off, and all else is text. */
type Draft = string | boolean | string[];

export const members = new Map<string, { mark: string; at: number; list: Member[] }>(); // network id -> its members
export const links = new Map<string, { at: number; says: Links }>(); // network id -> how its members reach each other, where the network asks
export const drafts = new Map<string, Draft>(); // field id -> what was typed
export const began = new Map<string, string>(); // field id -> the saved text that the draft began from
export const labels = new Map<string, string>(); // field id -> what it is called
export const turned = new Map<string, unknown>(); // boxes that somebody has just ticked, and the node has not heard of yet
export const errors = new Map<string, { text: string; line: number; field?: string; again?: () => void }>(); // form id -> what is wrong
export const busy = new Set<string>();
export const open = new Set<string>();
export const cells = new Set<string>(); // values that are a field now, see `InPlace`
export const leaving = new Map<string, () => void>(); // the same -> how to save it when somebody goes away
export const opened = new Map<string, Set<string>>(); // network id -> who was in it when this page opened it to everybody
export const cameIn = new Map<string, string[]>(); // network id -> who had come in when it was closed again
export const secrets = new Map<string, SecretInvite>(); // network id -> an invite that lets in by itself, for as long as somebody looks at it
export const logs = new Map<string, { at: number; list: Change[] | null }>(); // a network id, "all" or "users" -> what was changed there
export const looks = new Map<string, { range: string; says: Move }>(); // network id -> what the node says that another range would change
export const tried = new Map<string, { asked: string; results: Verdict[] }>(); // network id -> what became of a rule that somebody tried out
export const sights = new Map<string, Sight>(); // a network id and an address -> whom that machine sees, as long as somebody looks at it
export const greeted = new Set<string>(); // networks that have been on the screen with their members
/** Fields that were saved, until the page has asked for how things are after that. Another question may overtake the one of the save. */
export const unsettled = new Set<string>();
/** The same for boxes in `turned`, with what was saved. */
export const accepted = new Map<string, unknown>();

// ---- Drawing ----

/** A number that goes up with each change, and those who want to hear of it. */
function signal() {
  const watchers = new Set<() => void>();
  let count = 0;
  const watch = (f: () => void) => { watchers.add(f); return () => { watchers.delete(f); }; }, now = () => count;
  return { use: () => useSyncExternalStore(watch, now, now), send() { count++; for (const f of watchers) f(); } };
}

const change = signal();
/** Makes the part that calls it draw again after each change. Each view and the frame around it do. */
export const useDrawn = change.use;
/** Says that something has changed, from inside a drawing. React goes on with it before anybody sees the page. */
export const redraw = change.send;
/** Draws what has changed, at once: what comes after a call may look at the document. */
export function draw() {
  const top = scrollY;
  flushSync(redraw);
  // The browser moves the page when something above changes. It has worked that out a moment later.
  queueMicrotask(() => { if (scrollY !== top) jumped(); });
}

let note = "", noteTimer: ReturnType<typeof setTimeout> | undefined;
const noted = signal();
/** The short message at the bottom. */
export const useNote = () => { noted.use(); return note; };
/** Shows a short message, or takes it away. It draws nothing else, since the page may not know yet what a save has changed. */
export function say(text: string) {
  note = text;
  flushSync(noted.send);
  clearTimeout(noteTimer);
  if (text) noteTimer = setTimeout(() => say(""), 7000);
}

/** What this browser remembers of how somebody likes the page. */
export const liking = {
  get(name: string) { try { return typeof document === "undefined" ? "" : localStorage.getItem(`vein-${name}`) || ""; } catch { return ""; } },
  set(name: string, value: string) { try { localStorage.setItem(`vein-${name}`, value); } catch { /* Then it lasts until a reload. */ } },
};

const system = liking.get("system");
if (system === "mac" || system === "windows") state.system = system;

// ---- Who may do what ----

/** The status, in the views that are only there once it is known. */
export const status = () => state.status!;
/** The token may do everything, and not only what the controller does. Older nodes have no other. */
export const full = () => state.status !== null && state.status.access !== "controller";
export const isAdmin = () => state.session?.role === "admin";
/** An admin of single networks changes those, and the console shows no others. */
export const ofSome = () => state.session?.role === "networks";
export const mayChange = () => isAdmin() || ofSome();
/** The node has descriptions, last seen, ignoring and the rest. */
export const modern = () => (status().apiVersion ?? 0) >= 1;

// ---- What somebody is typing ----

export const typed = (id: string, saved = "") => drafts.has(id) ? drafts.get(id) as string : saved;
export const unsure = (form: string, id: string) => busy.has(form) || unsettled.has(id);
/** Takes in what is typed into a field. */
export function keep(id: string, saved: string, text: string, form = "") {
  if (!drafts.has(id) || !began.has(id)) began.set(id, saved);
  // `saved` may still be what was there before, and then this is news. `Field` sorts that out as soon as it is known.
  if (text === saved && !unsure(form, id)) drafts.delete(id); else drafts.set(id, text);
  draw();
}

/** What nobody would miss: searches, choices, and passwords, which are not kept anywhere. */
const LOOSE = /^(ticket-many-|find-|login-|sure-|own-|pass-|rights-|user-password$|user-role$|user-nets$|new-self$|new-start$)/;
export const unsaved = () => [...drafts.keys()].filter(id => !LOOSE.test(id));
export const losing = () => unsaved().length > 0 || (state.demoted !== null && state.demoted.length > 0);

/** A field that somebody else may change too. `of` takes its text out of what the node has. */
export interface Watched<T> { id: string; label: string; of: (x: T) => string }
/** Those of `fields` that somebody else has changed since a draft of them was begun. `x` is what the node has now. */
export const overtaken = <T,>(x: T, fields: Pick<Watched<T>, "id" | "of">[]) =>
  fields.filter(f => drafts.has(f.id) && began.has(f.id) && ![drafts.get(f.id), began.get(f.id)].includes(f.of(x)));
