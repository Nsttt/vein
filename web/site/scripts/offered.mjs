/** The site that people use. */
export const SITE = process.env.SITE ?? "https://vein.nstlopez.com";
/** The version that the site offers right now, by the line of install.sh that has it. */
export async function offered() {
  const a = await fetch(`${SITE}/install.sh?${Date.now()}`, { signal: AbortSignal.timeout(20_000) }), version = a.ok && /^least=(\d+(?:\.\d+)*)$/m.exec(await a.text())?.[1];
  if (!version) throw new Error(`${SITE}/install.sh does not say which version the site offers (${a.status})`);
  return version;
}
/** Whether the version `a` comes after `b`. */
export const after = (a, b) => a.localeCompare(b, "en", { numeric: true }) > 0;
