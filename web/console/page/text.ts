/** Words and numbers, as the page shows them.
 *
 * Names, domains and messages come from other machines. They only ever become text and values of fields, and `clean` takes out what
 * could reorder or hide text. */
import type { Joined, Member, Network, Peer } from "./api";
import { state } from "./state";

const ODD = /[\u0000-\u001f\u007f-\u009f\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180f\u200b-\u200f\u2028-\u202e\u2060-\u206f\u3164\ufeff\uffa0\ufff9-\ufffb\u{e0000}-\u{e0fff}]/gu;
/** Text from another machine, fit to be shown. A text of several `lines` keeps them. */
export function clean(text: unknown, most = 300, lines = false) {
  const t = String(text).replace(ODD, c => lines && (c === "\n" || c === "\t") ? c : "\ufffd");
  return t.length > most ? t.slice(0, most) + "…" : t;
}
/** The name, or nothing if it has no letter that anybody could see. */
export const seen = (name: string | undefined) => name && name.replace(/[\s\p{Cc}\p{Cf}\p{DI}\u2800]/gu, "") ? name : "";
export const sentence = (t: string) => t && t[0]!.toUpperCase() + t.slice(1) + (/[.!?]$/.test(t) ? "" : ".");
export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
export const tidy = (text: string) => text.trim().toLowerCase();
export const names = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

export const HERE = "Controller";
export const nameOf = (n: Network | Joined) => seen(n.name) ? clean(n.name) : n.id;
export const whoIs = (m: Member) => seen(m.name) ? clean(m.name) : m.address;

export const NETWORK_ID = /^[0-9a-hjkmnp-tv-z]{20}$/, ADDRESS = /^[0-9a-hjkmnp-tv-z]{16}$/;

// ---- Time ----

/** How long it has been since then, such as "9 min". */
export function lapse(ms: number) {
  const s = Math.max(0, Math.round(((state.status ? state.status.clock : Date.now()) - ms) / 1000));
  if (s < 60) return "<1 min";
  if (s < 3600) return `${Math.floor(s / 60)} min`;
  if (s < 86400) return `${Math.floor(s / 3600)} h`;
  return plural(Math.floor(s / 86400), "day", "days");
}
export const since = (ms: number) => { const t = lapse(ms); return t === "<1 min" ? "just now" : `${t} ago`; };

/** The last day before `ms`, as a date field has it. Access lasts for that whole day, where the admin sits. */
export const dayOf = (ms: number | undefined) => {
  if (!ms) return "";
  const d = new Date(ms - 1);
  return `${String(d.getFullYear()).padStart(4, "0")}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
export const endOf = (day: string) => { const [y, m, d] = day.split("-").map(Number) as [number, number, number]; return new Date(y, m - 1, d + 1).getTime(); };
export const inWords = (ms: number) => new Date(ms - 1).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });
/** An expiry date in words, with the time if it is not the end of a day. */
export const untilWords = (ms: number) => endOf(dayOf(ms)) === ms ? inWords(ms) : new Date(ms).toLocaleString(undefined, { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" });

// ---- Amounts ----

export function amount(bytes: number) {
  const units = ["B", "kB", "MB", "GB", "TB"];
  let i = 0;
  while (bytes >= 1000 && i < units.length - 1) { bytes /= 1000; i++; }
  return `${i && bytes < 10 ? bytes.toFixed(1) : Math.round(bytes)} ${units[i]}`;
}

export const delay = (p: Pick<Peer, "latency">) => p.latency < 0 ? "–" : `${p.latency < 10 ? p.latency.toFixed(1) : Math.round(p.latency)} ms`;

// ---- Ranges ----

/** The addresses that `10.1.2.0/24` stands for, or null. */
export function cidr(text: string) {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})\/(\d{1,2})$/.exec(String(text).trim());
  if (!m) return null;
  const parts = m.slice(1, 5).map(Number), bits = Number(m[5]);
  if (parts.some(x => x > 255) || bits > 32) return null;
  const size = 2 ** (32 - bits), at = parts.reduce((n, x) => n * 256 + x, 0);
  return { at: at - at % size, size };
}
type Range = ReturnType<typeof cidr>;
export const overlap = (a: Range, b: Range) => a !== null && b !== null && a.at < b.at + b.size && b.at < a.at + a.size;

/** Networks other than `id` whose range has addresses of this one. A machine on both could reach only one of them. */
export function sharing(range: string, id = ""): (Network | Joined)[] {
  const mine = cidr(range);
  return mine === null ? [] : [...state.hosted.filter(n => n.id !== id && overlap(mine, cidr(n.subnet))),
    ...state.networks.filter(n => n.id !== id && !state.hosted.some(x => x.id === n.id) && n.assignedAddresses.some(a => overlap(mine, cidr(a))))];
}
