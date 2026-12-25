import { createFileRoute } from "@tanstack/react-router";
import { useDrawn } from "../state";
import { PeersView } from "../views/peers";

export const Route = createFileRoute("/peers")({ component: () => { useDrawn(); return <PeersView />; } });
