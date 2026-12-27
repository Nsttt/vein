import { createFileRoute } from "@tanstack/react-router";
import { useDrawn } from "../state";
import { SettingsView } from "../views/network";

export const Route = createFileRoute("/hosted/$id_/settings")({ component: Settings });

function Settings() {
  useDrawn();
  return <SettingsView id={Route.useParams().id} />;
}
