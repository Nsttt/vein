import { Code, Copied, Fact, State } from "../parts";
import { state, status } from "../state";
import { clean, HERE, sentence } from "../text";

export const Online = () =>
  state.problem ? (
    <State kind="off">No answer</State>
  ) : status().online ? (
    <State kind="good">{status().isHeart ? "Online, serves as a heart" : "Online"}</State>
  ) : status().hearts ? (
    <State kind="bad">Offline: no heart answers</State>
  ) : (
    <State kind="wait">Has no heart</State>
  );

export function MachineView() {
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
          <Copied text={status().address} what="address of the controller" />
          <p className="hint">The ID of every network it runs starts with it.</p>
        </Fact>
        <Fact name="Key">
          <Copied text={status().publicIdentity} what="key" />
          <p className="hint">
            {"Other machines need it, with a public address and the port, to use this node as a heart: "}
            <Code>KEY@HOST:PORT</Code>.
          </p>
        </Fact>
        <Fact name="Hearts">
          {status().isHeart ? `${HERE} is a heart. ` : ""}
          {status().hearts ? `${status().heartsOnline} of ${status().hearts} answer` : status().isHeart ? "" : "None"}
        </Fact>
        <Fact name="Members reached">{`${status().direct} directly, ${status().relayed} through a heart`}</Fact>
        <Fact name="Port">{`${status().port}, UDP. Other machines reach it better if the router forwards it.`}</Fact>
        <Fact name="Router">
          {status().mappedEndpoint
            ? `Forwards ${status().mappedEndpoint} to the controller.`
            : status().portMapping === "off"
              ? "Not asked to forward the port, because vein.conf says so."
              : `The port is not forwarded: ${clean(status().portMapping)}.`}
        </Fact>
        {status().tcpFallbackActive && <Fact name="UDP">{`Blocked here. ${HERE} reaches its hearts over TCP, which is slower.`}</Fact>}
        {/* The console takes `newer` out for some, and a node that has heard nothing has no `newest`. */}
        <Fact name="Version">
          {status().version}
          {status().newer?.newest && <p className="hint">{sentence(clean(status().newer!.line, 300))}</p>}
        </Fact>
      </dl>
    </>
  );
}
