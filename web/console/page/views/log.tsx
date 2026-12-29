import { Link } from "@tanstack/react-router";
import type { Change } from "../api";
import { refresh } from "../ask";
import { Cell, Code, Fold, Named, ShowAll, Table, When } from "../parts";
import { logs, open, state } from "../state";
import { clean, seen } from "../text";

/** A log of changes that folds out. */
export const LogPart = ({ id, about }: { id: string; about: string }) => (
  <section className="rail">
    <div className="head">
      <h2>Activity</h2>
      <p className="soft">{about}</p>
    </div>
    <Fold name={`log-${id}`} id={`log-${id}`} title="Show activity" onOpen={refresh}>
      {open.has(`log-${id}`) && <LogList id={id} />}
    </Fold>
  </section>
);

/** Who changed what, the newest first. `id` is a network, or "all" or "users". The words come from the node or the console. */
export function LogList({ id }: { id: string }) {
  const whole = `log-${id}-all`,
    log = logs.get(id);
  const who = (r: Change) =>
    r.from === "user" ? (
      <Named>{r.by}</Named>
    ) : r.from === "invite" ? (
      <span className="soft">
        {"Invite by "}
        <Named>{r.by}</Named>
      </span>
    ) : (
      <span className="soft">{r.from === "command" ? "Command line" : r.from === "date" ? "Expiry date" : "API"}</span>
    );
  const where = (r: Change) =>
    state.hosted.some(n => n.id === r.network) ? (
      <Link to="/hosted/$id" params={{ id: r.network }}>
        {seen(r.networkName) ? <Named>{r.networkName}</Named> : r.network}
      </Link>
    ) : seen(r.networkName) ? (
      <Named>{r.networkName}</Named>
    ) : (
      <Code>{r.network}</Code>
    );
  if (!log) return <p className="soft">{state.problem ? "Unavailable until the node responds." : "Loading activity…"}</p>;
  const { list } = log,
    shown = open.has(whole) ? list : list.slice(0, 50);
  if (!list.length) return <p className="soft">No activity yet</p>;
  return (
    <>
      <Table label="Activity" head={["Time", "User", ...(id === "all" ? ["Network"] : []), "Change"]} className="log">
        {shown.map((r, i) => (
          <tr key={`${list.length - i}-${r.at}`} role="row">
            <Cell label="Time">
              <When at={r.at} />
            </Cell>
            <Cell label="User">{who(r)}</Cell>
            {id === "all" && <Cell label="Network">{where(r)}</Cell>}
            <Cell label="Change">
              <p className="lines">{clean(r.text, 1000, true)}</p>
            </Cell>
          </tr>
        ))}
      </Table>
      {list.length > shown.length && (
        <ShowAll id={whole}>{`Showing the last 50 of ${list.length}`}</ShowAll>
      )}
    </>
  );
}
