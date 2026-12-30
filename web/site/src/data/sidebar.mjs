/**
 * The menu of the docs, in the order in which it is shown. A part of it is a folder in src/content/docs/docs, which is also in the address of its pages, and "" is
 * the index.md of a folder. A test says when a page is missing here.
 */
export const SIDEBAR = [
  ["Start", "start", ["install", "first-network", "laptop-to-server", "troubleshooting"]],
  ["On your machine", "machine", ["app", "android", "unifi", "truenas", "permissions"]],
  ["Reach more", "reach", ["routes", "exit", "bridge", "names", "games", "wake"]],
  ["Run a network", "network", ["console", "members", "rules", "lost-controller", "service", "own-page"]],
  ["Hearts", "hearts", ["", "run-a-heart", "what-a-heart-learns"]],
  ["Look it up", "reference", ["commands", "settings", "api", "limits", "from-zerotier", "ai-assistants"]],
  ["Inside", "inside", ["how-it-works", "security", "try"]],
];
/** Every page by its place under /docs/, such as start/install. */
export const PAGES = SIDEBAR.flatMap(([, folder, pages]) => pages.map(p => p ? `${folder}/${p}` : folder));
