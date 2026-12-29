import type { ReactNode } from "react";
import type { Member, Network, Ticket, TicketInvite } from "../../api";
import { ask, memberPath, run, wrong } from "../../ask";
import { Button, Cell, Code, Command, ErrorLine, Field, Fold, Form, Input, Named, Pick, Submit, Table } from "../../parts";
import { busy, drafts, draw, greeted, issued, liking, mayChange, open, state, status, type System, typed } from "../../state";
import { ADDRESS, clean, seen, tidy, whoIs } from "../../text";
import { asksFirst } from "./settings";
import { isCrowded } from "./waiting";

const SYSTEMS = {
  linux: {
    name: "Linux",
    install: "sudo apt install ./vein*.deb",
    hint: [
      "For Debian and Ubuntu. Servers only need the file that starts with vein_. On other systems, unpack the .tar.gz and run ",
      <Code>sudo ./install.sh</Code>,
      ".",
    ],
    sudo: "sudo ",
  },
  mac: { name: "macOS", install: "sudo installer -pkg vein-*.pkg -target /", hint: "Run this in Terminal.", sudo: "sudo " },
  windows: {
    name: "Windows",
    install: "powershell -ExecutionPolicy Bypass -File install.ps1",
    hint: "Unpack the .zip first. Open PowerShell with “Run as administrator” for all commands.",
    sudo: "",
  },
};

/** People paste this into a shell as root, so it has to look exactly like what it should be. */
const isInvite = (t: string) =>
  /^(?:vein1|vein2(?=.*\/[0-9a-z]{154}\/$))\/[0-9a-z]{20}\/(aorta\/[0-9a-z]{16}|[0-9a-z]{16}\/[0-9a-z]{16,200}@[0-9A-Za-z.:[\]-]{1,253}:\d{1,5})\/([0-9a-z]{154}\/)?$/.test(
    t,
  );

const hasTicket = (t: any) =>
  /^vein[12]-secret\/[0-9a-z]{20}\/[0-9a-z]{26}\//.test(t) && isInvite(t.replace(/^(vein[12])-secret(\/[0-9a-z]{20})\/[0-9a-z]{26}\//, "$1$2/"));

/** What only an administrator of the machine may do: the page cannot know that it is the owner who clicks. */
export const OnNode = ({ id, line }: { id: string; line: string }) => (
  <>
    <Command id={id} text={`docker compose exec node vein ${line}`} />
    <p className="hint">
      {"Without the container: "}
      <code>{`${state.system === "windows" ? "" : "sudo "}vein ${line}`}</code>
    </p>
  </>
);

/** Why there is no invite, and how to change that. */
const NoInvite = () => (
  <div className="notice">
    <p>
      <strong>{"No invite available. "}</strong>This controller has no hearts. New machines find it through a heart that both know.
    </p>
    <ArterySteps />
  </div>
);

/** How to get an artery. Its key belongs into a safe place and not into a browser, so this page cannot make one. */
export function ArterySteps() {
  const step = (text: string, line: string, hint?: ReactNode, id?: string) => (
    <li>
      <p>{text}</p>
      {id ? (
        <Command id={id} text={line} />
      ) : (
        <pre tabIndex={0} aria-label="Command">
          {line}
        </pre>
      )}
      {hint && <p className="hint">{hint}</p>}
    </li>
  );
  return (
    <Fold name="artery" className="how" title="Set up a heart">
      <h3>Use this controller as a heart</h3>
      <p>
        {"Requires a public address, with port 9797 open for UDP and TCP. Set the address in "}
        <code>.env</code>
        {" next to "}
        <code>compose.yaml</code>.
      </p>
      <ol className="steps">
        {step("Set the public address.", "VEIN_HEART=PUBLIC-ADDRESS:9797")}
        {step("Restart the container.", "docker compose up -d", "This page updates automatically.", "copy-artery-up")}
      </ol>
      <h3>Use a separate server</h3>
      <p>
        Requires a Linux server with Vein and a public address, with port 9797 open for UDP and TCP. If that server is compromised, your networks cannot be
        changed from there.
      </p>
      <ol className="steps">
        {step("On the server, create the artery with its public address.", "sudo vein artery init PUBLIC-ADDRESS:9797", <>
          {"Writes "}<code>artery.json</code>{", your list of hearts, and "}<code>artery-next.json</code>
          , the key that signs its next version. When you are done, move them to two separate safe places.
        </>)}
        {step(
          "Sign it. This prints the ID of the artery and the command for other machines.",
          "sudo vein artery sign artery.json",
          null,
          "copy-artery-sign",
        )}
        {step("Install the signed file on the server.", "sudo mv *.artery /var/lib/vein/arteries.d/", null, "copy-artery-move")}
        {step("Add the artery on the server, with the printed ID.", "sudo vein graft ID")}
        {step(
          "Add it on this controller, with the printed command.",
          "docker compose exec node vein graft ID KEY@PUBLIC-ADDRESS:9797",
          "This page updates automatically.",
        )}
      </ol>
    </Fold>
  );
}

/** Pre-approved invites, with which a machine joins without anybody's click. The ticket in one is said only once. */
function TicketPart({ n, sudo }: { n: Network; sudo: string }) {
  if (!mayChange()) return null;
  const id = `ticket-${n.id}`,
    path = `/controller/network/${n.id}/ticket`,
    name = `ticket-name-${n.id}`,
    many = `ticket-many-${n.id}`,
    once = !drafts.get(many),
    made = issued.get(n.id);
  const pick = (value: boolean, label: string, hint: string) => (
    <Pick id={`${many}-${value}`} group={many} label={label} hint={hint} on={once !== value} onPick={() => { drafts.set(many, value); draw(); }} />
  );
  const make = () =>
    run(
      id,
      async () => {
        const called = typed(name).trim(),
          t = await ask<TicketInvite>("POST", path, once ? { once, ...(called && { name: called }) } : { once });
        if (!hasTicket(t.invite)) throw wrong("The node returned an invalid invite.", "");
        issued.set(n.id, t);
      },
      "Invite created",
      [name, many],
      `copy-ticket-${n.id}`,
    );
  const gone = `ticket-gone-${n.id}`,
    revoke = (t: Ticket) => run(gone, () => ask("DELETE", `${path}/${t.id}`), "Invite revoked", [], `${id}-title`);
  return (
    <div className="stack ticket-invites">
      <h3 id={`${id}-title`} tabIndex={-1}>
        Pre-approved invite
      </h3>
      <p className="soft">Joins without approval. Share it like a password.</p>
      {made ? (
        <div className="notice" role="group" aria-label="New pre-approved invite">
          <p role="status">
            <strong>{"Copy this invite now. "}</strong>
            {`It is not shown again. ${made.once ? "Single use" : "Unlimited uses"} · Expires ${new Date(made.until).toLocaleString()}`}
          </p>
          <Command id={`copy-ticket-${n.id}`} text={made.invite} what="pre-approved invite" />
          <p>Paste it in the app, or run this on a server:</p>
          <Command id={`copy-ticket-join-${n.id}`} text={`${sudo}vein join ${made.invite}`} />
          <div className="row">
            <Button
              onPress={() => {
                issued.delete(n.id);
                state.focusNext = `${id}-title`;
                draw();
              }}
              id={`${id}-close`}
              about=", hide the invite">
              Done
            </Button>
          </div>
        </div>
      ) : (
        <Form id={id} onSend={make}>
          <fieldset className="ticks">
            <legend className="unseen">Uses</legend>
            {pick(false, "Single use", "Expires in 7 days.")}
            {pick(true, "Unlimited uses", "Expires in 1 hour.")}
          </fieldset>
          {once && (
            <div className="fields">
              <Field form={id} id={name} label="Machine name (optional)" hint="Visible to members." />
            </div>
          )}
          <div className="row">
            <Submit form={id} busy="Creating…" ready={false}>Create invite</Submit>
          </div>
        </Form>
      )}
      {n.tickets.length > 0 && (
        <Table label="Pre-approved invites" head={["Invite", "Expires", "Created by", ""]}>
          {n.tickets.map(t => (
            <tr key={t.id} role="row">
              <Cell label="Invite">
                {t.once ? seen(t.name) ? <Named>{t.name}</Named> : "Single use" : `Unlimited uses · ${t.used} joined`}
              </Cell>
              <Cell label="Expires">{new Date(t.until).toLocaleString()}</Cell>
              <Cell label="Created by">
                <Named>{t.by}</Named>
              </Cell>
              <td className="act" role="cell">
                <Button
                  onPress={() => revoke(t)}
                  className="small"
                  busy={busy.has(gone)}
                  about={`the ${t.once ? (seen(t.name) ? `invite for ${clean(t.name)}` : "single-use invite") : "invite with unlimited uses"}`}>
                  Revoke
                </Button>
              </td>
            </tr>
          ))}
        </Table>
      )}
      <ErrorLine form={gone} />
    </div>
  );
}

const addId = (n: Network) => `add-${n.id}`;

export function AddPart({ n, list }: { n: Network; list: Member[] | null }) {
  const id = addId(n),
    early = `early-${n.id}`,
    who = `early-address-${n.id}`,
    name = `early-name-${n.id}`,
    s = SYSTEMS[state.system];
  // A network with nobody on it needs this first.
  if (!greeted.has(n.id) && list) {
    greeted.add(n.id);
    if (!list.some(m => m.address !== status().address)) open.add(id);
  }
  if (!open.has(id)) return null;
  return (
    <section id={id} className="add">
      <h2 id={`${id}-title`} tabIndex={-1}>
        Add machine
      </h2>
      <fieldset className="row systems">
        <legend className="unseen">Operating system</legend>
        {Object.entries(SYSTEMS).map(([key, x]) => (
          <span key={key} className="pick">
            <Input
              type="radio"
              name="system"
              id={`system-${key}`}
              checked={key === state.system}
              onChange={() => {
                state.system = key as System;
                liking.set("system", key);
                draw();
              }}
            />
            <label htmlFor={`system-${key}`}>{x.name}</label>
          </span>
        ))}
      </fieldset>
      <ol className="steps">
        <li>
          <p>Install Vein on the machine.</p>
          <Command id="copy-install" text={s.install} />
          <p className="hint">{s.hint}</p>
        </li>
        <li>
          {isInvite(n.invite) ? (
            <>
              <p>
                {"Open the Vein app there, choose "}
                <strong>Join a network</strong> and paste this invite.
              </p>
              <Command id="copy-invite" text={n.invite} what="invite" />
              <p className="hint">{asksFirst(n) ? "Requires approval. The same for all machines, and not a secret." : "Anyone with this invite can join. The same for all machines."}</p>
              <Fold name="terminal" className="how" title="Command line">
                <Command id="copy-join" text={`${s.sudo}vein join ${n.invite}`} />
              </Fold>
            </>
          ) : (
            <NoInvite />
          )}
        </li>
        <li>
          <p>
            {!asksFirst(n)
              ? "The machine joins at once and appears below."
              : mayChange()
                ? "Approve the machine on this page. It appears within a minute."
                : "An admin approves the machine on this page."}
          </p>
        </li>
      </ol>
      <TicketPart n={n} sudo={s.sudo} />
      {mayChange() && (asksFirst(n) || isCrowded(n)) && (
        <Form
          id={early}
          onSend={() =>
            run(
              early,
              async () => {
                const at = tidy(typed(who)),
                  called = typed(name).trim();
                if (!ADDRESS.test(at))
                  throw wrong(
                    !at
                      ? "Enter the address of the machine."
                      : at.length === 20
                        ? "This is a network ID. Machine addresses have 16 characters."
                        : at.length === 16
                          ? "Invalid address. The letters i, l, o and u are not used."
                          : `Machine addresses have 16 characters. This has ${at.length}.`,
                    who,
                  );
                if (list && list.some(m => m.address === at && m.authorized)) throw wrong("This machine is already a member.", who);
                return ask<Member>("POST", memberPath(n.id, at), { authorized: true, ...(called && { name: called }) });
              },
              x => `Approved ${whoIs(x)} · ${x.ipAssignments[0]}`,
              [who, name],
              who,
            )
          }>
          <h3>Approve by address</h3>
          <p className="soft">For a machine that has not joined yet.</p>
          <div className="fields">
            <Field
              form={early}
              id={who}
              label="Machine address"
              mono
              hint={
                <>
                  {"16 characters, shown in the app and by "}
                  <code>vein id</code>.
                </>
              }
            />
            <Field form={early} id={name} label="Machine name (optional)" hint="Visible to members." />
          </div>
          <Submit form={early} busy="Approving…" ready={drafts.has(who)}>
            Approve
          </Submit>
        </Form>
      )}
    </section>
  );
}

export function AddButton({ n }: { n: Network }) {
  const id = addId(n),
    on = open.has(id);
  return (
    <Button
      onPress={() => {
        if (on) open.delete(id);
        else {
          open.add(id);
          state.focusNext = `${id}-title`;
        }
        draw();
      }}
      id={`${id}-button`}
      className={on ? undefined : "main"}
      expanded={on}>
      Add machine
    </Button>
  );
}
