import { createFileRoute } from "@tanstack/react-router";
import { useDrawn } from "../state";
import { UsersView } from "../views/users";

export const Route = createFileRoute("/users")({ component: () => { useDrawn(); return <UsersView />; } });
