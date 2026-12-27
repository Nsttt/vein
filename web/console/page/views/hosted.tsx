import { Link } from "@tanstack/react-router";
import type { Network } from "../api";
import { adopt, ask, run, wrong } from "../ask";
import { Cell, Code, Copied, Field, Form, LabelOf, Listed, Pick, Submit, Table } from "../parts";
import { go } from "../place";
import { drafts, draw, full, isAdmin, mayChange, modern, ofSome, state, typed } from "../state";
import { cidr, clean, names, overlap, sharing, tidy } from "../text";
import { CopiesPart } from "./copies";
import { LogPart } from "./log";
import { StartPart } from "./network/rules";
import { getsIn } from "./network/settings";

let proposal = "";

/** A private range that nothing we know of uses. */
function freeRange() {
  const taken = (r: string) => sharing(r).length > 0 || state.hosted.some(n => n.routes.some(x => !x.target.endsWith("/0") && overlap(cidr(r), cidr(x.target))));
  for (let i = 0; !proposal || (i < 500 && taken(proposal)); i++) {
    const [a, b] = crypto.getRandomValues(new Uint8Array(2));
    proposal = `10.${a}.${b}.0/24`;
  }
  return proposal;
}

function CreateForm() {
  const with_ = drafts.has("new-self") ? drafts.get("new-self") as boolean : true,
    closed = drafts.get("new-start") === "closed",
    range = freeRange(),
    clash = sharing(typed("new-range", range));
  return (
    <Form
      id="new"
      onSend={() =>
        run(
          "new",
          async () => {
            const name = typed("new-name").trim(),
              about = typed("new-about").trim();
            if (!name) throw wrong("Give the network a name.", "new-name");
            const made = await ask<Network>("POST", "/controller/network", {
              name,
              subnet: typed("new-range", range).trim(),
              private: true,
              ...(about && { description: about }),
              ...(closed && { rules: ["drop"] }),
            });
            if (full() && with_) await adopt(made.id);
            await go(`/hosted/${made.id}`);
          },
          "The network is ready. Give its invite to the machines that should join.",
          ["new-name", "new-about", "new-range", "new-self", "new-start"],
          "title",
        )
      }>
      <div className="fields">
        <Field form="new" id="new-name" label="Name" example="home" hint="Members see it." />
        <Field
          form="new"
          id="new-range"
          label="IPv4 range"
          mono
          saved={range}
          hint="Members get their addresses from it. Pick one that no network around you uses."
        />
        {modern() && <Field form="new" id="new-about" label="Description" lines hint="Only you see it. You can leave it empty." />}
      </div>
      {clash.length > 0 && (
        <p className="notice" role="status">
          {"This range overlaps with that of "}
          <Listed nets={clash} />. A machine that is on both can reach only one of them there.
        </p>
      )}
      {full() && (
        <Pick id="new-self" label="Also put the controller on this network" on={with_} onPick={on => { drafts.set("new-self", on); draw(); }} />
      )}
      {modern() && (
        <StartPart
          name="new-start"
          legend="Who reaches whom"
          closed={closed}
          hides={state.hosted.every(n => "hides" in n)}
          pick={on => {
            if (on) drafts.set("new-start", "closed");
            else drafts.delete("new-start");
            draw();
          }}
        />
      )}
      <Submit form="new" busy="Making it…">
        Make the network
      </Submit>
    </Form>
  );
}

export function HostedView() {
  const word = tidy(typed("find-net")),
    collate = names.compare;
  const list = state.hosted
    .filter(n => !word || `${n.name} ${n.id} ${n.subnet} ${n.description || ""}`.toLowerCase().includes(word))
    .sort((a, b) => collate(a.name, b.name));
  return (
    <>
      <div className="head">
        <h1 id="title" tabIndex={-1}>
          Networks
        </h1>
        <p className="soft">
          {ofSome()
            ? "The networks that you manage. There may be others here, which you do not see."
            : "The networks of this controller. It decides who is on them. While it is off they keep working, but nobody can be let in or put out."}
        </p>
      </div>
      {state.hosted.length > 10 && (
        <div className="fields">
          <Field form="find" id="find-net" label="Find a network" hint={`${list.length} of ${state.hosted.length} match.`} />
        </div>
      )}
      {list.length > 0 && (
        <div className="sized">
          <Table label="Networks" head={["Name", "Network ID", "Range", "Members", "Who gets in"]} className="nets">
            {list.map(n => (
              <tr key={n.id} role="row">
                <Cell>
                  <div className="stack">
                    <Link to="/hosted/$id" params={{ id: n.id }}>
                      <LabelOf n={n} />
                    </Link>
                    {n.description && <p className="note soft">{clean(n.description, 500, true)}</p>}
                  </div>
                </Cell>
                <Cell label="Network ID">
                  <Copied text={n.id} what="network ID" />
                </Cell>
                <Cell label="Range">
                  <Code>{n.subnet}</Code>
                  {sharing(n.subnet, n.id).length > 0 && <p className="clash">Overlaps with another</p>}
                </Cell>
                <Cell label="Members">
                  <span className="row num">
                    {`${n.authorizedMembers} in`}
                    {n.waitingMembers > 0 && <span className="count new">{`${n.waitingMembers} waiting`}</span>}
                  </span>
                </Cell>
                <Cell label="Who gets in">{getsIn(n)}</Cell>
              </tr>
            ))}
          </Table>
        </div>
      )}
      {!state.hosted.length && (
        <div className="blank">
          <h2>No networks yet</h2>
          <p>
            {ofSome()
              ? "An admin chooses the networks that you manage."
              : mayChange()
                ? "Make one below. It gets an invite that you give to other machines. Each of them asks to join, and you let it in here."
                : "An admin can make one here."}
          </p>
        </div>
      )}
      {state.handed.length > 0 && (
        <section>
          <h2>Handed over</h2>
          <p>
            Another node controls these now. This one sends members that still ask here to the new one, so keep it running until all of them have followed. The page of the new
            controller says who has not.
          </p>
          <Table label="Handed over" head={["Name", "Network ID", "Controller"]}>
            {state.handed.map(n => (
              <tr key={n.id} role="row">
                <Cell>
                  <LabelOf n={n} />
                </Cell>
                <Cell label="Network ID">
                  <Copied text={n.id} what="network ID" />
                </Cell>
                <Cell label="Controller">
                  <Copied text={n.controller} what="address of the controller" />
                </Cell>
              </tr>
            ))}
          </Table>
        </section>
      )}
      {isAdmin() && (
        <section>
          <h2>Make a network</h2>
          <CreateForm />
        </section>
      )}
      <CopiesPart />
      {!ofSome() && <LogPart id="all" title="Changes" about="Who changed what in all networks, also in those that are deleted." />}
    </>
  );
}
