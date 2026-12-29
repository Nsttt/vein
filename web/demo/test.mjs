// Runs the demo's WebAssembly module through the whole story and checks its JSON.
//   sh web/demo/build.sh && node web/demo/test.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";

const file = new URL("../../out/vein.wasm", import.meta.url), built = readFileSync(file);
const page = readFileSync(new URL("index.html", import.meta.url), "utf8");
const inlined = gunzipSync(Buffer.from(page.match(/id="engine">([^<]+)</)[1], "base64"));
assert.ok(inlined.equals(built), "the page holds this exact module");
const module = new WebAssembly.Module(built);
assert.deepEqual(WebAssembly.Module.imports(module), [], "the module asks the page for nothing");

const HEART = 0, CONTROLLER = 1, NOBODY = 0xffffffff;
const NAT = { open: 0, full: 1, address: 2, port: 3, symmetric: 4 };

class Demo {
  constructor(seed) {
    this.e = new WebAssembly.Instance(module, {}).exports;
    this.e.__wasm_call_ctors?.();
    this.size = 1 << 20;
    this.room = this.e.blood_alloc(this.size, 16) >>> 0;
    this.d = this.e.vein_new(seed);
  }
  read(call) {
    const n = call(this.d, this.room, this.size) >>> 0;
    assert.ok(n > 0 && n <= this.size, "JSON fits");
    return JSON.parse(Buffer.from(this.e.memory.buffer, this.room, n).toString());
  }
  get state() { return this.read(this.e.vein_state); }
  log() { return this.read(this.e.vein_log); }
  host(h) { return this.state.hosts.find(x => x.i === h); }
  path(a, b) { return this.host(a).peers.find(p => p.h === b)?.path; }
  add(name, nat, delay = 20) {
    const b = Buffer.from(name), p = this.e.blood_alloc(Math.max(b.length, 1), 16) >>> 0;
    new Uint8Array(this.e.memory.buffer, p, b.length).set(b);
    const h = this.e.vein_add(this.d, nat, delay, p, b.length) >>> 0;
    this.e.blood_free(p, Math.max(b.length, 1));
    return h;
  }
  run(seconds) { for (let i = 0; i < seconds * 10; i++) this.e.vein_step(this.d, 100000); }
  /** Pings and waits for how it ended, which it returns with every packet seen meanwhile. */
  ping(a, b) {
    this.log();
    const id = this.e.vein_ping(this.d, a, b) >>> 0;
    assert.notEqual(id, 0);
    const hops = [];
    for (let i = 0; i < 400; i++) {
      this.e.vein_step(this.d, 10000);
      const l = this.log();
      hops.push(...l.hops);
      if (l.sample) this.sample = l.sample;
      const end = l.pings.find(p => p.id === id);
      if (end) return { ...end, hops };
    }
    assert.fail("a ping always ends");
  }
}
const FRAME = 0x20, frames = hops => hops.filter(h => h[6] === FRAME), throughHeart = h => h[1] === HEART || h[2] === HEART;
let checks = 0;
const step = (name, run) => { const t = performance.now(); run(); checks++; console.log(`ok  ${name} (${Math.round(performance.now() - t)} ms)`); };

const d = new Demo(20261222n);
const laptop = d.add("Laptop", NAT.port, 20), office = d.add("Office PC", NAT.address, 14), server = d.add('Web "server" é', NAT.open, 8);
const phone = d.add("Phone", NAT.symmetric, 35), tablet = d.add("Tablet", NAT.symmetric, 28), all = [laptop, office, server, phone, tablet];

step("five machines join and get addresses", () => {
  assert.deepEqual(all, [2, 3, 4, 5, 6]);
  assert.equal(d.host(laptop).member, false);
  for (const h of all) assert.equal(d.e.vein_join(d.d, h), 1);
  d.run(5);
  const s = d.state;
  assert.equal(s.hosts.length, 7);
  assert.deepEqual(all.map(h => s.hosts.find(x => x.i === h).v4).sort(), ["10.77.0.1", "10.77.0.2", "10.77.0.3", "10.77.0.4", "10.77.0.5"]);
  assert.ok(all.every(h => s.hosts.find(x => x.i === h).rev === s.rev), "everyone has the latest list");
  assert.equal(s.hosts[4].name, 'Web "server" é');
  assert.equal(new Set(s.hosts.map(h => h.addr)).size, 7);
  assert.equal(d.log().events.filter(e => e.kind === "joined" && all.includes(e.h)).length >= 5, true);
});
step("the first packets go through the heart, which cannot open them", () => {
  const p = d.ping(laptop, office);
  assert.equal(p.end, "answered");
  const sent = frames(p.hops);
  assert.equal(sent.length, 4, "request and answer, two hops each");
  assert.ok(sent.every(h => h[7] === 1 && throughHeart(h)));
  assert.deepEqual(p.hops.filter(h => h[6] === 0x81).map(h => [h[1], h[2]]), [[laptop, HEART], [HEART, office], [laptop, HEART], [HEART, office]], "the handshake was relayed, and so was the one after the second key exchange");
  assert.ok(d.sample.tried >= 12, "the heart holds two keys for each of its six clients");
  assert.equal(d.sample.opened, 0, "and none of those keys opens the packet");
  const frame = Buffer.from(d.sample.frame, "hex");
  assert.equal(frame.subarray(42).toString(), "hello from vein, over a simulated internet. 0123456789ab");
  assert.ok(!Buffer.from(d.sample.sealed, "hex").includes("hello from vein"));
});
step("hole punching finds a direct path and the heart drops out", () => {
  d.run(2);
  assert.equal(d.path(laptop, office), "direct");
  assert.equal(d.path(office, laptop), "direct");
  const p = d.ping(laptop, office);
  assert.equal(frames(p.hops).length, 2);
  assert.ok(frames(p.hops).every(h => h[7] === 0 && !throughHeart(h)));
  // 20 + 14 ms each way; the clock moves in steps of a quarter millisecond.
  assert.ok(p.rtt >= 68000 && p.rtt <= 68500, `rtt ${p.rtt}`);
});
step("every pair ends as its NATs allow", () => {
  for (const a of all) for (const b of all) if (a < b) d.ping(a, b);
  d.run(8);
  for (const a of all) for (const b of all) if (a !== b) {
    const hard = [a, b].every(x => x === phone || x === tablet || x === laptop) && (a !== laptop || b !== laptop);
    assert.equal(d.path(a, b), hard ? "relay" : "direct", `${a} to ${b}`);
  }
  const p = d.ping(phone, tablet);
  assert.equal(p.end, "answered");
  assert.equal(p.direct, false);
  assert.ok(p.rtt >= 174000 && p.rtt <= 176000, `rtt ${p.rtt}`);
});
step("without the heart, direct pairs talk and relayed pairs do not", () => {
  d.e.vein_power(d.d, HEART, 0);
  assert.equal(d.ping(laptop, office).end, "answered");
  assert.equal(d.ping(phone, server).end, "answered");
  assert.equal(d.ping(phone, tablet).end, "silent");
  d.e.vein_power(d.d, HEART, 1);
  d.run(10);
  assert.equal(d.ping(phone, tablet).end, "answered");
});
step("a revoked member is cut off, and its access can be restored", () => {
  assert.equal(d.e.vein_revoke(d.d, office), 1);
  d.run(2);
  const o = d.host(office);
  assert.equal(o.member, false);
  assert.equal(o.listed, false);
  assert.equal(d.ping(office, laptop).end, "off-network");
  assert.equal(d.ping(laptop, office).end, "no-such-member");
  assert.equal(d.path(laptop, office), undefined);
  assert.equal(d.e.vein_approve(d.d, office), 1);
  d.run(3);
  assert.equal(d.host(office).v4, "10.77.0.2", "it keeps its address");
  assert.equal(d.ping(laptop, office).end, "answered");
});
step("a newcomer is pending when the network is not open", () => {
  d.e.vein_admit_all(d.d, 0);
  const cam = d.add("Camera", NAT.full);
  d.e.vein_join(d.d, cam);
  d.run(4);
  assert.deepEqual([d.host(cam).asked, d.host(cam).listed, d.host(cam).member], [true, false, false]);
  assert.equal(d.e.vein_approve(d.d, cam), 1);
  d.run(2);
  assert.equal(d.host(cam).member, true);
  assert.equal(d.ping(cam, laptop).end, "answered");
  assert.equal(d.e.vein_remove(d.d, cam), 1);
  d.run(2);
  assert.equal(d.host(cam), undefined);
  assert.equal(d.e.vein_ping(d.d, laptop, cam), 0);
});
step("loss and delay do what they say", () => {
  d.e.vein_weather(d.d, 0, 100, 0);
  const slow = d.ping(laptop, office);
  assert.ok(slow.rtt >= 268000 && slow.rtt <= 268500, `rtt ${slow.rtt}`);
  d.e.vein_weather(d.d, 300, 0, 0);
  d.log();
  let good = 0, hops = 0, lost = 0;
  for (let i = 0; i < 200; i++) {
    d.e.vein_ping(d.d, laptop, office);
    d.run(.2);
    const l = d.log();
    good += l.pings.filter(p => p.end === "answered").length;
    hops += l.hops.length; lost += l.hops.filter(h => h[8]).length;
  }
  assert.ok(lost / hops > .25 && lost / hops < .35, `lost ${lost} of ${hops}`);
  // Two crossings at 30%: 49% survive.
  assert.ok(good > 70 && good < 125, `answered ${good} of 200`);
  console.log(`    lost ${lost} of ${hops} packets, ${good} of 200 pings answered`);
  d.e.vein_weather(d.d, 0, 0, 0);
});
step("the same seed gives the same history, another seed other keys", () => {
  const story = seed => { const x = new Demo(seed); const a = x.add("a", 3), b = x.add("b", 4); x.e.vein_join(x.d, a); x.e.vein_join(x.d, b); x.run(4); x.ping(a, b); return JSON.stringify(x.state); };
  assert.equal(story(7n), story(7n));
  assert.notEqual(story(7n), story(8n));
});
step("bad calls are refused without a trap", () => {
  const { e } = d;
  for (const h of [HEART, 99, NOBODY]) for (const f of ["vein_join", "vein_remove", "vein_approve", "vein_revoke"]) assert.equal(e[f](d.d, h), 0, `${f} ${h}`);
  assert.equal(e.vein_ping(d.d, laptop, laptop), 0);
  assert.equal(e.vein_ping(d.d, laptop, 77), 0);
  assert.equal(e.vein_power(d.d, 77, 1), 0);
  assert.equal(d.add("x", 9), NOBODY);
  assert.equal(d.add("", 0), NOBODY);
  assert.equal(e.vein_step(12345n, 1000), 0);
  assert.equal(e.vein_state(0n, d.room, d.size), 0);
  assert.ok(e.vein_state(d.d, d.room, 10) > 10, "a small buffer gets the size it needs");
  let n = 0;
  while (d.add("m" + n, n % 5) !== NOBODY) n++;
  assert.ok(n > 20 && n < 40);
  d.run(1);
  assert.equal(e.vein_free(d.d), 1);
  assert.equal(e.vein_free(d.d), 0);
});
step("ten minutes of simulated time with everyone talking", () => {
  const x = new Demo(5n), hs = [3, 3, 4, 0, 2].map((n, i) => x.add("m" + i, n));
  for (const h of hs) x.e.vein_join(x.d, h);
  x.run(5);
  let sent = 0, good = 0;
  for (let i = 0; i < 600; i++) { x.e.vein_ping(x.d, hs[i % 5], hs[(i + 1 + (i / 5 | 0) % 4) % 5]); sent++; x.run(1); good += x.log().pings.filter(p => p.end === "answered").length; }
  x.run(4); good += x.log().pings.filter(p => p.end === "answered").length;
  console.log(`    ${good} of ${sent} pings answered, memory ${x.e.memory.buffer.byteLength >> 20} MB`);
  assert.equal(good, sent);
});
console.log(`${checks} checks passed, module ${built.length} bytes`);
