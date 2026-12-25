import { createFileRoute } from "@tanstack/react-router";

// The page around it shows the login wherever somebody has to sign in. Who has done so goes on from here, see `enter`.
export const Route = createFileRoute("/login")({ component: () => null });
