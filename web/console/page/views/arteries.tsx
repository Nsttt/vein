import type { Artery } from "../api";
import { ask, run, wrong } from "../ask";
import { careful, Cell, Code, Field, Form, Live, Submit, Table } from "../parts";
import { mayChange, state, status, typed } from "../state";
import { ADDRESS, delay, HERE, tidy } from "../text";
import { ArterySteps } from "./network/add";

export function ArteriesView() {
  return (
    <>
      <div className="head">
        <h1 id="title" tabIndex={-1}>
          Arteries
        </h1>
        <p className="soft">
          An artery is a list of hearts (relay servers) that you or someone else runs.
        </p>
      </div>
      {mayChange() && (
        <Form
          id="graft"
          onSend={() =>
            run(
              "graft",
              async () => {
                let id = tidy(typed("graft-id")),
                  seed = typed("graft-seed").trim();
                if (!ADDRESS.test(id))
                  throw wrong(
                    id
                      ? id.length === 16
                        ? "Invalid artery ID. The letters i, l, o and u are not used."
                        : `Artery IDs have 16 characters. This has ${id.length}.`
                      : "Enter an artery ID.",
                    "graft-id",
                  );
                return ask<Artery>("POST", `/artery/${id}`, seed ? { seed } : {});
              },
              m => (m.waiting ? "Fetching the artery…" : "Artery added"),
              ["graft-id", "graft-seed"],
              "graft-id",
            )
          }>
          <div className="fields">
            <Field form="graft" id="graft-id" label="Artery ID" mono hint="16 characters." />
            <Field
              form="graft"
              id="graft-seed"
              label="Source (optional)"
              mono
              wide
              example="KEY@HOST:PORT"
              hint={
                <>
                  {"One of its hearts, as "}
                  <Code>KEY@HOST:PORT</Code>. If this controller already has a heart, the address of that heart is enough. Leave empty if the file is in
                  arteries.d.
                </>
              }
            />
          </div>
          <Submit form="graft" busy="Adding…">
            Add artery
          </Submit>
        </Form>
      )}
      {state.arteries.length ? (
        <section>
          <h2 className="unseen">All arteries</h2>
          <ul className="items">
            {state.arteries.map(m => {
              const id = `sever-${m.id}`,
                [press, asks] = careful({
                  id: id,
                  label: "Remove artery",
                  why: "Remove this artery and its hearts? Without another heart, this controller cannot find other machines.",
                  yes: "Remove artery",
                  doing: "Removing…",
                  act: () => run(id, () => ask("DELETE", `/artery/${m.id}`), "Artery removed", [], "graft-id"),
                  about: m.id,
                });
              return (
                <li key={m.id}>
                  <div className="stack">
                    <h2>
                      {"Artery "}
                      <Code>{m.id}</Code>
                    </h2>
                    {m.waiting ? <Live kind="wait">Waiting</Live> : <Live kind="good">Active</Live>}
                  </div>
                  {m.waiting && (
                    <p className="notice">
                      {m.seed ? (
                        <>
                          {"Fetching from "}
                          <Code>{m.seed}</Code>
                          {". Check that this heart is online, reachable over UDP, and uses the artery itself."}
                        </>
                      ) : (
                        "No source set. Enter one of its hearts as the source above."
                      )}
                    </p>
                  )}
                  {m.hearts.length > 0 && (
                    <Table label={`Hearts of artery ${m.id}`} head={["Heart", "Endpoint", "Status"]}>
                      {m.hearts.map(r => {
                        const p = state.peers.find(x => x.address === r.address);
                        return (
                          <tr key={r.address} role="row">
                            <Cell>
                              <Code>{r.address}</Code>
                            </Cell>
                            <Cell label="Endpoint">
                              {r.stableEndpoints.map(e => (
                                <div>
                                  <Code>{e}</Code>
                                </div>
                              ))}
                            </Cell>
                            <Cell label="Status">
                              {state.problem ? (
                                "Unknown"
                              ) : r.address === status().address ? (
                                HERE
                              ) : p && p.online ? (
                                <span className="num">{`Online · ${delay(p)}`}</span>
                              ) : (
                                "Offline"
                              )}
                            </Cell>
                          </tr>
                        );
                      })}
                    </Table>
                  )}
                  {mayChange() && (
                    <>
                      <div className="row">{press}</div>
                      {asks}
                    </>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ) : (
        <div className="blank">
          <h2>No arteries</h2>
          <p>To use the hearts of someone else, ask them for the artery ID and a source. You can also run your own.</p>
          <ArterySteps />
        </div>
      )}
    </>
  );
}
