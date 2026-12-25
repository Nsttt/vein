import { Link } from "@tanstack/react-router";
import type { Change } from "../api";
import { refresh } from "../ask";
import { Cell, Code, Fold, Named, ShowAll, Table, When } from "../parts";
import { logs, open, state } from "../state";
import { clean, seen } from "../text";

/** Who changed what, the newest first. `id` is a network, or "all" or "users". The words come from the node or the console. */
export function LogPart({ id, title, about }: { id: string; title: string; about: string }) {
  const key = `log-${id}`,
    whole = `${key}-all`,
    log = logs.get(id),
    list = log && log.list,
    shown = (open.has(whole) ? list : list?.slice(0, 50)) ?? [];
  const who = (r: Change) =>
    r.from === "user" ? (
      <Named>{r.by}</Named>
    ) : r.from === "invite" ? (
      <span className="soft">
        {"An invite of "}
        <Named>{r.by}</Named>
      </span>
    ) : (
      <span className="soft">{r.from === "command" ? "The command line" : r.from === "date" ? "Its end date" : "A program"}</span>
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
  return (
    <section className="rail">
      <div className="head">
        <h2>{title}</h2>
        <p className="soft">{about}</p>
      </div>
      <Fold name={key} id={key} title="Show who changed what" onOpen={refresh}>
        {open.has(key) &&
          (!log ? (
            <p className="soft">{state.problem ? "It appears when there is an answer again." : "Asking for it…"}</p>
          ) : !list ? (
            <p>The node is too old to keep a log of changes. Update Vein there.</p>
          ) : !list.length ? (
            <p className="soft">Nothing has been changed since there is a log.</p>
          ) : (
            <>
              <Table label={title} head={["When", "Who", ...(id === "all" ? ["Network"] : []), "What"]} className="log">
                {shown.map((r, i) => (
                  <tr key={`${list.length - i}-${r.at}`} role="row">
                    <Cell label="When">
                      <When at={r.at} />
                    </Cell>
                    <Cell label="Who">{who(r)}</Cell>
                    {id === "all" && <Cell label="Network">{where(r)}</Cell>}
                    <Cell label="What">
                      <p className="lines">{clean(r.text, 1000, true)}</p>
                    </Cell>
                  </tr>
                ))}
              </Table>
              {list.length > shown.length && (
                <ShowAll id={whole}>{`These are the last 50 of ${list.length} changes.`}</ShowAll>
              )}
            </>
          ))}
      </Fold>
    </section>
  );
}
