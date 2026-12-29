import { Fragment } from "react";
import type { Member, Network } from "../../api";
import { ask, run, wrong } from "../../ask";
import { Button, careful, Code, Command, Copied, Field, Form, LabelOf, State, When } from "../../parts";
import { go } from "../../place";
import { busy, drafts, draw, errors, isAdmin, mayChange, state, status, typed } from "../../state";
import { clean, plural, seen, tidy, whoIs } from "../../text";
import { OnNode } from "./add";
import { Line, Row, ToSetting } from "./row";

/** Who may give the network another controller. Without a key for that, a stolen or lost controller is the end of it. */
export function HandoverRow({ n, list }: { n: Network; list: Member[] }) {
  const sudo = state.system === "windows" ? "" : "sudo ",
    // Whoever takes over needs the whole list, and where members are hidden each has only a part.
    nobody = n.hides && !list.some(m => m.canTakeOver),
    chosen = list.find(m => m.whole);
  const now = n.handoverKey ? (
    <>
      <span>Set</span>
      <Copied text={n.handoverKey} what="handover key" />
      {!!n.handovers && <p className="hint">{`Handed over ${n.handovers === 1 ? "once" : `${n.handovers} times`}`}</p>}
      {nobody && (
        <p className="hint">
          {chosen ? `No member can take over until ${whoIs(chosen)} has received the whole member list.` : "No member can take over. None has the whole member list."}
        </p>
      )}
    </>
  ) : (
    <>
      <span>
        <State kind="bad">Not set</State>
      </span>
      <p className="hint">
        If this controller is lost, all machines have to join a new network.
        {!isAdmin() && " An administrator of the controller can create a key."}
      </p>
    </>
  );
  return (
    <Row n={n} what="handover" name="Handover key" now={() => now} change={isAdmin() && (n.handoverKey ? "How to use" : "Create")} about="handover key">
      <p className="soft">Moves the network to a new controller if this one is lost or stolen. The network ID stays the same, and members switch automatically.</p>
      {n.handoverKey ? (
        <div className="stack">
          {nobody && !chosen && (
            <p>The next controller needs the whole member list. Under “Edit” in the member list, turn on “Can take over the network” for one machine before you need it.</p>
          )}
          <p>{`Run this on the member that takes over${n.hides ? ". It needs the whole member list" : ""}. It prints the next steps.`}</p>
          <Command id={`copy-take-${n.id}`} text={`${sudo}vein net take ${n.id}`} />
        </div>
      ) : (
        <div className="stack">
          <p>
            Create a key on another machine, not on this controller. This prints a public key and writes the secret one to <Code>handover.json</Code>. Keep
            that file safe.
          </p>
          <Command id={`copy-heir-${n.id}`} text="vein handover init" />
          <p>
            Then set the public key on this controller. This needs the command line, because the key can take over the network for good. It cannot be changed
            later.
          </p>
          <OnNode id={`copy-name-heir-${n.id}`} line={`net handover ${n.id} vein-key1/…`} />
        </div>
      )}
    </Row>
  );
}

/** Two controllers with one key: this one has heard that the other is ahead, and waits to be told how to go on. */
export function RivalPart({ n }: { n: Network }) {
  if (!n.rival) return null;
  const answer = (with_: "theirs" | "ours", label: string, why: string, done: string) =>
    careful({
      id: `rival-${with_}`,
      label,
      why,
      yes: label,
      doing: "Saving…",
      act: () => run(`rival-${with_}`, () => ask("POST", `/controller/network/${n.id}/rival`, { with: with_ }), done, [], "title"),
    });
  return (
    <div className="notice stack">
      <p>
        <strong>Another controller uses the same key and has newer changes.</strong>
        {" Last change: "}
        <When at={n.rival.signed} />. Editing is locked until you choose which version to keep. Members stay connected and use the other version meanwhile.
      </p>
      {n.rival.known && n.rival.changes.length > 0 && (
        <>
          <p>Changes in the other version:</p>
          <ul>
            {n.rival.changes.map((c, i) => (
              <li key={String(i)}>{clean(c, 1000, true)}</li>
            ))}
          </ul>
        </>
      )}
      {n.rival.known && !n.rival.changes.length && <p>Both versions are the same.</p>}
      {!n.rival.known && (
        <p>{n.hides ? "Only a member with the whole member list can report the other version. None has yet." : "No member has reported the other version yet. This takes about a minute once one is online."}</p>
      )}
      {!isAdmin() ? (
        <p>Only admins can resolve this.</p>
      ) : (
        <>
          <p>Stop the other controller first. Only one of them may run.</p>
          {n.rival.known && (
            <div>
              {answer(
                "theirs",
                "Use other version",
                "Use the version of the other controller? Notes and machines approved by address on this controller are kept.",
                "Other version in use",
              )}
            </div>
          )}
          <div>
            {answer(
              "ours",
              "Keep this version",
              "Keep the version of this controller? Machines approved by the other one need approval again, and those it revoked regain access.",
              "This version kept",
            )}
          </div>
        </>
      )}
    </div>
  );
}

/** A restored network says when its backup was made, as long as nobody knows whether something is missing. */
export const RestoredPart = ({ n }: { n: Network }) =>
  !!n.backedUpAt &&
  !n.rival && (
    <div className="notice">
      <p>
        <strong>
          {"Restored from a backup made "}
          <When at={n.backedUpAt} />
          {". "}
        </strong>
        Later changes may be missing, until a member confirms that there are none.
      </p>
    </div>
  );

/** After a handover: how many still go by the controller before. */
export const FollowPart = ({ n }: { n: Network }) =>
  !!n.notFollowed && (
    <div className="notice">
      <p>
        <strong>{`${plural(n.notFollowed, "member has", "members have")} not switched to this controller yet. `}</strong>
        This controller took over the network and keeps trying to reach them. Offline machines switch when they are back online. Machines with an older Vein need
        an update.
      </p>
    </div>
  );

/** A machine that is there hears of it within seconds, and nobody has to know that it has not yet. */
const SOON = 15000;

/** Who was revoked, and the machines that may still talk to it: they have not said that they know. Only the last three, since whoever missed an earlier one has
 * missed those as well. While members were hidden that was not so, and the node names them itself. Those all stay. */
export function RevokedPart({ n, list }: { n: Network; list: Member[] | null }) {
  const late = (o: { revision: number; time: number; missedBy?: string[] }) =>
    (list || []).filter(m => (o.missedBy ? o.missedBy.includes(m.address) : m.mayMiss && m.mayMiss <= o.revision) && (!m.online || status().clock - o.time > SOON));
  const all = n.revoked.map(o => ({ o, by: late(o) })).filter(r => r.by.length), last = all.filter(r => !r.o.missedBy).slice(-3);
  const rows = all.filter(r => r.o.missedBy || last.includes(r)).reverse();
  if (!rows.length) return null;
  // One whose key was replaced has the name of the machine that has its place now.
  const called = (o: { address: string; name: string }) => (!seen(o.name) ? o.address : `${clean(o.name)}${list!.some(m => m.authorized && m.name === o.name) ? ` (${o.address})` : ""}`);
  return (
    <div className="notice">
      {rows.map(({ o, by }) => (
        <p key={o.address}>
          <strong>{`Access revoked for ${called(o)}, but ${plural(by.length, "machine", "machines")} may still connect to it: `}</strong>
          {by.slice(0, 5).map((m, i) => (
            <Fragment key={m.address}>
              {i > 0 && ", "}
              {whoIs(m)}
              {m.lastSeen ? <> (last seen <When at={m.lastSeen} />)</> : " (never seen)"}
            </Fragment>
          ))}
          {by.length > 5 && ` and ${by.length - 5} more`}.
        </p>
      ))}
      <p>
        {"This ends once they reach this controller or an up-to-date member. "}
        {!n.limitHours && mayChange() && (
          <>
            {"To disconnect machines that reach neither, set an "}
            <ToSetting n={n} what="limit">offline limit</ToSetting>.
          </>
        )}
      </p>
    </div>
  );
}

/** Deleting is for good, so it takes the name of the network and not only a second click. */
export function DeleteRow({ n }: { n: Network }) {
  // A name that nobody can see is not one to type.
  const id = `delete-${n.id}`,
    sure = `sure-${n.id}`,
    byName = Boolean(seen(n.name)),
    stop = () => {
      state.asking = "";
      drafts.delete(sure);
      errors.delete(id);
      state.focusNext = id;
      draw();
    };
  const asks = state.asking === id,
    start = () => {
      state.asking = id;
      errors.delete(id);
      state.focusNext = sure;
      draw();
    };
  return (
    <Line id="delete" name="Delete network" press={<Button onPress={asks ? stop : start} id={id} className="small" about="network" expanded={asks}>{asks ? "Close" : "Delete…"}</Button>}>
      {asks && (
        <div
          className="ask"
          role="group"
          aria-label="Delete network"
          onKeyDown={e => {
            if (e.key === "Escape") stop();
          }}>
          <Form
            id={id}
            onSend={() =>
              run(
                id,
                async () => {
                  const said = typed(sure).trim();
                  if (byName ? said !== n.name.trim() && said !== clean(n.name).trim() : tidy(said) !== n.id)
                    throw wrong(`${said ? "This is not" : "Enter"} the ${byName ? "name" : "ID"} of this network.`, sure);
                  await ask("DELETE", `/controller/network/${n.id}`);
                  await go("/hosted");
                },
                "Network deleted",
                [sure],
                "title",
              )
            }>
            <p>
              All members lose access. This cannot be undone. Machines that are offline now lose access when they reconnect, as long as this controller runs.
            </p>
            <div className="fields">
              <Field
                form={id}
                id={sure}
                label={byName ? "Network name" : "Network ID"}
                hint={
                  <>
                    {"Enter "}
                    <strong>
                      <LabelOf n={n} />
                    </strong>
                    {" to confirm."}
                  </>
                }
              />
            </div>
            <div className="row">
              <button type="submit" className="danger" aria-disabled={busy.has(id) ? true : undefined}>
                {busy.has(id) ? "Deleting…" : "Delete network"}
              </button>
              <Button onPress={stop} id={`${id}-no`}>
                Cancel
              </Button>
            </div>
          </Form>
        </div>
      )}
    </Line>
  );
}
