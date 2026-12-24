// What a frame looks like on the heart, and on the machine that has the key.
import type { Sample } from "./engine";
/** A name in the middle of a sentence. */
export const inText = (name: string) => name.replace(/^(Home|Office|Server|Laptop)/, w => w.toLowerCase());
export function readSample(s: Sample, names: Record<string, string>) {
  const f = Uint8Array.from(s.frame.match(/../g) ?? [], x => parseInt(x, 16)), ip = (i: number) => f.slice(i, i + 4).join(".");
  const ping = f[12] === 8 && f[13] === 0 && f[23] === 1;
  return {
    from: names[s.from], to: names[s.to], size: s.size, tried: s.tried, opened: s.opened, sealed: s.sealed.match(/.{1,4}/g)!.join(" "),
    plain: ping ? { from: ip(26), to: ip(30), kind: f[34] === 8 ? "ping" : "answer to a ping", words: new TextDecoder().decode(f.slice(42)) } : null,
  };
}
