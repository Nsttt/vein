import { Link } from "@tanstack/react-router";
import type { Network } from "../api";
import { adopt, ask, run, wrong } from "../ask";
import { Cell, Clash, Code, Copied, Field, Form, LabelOf, Pick, Submit, Table } from "../parts";
import { go } from "../place";
import { drafts, draw, full, isAdmin, mayChange, ofSome, state, typed } from "../state";
import { cidr, clean, names, overlap, sharing, tidy } from "../text";
import { BackupsPart } from "./backups";
import { LogPart } from "./log";
import { StartPart } from "./network/rules";
import { accessOf } from "./network/settings";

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
    range = freeRange();
  return (
    <Form
      id="new"
      onSend={() =>
        run(
          "new",
          async () => {
            const name = typed("new-name").trim(),
              about = typed("new-about").trim();
            if (!name) throw wrong("Enter a name.", "new-name");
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
          "Network created",
          ["new-name", "new-about", "new-range", "new-self", "new-start"],
          "title",
        )
      }>
      <div className="fields">
        <Field form="new" id="new-name" label="Name" example="home" hint="Visible to members." />
        <Field
          form="new"
          id="new-range"
          label="IPv4 range"
          mono
          saved={range}
          hint="Suggested. Must not overlap with your LANs."
        />
        <Field form="new" id="new-about" label="Description (optional)" lines hint="Not visible to members." />
      </div>
      <Clash nets={sharing(typed("new-range", range))} />
      {full() && (
        <Pick id="new-self" label="Add the controller to this network" on={with_} onPick={on => { drafts.set("new-self", on); draw(); }} />
      )}
      <StartPart
        name="new-start"
        legend="Traffic between members"
        closed={closed}
        hides
        pick={on => {
          if (on) drafts.set("new-start", "closed");
          else drafts.delete("new-start");
          draw();
        }}
      />
      <Submit form="new" busy="Creating…">
        Create network
      </Submit>
    </Form>
  );
}

export function HostedView() {
  const word = tidy(typed("find-net")),
    collate = names.compare;
  const list = state.hosted
    .filter(n => !word || `${n.name} ${n.id} ${n.subnet} ${n.description}`.toLowerCase().includes(word))
    .sort((a, b) => collate(a.name, b.name));
  return (
    <>
      <div className="head">
        <h1 id="title" tabIndex={-1}>
          Networks
        </h1>
        <p className="soft">
          {ofSome()
            ? "Networks assigned to you."
            : "Networks managed by this controller. They keep working while it is offline, but cannot be changed."}
        </p>
      </div>
      {state.hosted.length > 10 && (
        <div className="fields">
          <Field form="find" id="find-net" label="Search networks" hint={`${list.length} of ${state.hosted.length}`} />
        </div>
      )}
      {list.length > 0 && (
        <div className="sized">
          <Table label="Networks" head={["Name", "Network ID", "IPv4 range", "Members", "Access"]} className="nets">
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
                <Cell label="IPv4 range">
                  <Code>{n.subnet}</Code>
                  {sharing(n.subnet, n.id).length > 0 && <p className="clash">Overlaps with another network</p>}
                </Cell>
                <Cell label="Members">
                  <span className="row num">
                    {n.authorizedMembers}
                    {n.waitingMembers > 0 && <span className="count new">{`${n.waitingMembers} pending`}</span>}
                  </span>
                </Cell>
                <Cell label="Access">{accessOf(n)}</Cell>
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
              ? "An admin assigns networks to you."
              : mayChange()
                ? "Create one below, then share its invite."
                : "An admin can create one."}
          </p>
        </div>
      )}
      {state.handed.length > 0 && (
        <section>
          <h2>Handed over</h2>
          <p>
            Managed by another controller now. Keep this one running until all members have switched. The new controller lists those that have not.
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
                  <Copied text={n.controller} what="controller address" id={`copy-controller-${n.id}`} />
                </Cell>
              </tr>
            ))}
          </Table>
        </section>
      )}
      {isAdmin() && (
        <section>
          <h2>Create network</h2>
          <CreateForm />
        </section>
      )}
      <BackupsPart />
      {!ofSome() && <LogPart id="all" about="All networks, including deleted ones." />}
    </>
  );
}
