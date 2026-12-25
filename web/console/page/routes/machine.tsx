import { createFileRoute } from "@tanstack/react-router";
import { useDrawn } from "../state";
import { MachineView } from "../views/machine";

export const Route = createFileRoute("/machine")({ component: () => { useDrawn(); return <MachineView />; } });
