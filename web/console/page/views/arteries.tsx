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
          An artery is a list of hearts that somebody runs, perhaps you. Hearts are servers that introduce machines to each other. A machine grafted to an
          artery uses its hearts beside those it has.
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
                      ? `The ID of an artery has 16 characters. This ${id.length === 16 ? "has one that no ID has" : `has ${id.length}`}.`
                      : "Type the ID of the artery.",
                    "graft-id",
                  );
                return ask<Artery>("POST", `/artery/${id}`, seed ? { seed } : {});
              },
              m => (m.waiting ? "Asking for the artery. It appears below when it arrives." : "This machine is grafted to the artery now."),
              ["graft-id", "graft-seed"],
              "graft-id",
            )
          }>
          <div className="fields">
            <Field form="graft" id="graft-id" label="Artery ID" mono hint="16 characters." />
            <Field
              form="graft"
              id="graft-seed"
              label="Where to get it"
              mono
              wide
              example="KEY@HOST:PORT"
              hint={
                <>
                  {"One of its hearts, as "}
                  <Code>KEY@HOST:PORT</Code>. If this machine has a heart already, the address of the artery's heart is enough. Leave it empty if you put the
                  file into arteries.d.
                </>
              }
            />
          </div>
          <Submit form="graft" busy="Asking…">
            Graft
          </Submit>
        </Form>
      )}
      {state.arteries.length ? (
        <section>
          <h2 className="unseen">Arteries of this machine</h2>
          <ul className="items">
            {state.arteries.map(m => {
              const id = `sever-${m.id}`,
                [press, asks] = careful({
                  id: id,
                  label: "Stop using it",
                  why: "This machine forgets the artery and its hearts. Without another heart it cannot find other machines.",
                  yes: "Stop using it",
                  doing: "Stopping…",
                  act: () => run(id, () => ask("DELETE", `/artery/${m.id}`), "This machine is no longer grafted to the artery.", [], "graft-id"),
                  about: `artery ${m.id}`,
                });
              return (
                <li key={m.id}>
                  <div className="stack">
                    <h2>
                      {"Artery "}
                      <Code>{m.id}</Code>
                    </h2>
                    {m.waiting ? <Live kind="wait">Has not arrived yet</Live> : <Live kind="good">In use</Live>}
                  </div>
                  {m.waiting && (
                    <p className="notice">
                      {m.seed ? (
                        <>
                          {"Asking "}
                          <Code>{m.seed}</Code>
                          {" for it. Check that this machine is on, that UDP reaches it, and that it is grafted to the artery itself."}
                        </>
                      ) : (
                        "Nobody has been named to get it from. Name one of its hearts above."
                      )}
                    </p>
                  )}
                  {m.hearts.length > 0 && (
                    <Table label={`Hearts of artery ${m.id}`} head={["Heart", "Where", "Answers"]}>
                      {m.hearts.map(r => {
                        const p = state.peers.find(x => x.address === r.address);
                        return (
                          <tr key={r.address} role="row">
                            <Cell>
                              <Code>{r.address}</Code>
                            </Cell>
                            <Cell label="Where">
                              {r.stableEndpoints.map(e => (
                                <div>
                                  <Code>{e}</Code>
                                </div>
                              ))}
                            </Cell>
                            <Cell label="Answers">
                              {state.problem ? (
                                "Not known now"
                              ) : r.address === status().address ? (
                                HERE
                              ) : p && p.online ? (
                                <span className="num">{`Yes, in ${delay(p)}`}</span>
                              ) : (
                                "Not now"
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
          <p>If somebody runs hearts for you, they give you an ID and a place to get the artery from. You can also make one of your own.</p>
          <ArterySteps />
        </div>
      )}
    </>
  );
}
