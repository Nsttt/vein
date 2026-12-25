import { createFileRoute } from "@tanstack/react-router";
import { useDrawn } from "../state";
import { NetworkView } from "../views/network";

export const Route = createFileRoute("/hosted/$id")({ component: Network });

function Network() {
  useDrawn();
  return <NetworkView id={Route.useParams().id} />;
}
