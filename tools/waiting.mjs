// What the tests in JavaScript share: tools/*_test.mjs, web/console/test/page_test.mjs and app/macos/test/drive.mjs.
import { createServer } from "node:net";

export const sleep = ms => new Promise(r => setTimeout(r, ms));

/** Asks `f` until it gives something, and answers that. After `ms` it throws what `f` threw last, or says that `what` never came. */
export async function until(what, f, ms = 15000) {
  const end = Date.now() + ms;
  for (;;) {
    let got, why;
    try { got = await f(); } catch (e) { why = e; }
    if (got) return got;
    if (Date.now() > end) throw why || new Error(`timed out: ${what}`);
    await sleep(50);
  }
}

/** Waits until a program has ended, and not at all if it already has. */
export const ended = child => child.exitCode !== null || child.signalCode !== null ? null : new Promise(r => child.once("exit", r));

// The system may give the same port again once it is free, so whoever asks twice before using the first could get one port for two programs.
const handedOut = new Set();
/** A free port of 127.0.0.1, for a program that has to be told its own. */
export const freePort = () => new Promise((good, bad) => {
  const s = createServer().once("error", bad).listen(0, "127.0.0.1", () => {
    const { port } = s.address();
    s.close(() => { if (handedOut.has(port)) return freePort().then(good, bad); handedOut.add(port); good(port); });
  });
});
