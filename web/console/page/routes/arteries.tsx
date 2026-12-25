import { createFileRoute } from "@tanstack/react-router";
import { useDrawn } from "../state";
import { ArteriesView } from "../views/arteries";

export const Route = createFileRoute("/arteries")({ component: () => { useDrawn(); return <ArteriesView />; } });
