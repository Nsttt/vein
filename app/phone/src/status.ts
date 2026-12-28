// What `vein look` says, which is a line of `vein watch`: node/watch.blood says what the fields mean. A field that is missing is empty.
// Nothing in here needs a phone, so test/ tries it with Node alone.

/** One network that this phone is on, or wants to be on. */
export type Net = {
  id: string;
  name: string;
  state: string;
  line: string;
  help: string;
  addresses: string[];
  /** Whether the user has it on. */
  on: boolean;
  allowed: Record<Permission, boolean>;
};

export type Status = {
  state: string;
  line: string;
  help: string;
  address: string;
  problems: string[];
  /** Members that are reached through a heart, and why. */
  slow: string[];
  networks: Net[];
};

export const PERMISSIONS = ['allowManaged', 'allowGlobal', 'allowDefault', 'allowDNS'] as const;
export type Permission = (typeof PERMISSIONS)[number];

const BAD = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\p{Cs}]/gu;

/** Text from elsewhere as one harmless line: nothing in it can break the line, turn the direction of what follows, or be endless. */
export function plain(text: unknown, most: number): string {
  const all = Array.from(typeof text === 'string' ? text : '');
  return (all.slice(0, most).join('').replace(BAD, ' ') + (all.length > most ? '…' : '')).trim();
}

type Json = Record<string, unknown>;
const isObject = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v);
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const word = (v: unknown): string => (typeof v === 'string' ? v : '');

function net(o: Json): Net {
  return {
    id: word(o.id),
    name: plain(o.name, 63),
    state: word(o.state),
    line: plain(o.line, 80),
    help: plain(o.help, 800),
    addresses: list(o.addresses).map(a => plain(a, 800)),
    on: o.on !== false,
    allowed: Object.fromEntries(PERMISSIONS.map(p => [p, o[p] === true])) as Record<Permission, boolean>,
  };
}

function read(view: string): Status | null {
  let o: unknown;
  try {
    o = JSON.parse(view);
  } catch {
    return null;
  }
  if (!isObject(o)) return null;
  const by = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
  return {
    state: word(o.state),
    line: plain(o.line, 80),
    help: plain(o.help, 800),
    address: word(o.address),
    problems: list(o.problems).map(p => plain(p, 800)),
    slow: list(o.slow).filter(isObject).map(s => plain(`${word(s.line)}. ${word(s.help)}`, 800)),
    // One that is switched keeps its place.
    networks: list(o.networks).filter(isObject).map(net).sort((a, b) => by(a.name, b.name) || by(a.id, b.id)),
  };
}

/** How it is, from what the node says and what the phone knows of the VPN. */
export function statusOf(look: { on: boolean; trouble: string; view: string }): Status {
  const s = read(look.view);
  const none = { address: '', problems: [], slow: [], networks: [] };
  if (!s) {
    return look.on
      ? { ...none, state: 'starting', line: 'Connecting…', help: '' }
      : { ...none, state: 'off', line: 'Vein does not answer', help: look.trouble };
  }
  // The node needs a moment before it can be asked. Until then the list of networks comes from its files.
  if (look.on) return s.state === 'off' ? { ...s, state: 'starting', line: 'Connecting…', help: '' } : s;
  return look.trouble ? { ...s, state: 'off', help: look.trouble } : s;
}

/** Whether the node cannot be asked for anything now. */
export const isDeaf = (s: Status) => s.state === 'off' || s.state === 'starting';

/** The invite in a text that somebody shares, which may have more around it, and line breaks inside. All of it if there is none. */
export function inviteIn(text: string): string {
  const all = text.trim();
  // Each piece begins like an invite, and somebody may only have written how one begins.
  for (const piece of all.split(/(?=vein[12](?:-secret)?\/)/i)) {
    const mark = /^vein([12])(-secret)?\//i.exec(piece);
    if (!mark) continue;
    // How many parts it has follows from how it starts: node/networks/invite.blood.
    const parts = piece.replace(/\s+/g, '').split('/');
    const end = 4 + (mark[2] ? 1 : 0) + (mark[1] === '2' ? 1 : 0);
    // The ID of a network is letters and digits, and in the words behind a mention there is more than that.
    if (parts.length > end && /^[0-9a-z]+$/i.test(parts[1] ?? '')) return `${parts.slice(0, end).join('/')}/`;
  }
  return all;
}

/** How network `n` is, for one line below its name. `on` is whether it works for the user now, or is on its way to it. */
export function howIs(n: Net, on: boolean, deaf: boolean): { text: string; bad: boolean } {
  if (!on) return { text: 'Off', bad: false };
  if (deaf) return { text: 'Connecting…', bad: false };
  const good = n.state === 'ok';
  return { text: good && n.addresses[0] ? `${n.line} · ${n.addresses[0]}` : n.line, bad: !good };
}
