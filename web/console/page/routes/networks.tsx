import { createFileRoute } from "@tanstack/react-router";
import { useDrawn } from "../state";
import { NetworksView } from "../views/networks";

export const Route = createFileRoute("/networks")({ component: () => { useDrawn(); return <NetworksView />; } });
