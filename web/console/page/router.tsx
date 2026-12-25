import { createRouter } from "@tanstack/react-router";
import { follow } from "./place";
import { routeTree } from "./routeTree.gen";

export function getRouter() {
  const router = createRouter({ routeTree, basepath: "/console" });
  if (typeof document !== "undefined") follow(router);
  return router;
}

declare module "@tanstack/react-router" {
  interface Register { router: ReturnType<typeof getRouter> }
}
