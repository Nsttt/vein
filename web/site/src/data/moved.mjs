/** Where pages were, and where they are now. The last three are for people who work on Vein, and are read in the repository. */
export const MOVED = {
  "/docs/install/": "/docs/start/install/",
  "/docs/first-network/": "/docs/start/first-network/",
  "/docs/laptop-to-server/": "/docs/start/laptop-to-server/",
  "/docs/app/": "/docs/machine/app/",
  "/docs/android/": "/docs/machine/android/",
  "/docs/console/": "/docs/network/console/",
  "/docs/bridge/": "/docs/reach/bridge/",
  "/docs/what-a-heart-learns/": "/docs/hearts/what-a-heart-learns/",
  "/docs/from-zerotier/": "/docs/reference/commands/",
  "/docs/reference/from-zerotier/": "/docs/reference/commands/",
  "/docs/commands/": "/docs/reference/commands/",
  "/docs/api/": "/docs/reference/api/",
  "/docs/how-it-works/": "/docs/inside/how-it-works/",
  "/docs/try/": "/docs/inside/try/",
  "/docs/more/": "/docs/",
  "/security/": "/docs/inside/security/",
  "/docs/protocol/": "https://github.com/Nsttt/vein/blob/main/docs/SPEC.md",
  "/docs/certificates/": "https://github.com/Nsttt/vein/blob/main/docs/CERTIFICATES.md",
  "/docs/testing/": "https://github.com/Nsttt/vein/blob/main/docs/TESTING.md",
};
/** The same as a file for Cloudflare, which answers with 301. An address counts there as it is written, so each has a line with and without its slash, and one as Markdown. */
export const redirects = () => Object.entries(MOVED).flatMap(([from, to]) => [`${from} ${to} 301`, `${from.slice(0, -1)} ${to} 301`, `${from}index.md ${to.startsWith("/") ? `${to}index.md` : to} 301`]).join("\n") + "\n";
