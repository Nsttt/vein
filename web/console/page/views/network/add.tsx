import type { ReactNode } from "react";
import type { Member, Network, SecretInvite, Ticket } from "../../api";
import { ask, memberPath, run, wrong } from "../../ask";
import { Button, Cell, Code, Command, ErrorLine, Field, Fold, Form, Input, Named, Pick, Submit, Table } from "../../parts";
import { busy, drafts, draw, greeted, liking, mayChange, modern, open, secrets, state, status, type System, typed } from "../../state";
import { ADDRESS, clean, plural, seen, tidy } from "../../text";
import { asksFirst } from "./settings";
import { isCrowded } from "./waiting";

const SYSTEMS = {
  linux: {
    name: "Linux",
    install: "sudo apt install ./vein*.deb",
    hint: [
      "On Debian and Ubuntu. A server needs only the file that starts with vein_. Elsewhere unpack the .tar.gz and run ",
      <Code>sudo ./install.sh</Code>,
      ".",
    ],
    sudo: "sudo ",
  },
  mac: { name: "macOS", install: "sudo installer -pkg vein-*.pkg -target /", hint: "In the Terminal.", sudo: "sudo " },
  windows: {
    name: "Windows",
    install: "powershell -ExecutionPolicy Bypass -File install.ps1",
    hint: "Unpack the .zip first. All of this needs a PowerShell that you opened with “Run as administrator”.",
    sudo: "",
  },
};

/** People paste this into a shell as root, so it has to look exactly like what it should be. */
const isSeed = (t: any) => /^[0-9A-Za-z+/=_-]{16,200}@[0-9A-Za-z.:[\]-]{1,253}:\d{1,5}$/.test(t);

const isInvite = (t: string) =>
  /^(?:vein1|vein2(?=.*\/[0-9a-z]{154}\/$))\/[0-9a-z]{20}\/(aorta\/[0-9a-z]{16}|[0-9a-z]{16}\/[0-9a-z]{16,200}@[0-9A-Za-z.:[\]-]{1,253}:\d{1,5})\/([0-9a-z]{154}\/)?$/.test(
    t,
  );

const isSecret = (t: any) =>
  /^vein[12]-secret\/[0-9a-z]{20}\/[0-9a-z]{26}\//.test(t) && isInvite(t.replace(/^(vein[12])-secret(\/[0-9a-z]{20})\/[0-9a-z]{26}\//, "$1$2/"));

/** What only an administrator of the machine may do: the page cannot know that it is the owner who clicks. */
export const OnNode = ({ id, line }: { id: string; line: string }) => (
  <>
    <Command id={id} text={`docker compose exec node vein ${line}`} />
    <p className="hint">
      {"Without the container, run "}
      <code>{`${state.system === "windows" ? "" : "sudo "}vein ${line}`}</code>
      {" there."}
    </p>
  </>
);

/** Why there is no invite, and how to change that. */
const NoInvite = () => (
  <div className="notice">
    <p>
      <strong>{"There is no invite yet, because this controller has no list of hearts. "}</strong>A new machine has to know a heart that the controller knows
      too. Without one the two never find each other.
    </p>
    <ArterySteps />
  </div>
);

/** For a node from before invites. */
function GraftStep({ sudo }: { sudo: string }) {
  if (state.ways === null)
    return <p>{modern() ? "Asking the node how…" : "The node is too old to say how. Graft the new machine to the same artery as this controller."}</p>;
  const good = state.ways
    .filter(w => ADDRESS.test(w.id))
    .map(w => ({ id: w.id, seed: w.seeds.find(isSeed) }))
    .filter(w => w.seed);
  if (!good.length) return <NoInvite />;
  return good.map((w, i) => (
    <div key={w.id} className="stack">
      {i > 0 && <p className="soft">Or this one. One of them is enough.</p>}
      <Command id={`copy-graft-${w.id}`} text={`${sudo}vein graft ${w.id} ${w.seed}`} />
    </div>
  ));
}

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
    <Fold name="artery" className="how" title="How to get a heart">
      <h3>This controller is a heart itself</h3>
      <p>
        {"If the machine it runs on has a public address, put that into the file "}
        <code>.env</code>
        {" beside "}
        <code>compose.yaml</code>, and start the container again. Port 9797 has to be open there for UDP and TCP.
      </p>
      <ol className="steps">
        {step("The address, as other machines reach it.", "VEIN_HEART=PUBLIC-ADDRESS:9797")}
        {step("Start again.", "docker compose up -d", "This page continues by itself after that.", "copy-artery-up")}
      </ol>
      <h3>A server of its own is the heart</h3>
      <p>
        Do this on a Linux server that has a public address and runs Vein, with the same port open. Then somebody who breaks into the heart cannot change your
        networks.
      </p>
      <ol className="steps">
        {step("Make the artery. Put the public address of the server here.", "sudo vein artery init PUBLIC-ADDRESS:9797", <>
          {"It writes "}<code>artery.json</code>{", your list of hearts, and "}<code>artery-next.json</code>
          , the key that signs the next version of it. Copy the two to safe places, not the same one, and delete them here when you are done.
        </>)}
        {step(
          "Sign it. This prints the ID of the artery, and the command for all other machines.",
          "sudo vein artery sign artery.json",
          null,
          "copy-artery-sign",
        )}
        {step("Put the signed file where the server looks for it.", "sudo mv *.artery /var/lib/vein/arteries.d/", null, "copy-artery-move")}
        {step("Let the server use it, with the ID that you got.", "sudo vein graft ID")}
        {step(
          "Tell this controller, with the command that signing printed.",
          "docker compose exec node vein graft ID KEY@PUBLIC-ADDRESS:9797",
          "This page continues by itself after that.",
        )}
      </ol>
    </Fold>
  );
}

/** Invites that let a machine in without anybody's click. What makes one good is said only once. */
function SecretPart({ n, sudo }: { n: Network; sudo: string }) {
  if (!mayChange() || !n.tickets) return null;
  const id = `ticket-${n.id}`,
    path = `/controller/network/${n.id}/ticket`,
    name = `ticket-name-${n.id}`,
    many = `ticket-many-${n.id}`,
    once = !drafts.get(many),
    made = secrets.get(n.id);
  const pick = (value: boolean, label: string, hint: string) => (
    <Pick id={`${many}-${value}`} group={many} label={label} hint={hint} on={once !== value} onPick={() => { drafts.set(many, value); draw(); }} />
  );
  const make = () =>
    run(
      id,
      async () => {
        const called = typed(name).trim(),
          t = await ask<SecretInvite>("POST", path, once ? { once, ...(called && { name: called }) } : { once });
        if (!isSecret(t.invite)) throw wrong("The node gave an invite that makes no sense.", "");
        secrets.set(n.id, t);
      },
      "The invite is ready. Copy it now.",
      [name, many],
      `copy-secret-${n.id}`,
    );
  const gone = `ticket-gone-${n.id}`,
    back = (t: Ticket) => run(gone, () => ask("DELETE", `${path}/${t.id}`), "Taken back. Nobody gets in with it any more.", [], `${id}-title`);
  return (
    <div className="stack secret-invites">
      <h3 id={`${id}-title`} tabIndex={-1}>
        Or give it an invite that lets it in by itself
      </h3>
      <p className="soft">For a machine that nobody sits at. This one is a secret: whoever has it gets into the network, without asking anybody.</p>
      {made ? (
        <div className="notice" role="group" aria-label="The secret invite">
          <p role="status">
            <strong>{"Keep this secret. "}</strong>
            {`${made.once ? "The first machine that uses it" : "Every machine that uses it"} is in, until ${new Date(made.until).toLocaleString()}. It is not shown again.`}
          </p>
          <Command id={`copy-secret-${n.id}`} text={made.invite} what="secret invite" />
          <p>Paste it into the app, or run this on a server:</p>
          <Command id={`copy-secret-join-${n.id}`} text={`${sudo}vein join ${made.invite}`} />
          <div className="row">
            <Button
              onPress={() => {
                secrets.delete(n.id);
                state.focusNext = `${id}-title`;
                draw();
              }}
              id={`${id}-close`}
              about=", hide the invite">
              I have it
            </Button>
          </div>
        </div>
      ) : (
        <Form id={id} onSend={make}>
          <fieldset className="ticks">
            <legend className="unseen">Who it is for</legend>
            {pick(false, "One machine", "It works once, within 7 days.")}
            {pick(true, "All that come within an hour", "For setting up many at once.")}
          </fieldset>
          {once && (
            <div className="fields">
              <Field form={id} id={name} label="Name for the machine" hint="All members see it. You can leave it empty." />
            </div>
          )}
          <div className="row">
            <Submit form={id} busy="Making it…" ready={false}>Make a secret invite</Submit>
          </div>
        </Form>
      )}
      {n.tickets.length > 0 && (
        <Table label="Secret invites that still work" head={["For", "Works until", "Made by", ""]}>
          {n.tickets.map(t => (
            <tr key={t.id} role="row">
              <Cell label="For">
                {t.once ? seen(t.name) ? <Named>{t.name}</Named> : "One machine" : `All that come. ${plural(t.used, "machine", "machines")} so far`}
              </Cell>
              <Cell label="Works until">{new Date(t.until).toLocaleString()}</Cell>
              <Cell label="Made by">
                <Named>{t.by}</Named>
              </Cell>
              <td className="act" role="cell">
                <Button
                  onPress={() => back(t)}
                  className="small"
                  busy={busy.has(gone)}
                  about={`the invite for ${t.once ? (seen(t.name) ? clean(t.name) : "one machine") : "all that come"}`}>
                  Take back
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
        Add a machine
      </h2>
      <fieldset className="row systems">
        <legend className="unseen">System of the new machine</legend>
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
          <p>Install Vein on it, if it is not there yet.</p>
          <Command id="copy-install" text={s.install} />
          <p className="hint">{s.hint}</p>
        </li>
        {n.invite !== undefined ? (
          <li>
            {isInvite(n.invite) ? (
              <>
                <p>
                  {"Give it this invite. On that machine, click the Vein icon, then "}
                  <strong>Join a network</strong>, and paste it.
                </p>
                <Command id="copy-invite" text={n.invite} what="invite" />
                <p className="hint">It is the same for every machine, and no secret.</p>
                <Fold name="terminal" className="how" title="Without the icon, on a server">
                  <Command id="copy-join" text={`${s.sudo}vein join ${n.invite}`} />
                </Fold>
              </>
            ) : (
              <NoInvite />
            )}
          </li>
        ) : (
          <>
            <li key="graft">
              <p>Tell it how to find this controller. Each machine needs this once.</p>
              <GraftStep sudo={s.sudo} />
            </li>
            <li key="join">
              <p>Join the network.</p>
              <Command id="copy-join" text={`${s.sudo}vein join ${n.id}`} />
            </li>
          </>
        )}
        <li>
          <p>
            {!asksFirst(n)
              ? "It gets in at once, and appears below."
              : mayChange()
                ? "It appears on this page within a minute. Let it in."
                : "It waits on this page until an admin lets it in."}
          </p>
        </li>
      </ol>
      <SecretPart n={n} sudo={s.sudo} />
      {mayChange() && modern() && (asksFirst(n) || isCrowded(n)) && (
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
                      ? "Type the address of the machine."
                      : at.length === 20
                        ? "This is the ID of a network. The address of a machine has 16 characters."
                        : at.length === 16
                          ? "This is not an address. Those have digits and small letters, but no i, l, o or u."
                          : `An address has 16 characters. This has ${at.length}.`,
                    who,
                  );
                if (list && list.some(m => m.address === at && m.authorized)) throw wrong("This machine is a member already.", who);
                return ask<Member>("POST", memberPath(n.id, at), { authorized: true, ...(called && { name: called }) });
              },
              x => `${x.name ? clean(x.name) : x.address} can join now, and gets ${x.ipAssignments[0]}.`,
              [who, name],
              who,
            )
          }>
          <h3>Or let it in before it asks</h3>
          <div className="fields">
            <Field
              form={early}
              id={who}
              label="Address of the machine"
              mono
              hint={
                <>
                  {"16 characters. The menu of its icon has it, and so does "}
                  <code>vein id</code>.
                </>
              }
            />
            <Field form={early} id={name} label="Name for it" hint="All members see it. You can leave it empty." />
          </div>
          <Submit form={early} busy="Letting it in…" ready={drafts.has(who)}>
            Let it in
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
      Add a machine
    </Button>
  );
}
