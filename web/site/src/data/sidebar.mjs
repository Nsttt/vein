/**
 * The menu of the docs, in the order in which it is shown. A part of it is a folder in src/content/docs/docs, which is also in the address of its pages, and "" is
 * the index.md of a folder. A test says when a page is missing here.
 */
export const SIDEBAR = [
  ["Concepts and labs", "inside", ["how-it-works", "security", "try"]],
  ["Getting started", "start", ["install", "first-network", "laptop-to-server", "troubleshooting"]],
  ["Apps and permissions", "machine", ["app", "android", "unifi", "truenas", "permissions"]],
  ["Routing and discovery", "reach", ["routes", "exit", "bridge", "names", "games", "wake"]],
  ["Network administration", "network", ["console", "controller-screenshots", "members", "rules", "lost-controller", "service", "own-page"]],
  ["Peer connectivity", "hearts", ["", "run-a-heart", "what-a-heart-learns"]],
  ["Reference", "reference", ["commands", "settings", "api", "limits", "from-tailscale", "ai-assistants"]],
];
/** Every page by its place under /docs/, such as start/install. */
export const PAGES = SIDEBAR.flatMap(([, folder, pages]) => pages.map(p => p ? `${folder}/${p}` : folder));
