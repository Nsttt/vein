import { Code, Copied, Fact, State } from "../parts";
import { state, status } from "../state";
import { clean, HERE, sentence } from "../text";

/** Whether the router forwards the port, and where to or why not. */
function forwarding(): [now: string, more: string] {
  const { portMapping: says, mappedEndpoint: at } = status();
  if (at) return ["Forwarded", `Public address: ${at}`];
  if (says.startsWith("not needed")) return ["Forwarding not needed", "This machine has a public address."];
  return ["Not forwarded", `${says === "off" ? "Port mapping is off in vein.conf." : sentence(clean(says))} Forward the port for more direct connections.`];
}

export const Online = () =>
  state.problem ? (
    <State kind="off">Not responding</State>
  ) : status().online ? (
    <State kind="good">{status().isHeart ? "Online · Heart" : "Online"}</State>
  ) : status().hearts ? (
    <State kind="bad">Offline · No heart reachable</State>
  ) : (
    <State kind="wait">No hearts</State>
  );

export function MachineView() {
  const [forwards, more] = forwarding();
  return (
    <>
      <div className="head">
        <h1 id="title" tabIndex={-1}>
          {HERE}
        </h1>
        <Online />
      </div>
      <dl className="facts">
        <Fact name="Address">
          <Copied text={status().address} what="controller address" />
          <p className="hint">Network IDs start with this address.</p>
        </Fact>
        <Fact name="Public key">
          <Copied text={status().publicIdentity} what="public key" />
          <p className="hint">
            {"To use this node as a heart, other machines need "}
            <Code>KEY@HOST:PORT</Code>.
          </p>
        </Fact>
        <Fact name="Hearts">
          {[status().isHeart && "This node is a heart", status().hearts > 0 && `${status().heartsOnline} of ${status().hearts} online`].filter(Boolean).join(" · ") || "None"}
        </Fact>
        <Fact name="Connections">{`${status().direct} direct · ${status().relayed} relayed`}</Fact>
        <Fact name="Port">
          {`${status().port} UDP · ${forwards}`}
          <p className="hint">{more}</p>
        </Fact>
        {status().tcpFallbackActive && <Fact name="UDP">Blocked. Hearts are reached over TCP, which is slower.</Fact>}
        {/* The console takes `newer` out for some, and a node that has heard nothing has no `newest`. */}
        <Fact name="Version">
          {status().version}
          {status().newer?.newest && <p className="hint">{sentence(clean(status().newer!.line, 300))}</p>}
        </Fact>
      </dl>
    </>
  );
}
