// "What happens when something fails": the real engine sends a message to and fro, and the drawing shows which way it went and how long it took.
import { CONTROLLER, Engine, NAT } from "./engine";

/** Milliseconds between two messages, and how long one is on its way in the drawing. */
const EVERY = 1500, SHOWN = 900;

export async function startFails(part: HTMLElement) {
  const all = (what: string) => part.querySelectorAll<SVGElement>(what), said = part.querySelector<HTMLElement>("[data-said]")!, still = matchMedia("(prefers-reduced-motion: reduce)");
  const [block, off, out] = ["block", "off", "out"].map(k => part.querySelector<HTMLButtonElement>(`[data-do="${k}"]`)!);
  const bone = (id: string, yes: boolean) => all(`[data-vessel="${id}"]`).forEach(v => v.classList.toggle("bone", yes)), gone = (id: string, yes: boolean) => all(`[data-machine="${id}"]`).forEach(m => m.classList.toggle("gone", yes));

  const engine = await Engine.load("/vein.wasm");
  // The laptop is there twice. One is in a network that lets a direct way open. The other is behind a router that picks a new port for every connection, so there is none.
  const pc = engine.add("Home PC", NAT.port, 5), free = engine.add("Laptop", NAT.address, 8), strict = engine.add("Laptop", NAT.symmetric, 8), laptops = [free, strict];
  engine.step(400_000);
  for (const h of [pc, ...laptops]) engine.join(h);
  engine.skip(6);
  const is = { blocked: false, off: false, out: false }, laptop = () => is.blocked ? strict : free;

  /** One message there and back. It says how that went. */
  function send() {
    engine.news();
    const id = engine.ping(pc, laptop());
    for (let i = 0; id && i < 400; i++) { engine.step(10_000); const end = engine.news().pings.find(p => p.id === id); if (end) return end; }
  }
  // Two machines that have not talked yet make their keys first, and look for a direct way.
  const settle = () => { send(); engine.skip(3); };
  for (is.blocked of [true, false]) settle();

  function show() {
    const end = send(), there = end?.end === "answered", way = !there ? "" : end!.direct ? "direct" : "detour";
    bone("direct", way !== "direct"); bone("detour", way !== "detour"); bone("list", is.off || is.out); gone("server", is.off); gone("laptop", is.out);
    all("[data-time]").forEach(t => { t.textContent = there ? `${Math.round(end!.rtt / 1000)} ms` : "–"; });
    const words = !there ? "You removed the laptop. The other machines stop talking to it."
      : is.off && way === "detour" ? "Both are gone, and the two still talk through the meeting point."
      : way === "detour" ? "The direct way is blocked, so the meeting point passes the messages on. It takes longer, and it still cannot read them."
      : is.off ? "The two go on talking. You can add or remove machines again when your server is back."
      : "The two talk directly. The meeting point only helped them find each other.";
    // A screen reader hears a change, and not every message.
    if (said.textContent !== words) said.textContent = words;
    block.ariaPressed = `${is.blocked}`; off.ariaPressed = `${is.off}`; out.ariaPressed = `${is.out}`;
    // Only the server can change who belongs, so there is nothing to press while it is off.
    out.disabled = is.off;
    // On the detour it goes to the meeting point first. That half of the drawing comes first, and the other one is drawn from the laptop.
    if (way && !still.matches) all(`[data-vessel="${way}"] .pulse`).forEach((p, i) => {
      const half = way === "detour", second = half && i % 2 === 1;
      p.animate([{ opacity: 1, strokeDashoffset: 3 }, { opacity: 1, strokeDashoffset: -100 }], { duration: half ? SHOWN / 2 : SHOWN, delay: second ? SHOWN / 2 : 0, direction: second ? "reverse" : "normal", easing: "linear" });
    });
  }
  let next = 0;
  const go = () => { clearInterval(next); show(); next = window.setInterval(show, EVERY); };
  block.onclick = () => { is.blocked = !is.blocked; go(); };
  off.onclick = () => { is.off = !is.off; engine.power(CONTROLLER, !is.off); engine.skip(1); go(); };
  out.onclick = () => {
    is.out = !is.out;
    for (const h of laptops) is.out ? engine.revoke(h) : engine.approve(h);
    engine.skip(3);
    if (!is.out) { const was = is.blocked; for (is.blocked of [!was, was]) settle(); }
    go();
  };
  for (const b of [block, off, out]) b.disabled = false;
  new IntersectionObserver(([e]) => { if (e.isIntersecting) go(); else clearInterval(next); }).observe(part);
}
