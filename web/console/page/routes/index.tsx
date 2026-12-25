import { createFileRoute, redirect } from "@tanstack/react-router";
import { arrival, fromBefore } from "../place";

export const Route = createFileRoute("/")({
  // The start is the list of networks. An address from before names another view after a #.
  beforeLoad: ({ location }) => { throw redirect({ to: fromBefore(location.hash ? `#${location.hash}` : arrival.hash) || "/hosted", replace: true }); },
});
