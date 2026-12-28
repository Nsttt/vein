/** The menu of the docs: each page of src/content/docs/docs by its name, in the order in which it is shown. A test says when one is missing. */
export const SIDEBAR = [
  ["Start", ["install", "first-network", "laptop-to-server", "troubleshooting"]],
  ["On your machine", ["app", "android", "permissions"]],
  ["Reach more", ["routes", "exit", "bridge", "names", "games", "wake"]],
  ["Run a network", ["console", "members", "rules", "lost-controller", "service", "own-page"]],
  ["Hearts", ["hearts", "run-a-heart", "what-a-heart-learns"]],
  ["Look it up", ["commands", "settings", "api", "limits", "from-zerotier"]],
  ["Inside", ["how-it-works", "try"]],
];
export const PAGES = SIDEBAR.flatMap(([, pages]) => pages);
