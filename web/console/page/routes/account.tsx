import { createFileRoute } from "@tanstack/react-router";
import { useDrawn } from "../state";
import { AccountView } from "../views/account";

export const Route = createFileRoute("/account")({ component: () => { useDrawn(); return <AccountView />; } });
