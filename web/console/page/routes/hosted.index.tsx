import { createFileRoute } from "@tanstack/react-router";
import { useDrawn } from "../state";
import { HostedView } from "../views/hosted";

export const Route = createFileRoute("/hosted/")({ component: () => { useDrawn(); return <HostedView />; } });
