// The Vein engine on its simulated internet, as WebAssembly. web/demo/exports.blood has the calls.
export const HEART = 0, CONTROLLER = 1, NOBODY = 0xffffffff;
export const NAT = { open: 0, full: 1, address: 2, port: 3, symmetric: 4 } as const;

export interface Peer { h: number; up: boolean; shared: boolean; path?: "direct" | "relay"; at?: string; ping?: number }
export interface Host {
  i: number; name: string; role: "heart" | "controller" | "machine"; nat: string; on: boolean; addr: string; lan: string; seen?: string;
  asked?: boolean; listed?: boolean; member?: boolean; v4?: string; peers: Peer[];
}
export interface State { t: number; net: string; rev: number; hosts: Host[] }
/** id, from, to, sent, lands, size, kind, relayed, lost, stays on a LAN. Times are microseconds. */
export type Hop = [number, number, number, number, number, number, number, number, number, number];
export interface News {
  hops: Hop[]; fates: [number, number][];
  events: { t: number; h: number; kind: string; peer?: number; at?: string }[];
  pings: { id: number; from: number; to: number; t: number; end: string; rtt: number; direct: boolean }[];
}

type Calls = Record<string, (...a: (number | bigint | boolean)[]) => number> & { memory: WebAssembly.Memory; vein_new(seed: bigint): bigint };

export class Engine {
  private demo: bigint;
  private room = 0;
  private size = 0;
  private constructor(private w: Calls) {
    w.__wasm_call_ctors?.();
    this.grow(1 << 18);
    this.demo = w.vein_new(crypto.getRandomValues(new BigUint64Array(1))[0]);
  }
  static async load(url: string) {
    const { instance } = await WebAssembly.instantiate(await (await fetch(url)).arrayBuffer(), {});
    return new Engine(instance.exports as unknown as Calls);
  }
  private grow(size: number) {
    if (this.room) this.w.blood_free(this.room, this.size);
    this.room = this.w.blood_alloc(size, 16) >>> 0;
    this.size = size;
    if (!this.room) throw new Error("out of memory");
  }
  private read<T>(name: string): T {
    let n = this.w[name](this.demo, this.room, this.size) >>> 0;
    if (n > this.size) { this.grow(n * 2); n = this.w[name](this.demo, this.room, this.size) >>> 0; }
    return JSON.parse(new TextDecoder().decode(new Uint8Array(this.w.memory.buffer, this.room, n)));
  }
  state() { return this.read<State>("vein_state"); }
  news() { return this.read<News>("vein_log"); }
  add(name: string, nat: number, delay: number) {
    const b = new TextEncoder().encode(name), p = this.w.blood_alloc(b.length, 16) >>> 0;
    new Uint8Array(this.w.memory.buffer, p, b.length).set(b);
    const h = this.w.vein_add(this.demo, nat, delay, p, b.length) >>> 0;
    this.w.blood_free(p, b.length);
    return h;
  }
  join(h: number) { this.w.vein_join(this.demo, h); }
  /** The controller lets it in again, or puts it out. Both need the controller to be on. */
  approve(h: number) { this.w.vein_approve(this.demo, h); }
  revoke(h: number) { this.w.vein_revoke(this.demo, h); }
  /** Switches any of them on or off, the heart and the controller too. */
  power(h: number, on: boolean) { this.w.vein_power(this.demo, h, on); }
  ping(a: number, b: number) { return this.w.vein_ping(this.demo, a, b) >>> 0; }
  /** Moves the clock and says how many packets are on their way. */
  step(micros: number) { return this.w.vein_step(this.demo, Math.max(0, Math.round(micros))) >>> 0; }
  skip(seconds: number) { for (let i = 0; i < seconds * 10; i++) this.step(100_000); }
}
