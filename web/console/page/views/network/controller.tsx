import { Fragment } from "react";
import type { Member, Network } from "../../api";
import { ask, run, wrong } from "../../ask";
import { Button, careful, Command, Copied, Field, Form, LabelOf, State, When } from "../../parts";
import { go } from "../../place";
import { busy, drafts, draw, errors, isAdmin, mayChange, state, status, typed } from "../../state";
import { clean, nameOf, plural, seen, tidy, whoIs } from "../../text";
import { OnNode } from "./add";
import { Line, Row, ToSetting } from "./row";

/** Who may give the network another controller. Without a key for that, a stolen or lost controller is the end of it. */
export function LostRow({ n, list }: { n: Network; list: Member[] }) {
  const sudo = state.system === "windows" ? "" : "sudo ",
    // Whoever takes over needs the whole list, and where members are hidden each has only a part.
    nobody = n.hides && !list.some(m => m.canTakeOver),
    chosen = list.find(m => m.whole);
  const now = n.handoverKey ? (
    <>
      <span>There is a handover key</span>
      <Copied text={n.handoverKey} what="handover key" />
      {!!n.handovers && <p className="hint">{`Handed over ${n.handovers === 1 ? "once" : `${n.handovers} times`}`}</p>}
      {nobody && (
        <p className="hint">
          {chosen ? `${whoIs(chosen)} gets the whole list of members as soon as it is there. Until then none could take over.` : "No member has the whole list of members, so none could take over."}
        </p>
      )}
    </>
  ) : (
    <>
      <span>
        <State kind="bad">No handover key</State>
      </span>
      <p className="hint">
        Every machine would have to join a new network.
        {!isAdmin() && " Whoever runs the machine of the controller can make one."}
      </p>
    </>
  );
  return (
    <Row n={n} what="lost" name="If the controller is lost" now={() => now} change={isAdmin() && (n.handoverKey ? "How to use it" : "Make one")} about={n.handoverKey ? "the handover key" : "handover key"}>
      <p className="soft">A handover key gives the network another controller, also when this one is stolen. The ID of the network stays, and members follow by themselves.</p>
      {n.handoverKey ? (
        <div className="stack">
          {nobody && !chosen && (
            <p>A member of this network knows only of those that it sees, and whoever takes over has to know all. Choose one before you need it, under “More” in the list of members.</p>
          )}
          <p>{`To use it, pick a member that ${n.hides ? "has the whole list" : "is to be the controller"}, and run this there. It says how to go on:`}</p>
          <Command id={`copy-take-${n.id}`} text={`${sudo}vein net take ${n.id}`} />
        </div>
      ) : (
        <div className="stack">
          <p>
            Make one on another machine, never on this controller. This writes the file handover.json, which you keep secret and safe, and prints a line with
            the public key:
          </p>
          <Command id={`copy-heir-${n.id}`} text="vein handover init" />
          <p>
            Then name it where this controller runs, with that line in place of vein-key1/… The page cannot do it, because whoever has the key can take the
            network for good. It cannot be changed later, because members keep to the first one:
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
      yes: "Yes, go on",
      doing: "Going on…",
      act: () => run(`rival-${with_}`, () => ask("POST", `/controller/network/${n.id}/rival`, { with: with_ }), done, [], "title"),
    });
  return (
    <div className="notice stack">
      <p>
        <strong>Another controller has the same key as this one, and has signed something newer.</strong>
        {" That was "}
        <When at={n.rival.signed} />. Nothing can be changed here until you say how to go on. Members stay on the network meanwhile, with what the other one
        signed.
      </p>
      {n.rival.known && n.rival.changes.length > 0 && (
        <>
          <p>With that, this would be different here:</p>
          <ul>
            {n.rival.changes.map((c, i) => (
              <li key={String(i)}>{clean(c, 1000, true)}</li>
            ))}
          </ul>
        </>
      )}
      {n.rival.known && !n.rival.changes.length && <p>It says the same as this one has.</p>}
      {!n.rival.known && (
        <p>{n.hides ? "Only a member that has the whole list can say what is in it, and none has done so yet." : "No member has said yet what is in it. That takes a minute after one of them is on."}</p>
      )}
      {!isAdmin() ? (
        <p>Only an admin of all networks can go on here.</p>
      ) : (
        <>
          <p>Stop the other controller first. Only one of the two may run.</p>
          {n.rival.known && (
            <div>
              {answer(
                "theirs",
                "Go on with what the other one has",
                "This controller takes over all of it. Notes and expected machines that only this one knows stay.",
                "This controller goes on, with all that the other one had.",
              )}
            </div>
          )}
          <div>
            {answer(
              "ours",
              "Go on with what this one has",
              "Members go back to what this controller has. Whoever the other one let in has to be let in again, and whom it put out comes back.",
              "This controller goes on with what it had.",
            )}
          </div>
        </>
      )}
    </div>
  );
}

/** A copy says when it was made, as long as nobody knows whether something is missing. */
export const CopiedPart = ({ n }: { n: Network }) =>
  !!n.copiedAt &&
  !n.rival && (
    <div className="notice">
      <p>
        <strong>
          {"This network comes from a copy that was made "}
          <When at={n.copiedAt} />
          {". "}
        </strong>
        No member has said yet that it knows nothing newer. What was changed after the copy may be missing here.
      </p>
    </div>
  );

/** After a handover: who still goes by the controller before. */
export const FollowPart = ({ n }: { n: Network }) =>
  !!n.notFollowed && (
    <div className="notice">
      <p>
        <strong>{`${plural(n.notFollowed, "member has", "members have")} not followed yet. `}</strong>
        {`This controller took the network over. ${n.notFollowed === 1 ? "It goes" : "They go"} on with the one before until this one reaches ${n.notFollowed === 1 ? "it" : "them"}, which it tries again and again. A machine that is off follows when it is back. One with an older Vein has to be updated.`}
      </p>
    </div>
  );

/** A machine that is there hears of it within seconds, and nobody has to know that it has not yet. */
const SOON = 15000;

/** Who was put out, and the machines that may still talk to it: they have not said that they know. Only the last three, since whoever missed an earlier one has
 * missed those as well. While members were hidden that was not so, and the node names them itself. Those all stay. */
export function PutOutPart({ n, list }: { n: Network; list: Member[] | null }) {
  const late = (o: { revision: number; time: number; missedBy?: string[] }) =>
    (list || []).filter(m => (o.missedBy ? o.missedBy.includes(m.address) : m.mayMiss && m.mayMiss <= o.revision) && (!m.online || status().clock - o.time > SOON));
  const all = n.putOut.map(o => ({ o, by: late(o) })).filter(r => r.by.length), last = all.filter(r => !r.o.missedBy).slice(-3);
  const rows = all.filter(r => r.o.missedBy || last.includes(r)).reverse();
  if (!rows.length) return null;
  // One whose key was replaced has the name of the machine that has its place now.
  const called = (o: { address: string; name: string }) => (!seen(o.name) ? o.address : `${clean(o.name)}${list!.some(m => m.authorized && m.name === o.name) ? ` (${o.address})` : ""}`);
  return (
    <div className="notice">
      {rows.map(({ o, by }) => (
        <p key={o.address}>
          <strong>{`${called(o)} is out, but ${by.length === 1 ? "one machine" : `${by.length} machines`} may still talk to it: `}</strong>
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
        {"It hears of it once it reaches this controller, or another member that knows. "}
        {!n.limitHours && mayChange() && (
          <>
            {"A machine that hears nothing for long can leave the network by itself: that is in the "}
            <ToSetting n={n} what="limit">settings</ToSetting>.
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
    <Line id="delete" name="Delete the network" press={<Button onPress={asks ? stop : start} id={id} className="small" about="the network" expanded={asks}>{asks ? "Close" : "Delete…"}</Button>}>
      {asks && (
        <div
          className="ask"
          role="group"
          aria-label="Delete this network"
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
                    throw wrong(`${said ? "That is not" : "Type"} the ${byName ? "name" : "ID"} of this network${said ? "" : " first"}.`, sure);
                  await ask("DELETE", `/controller/network/${n.id}`);
                  await go("/hosted");
                },
                `${nameOf(n)} is deleted.`,
                [sure],
                "title",
              )
            }>
            <p>
              Nobody can be let into it or put out of it any more, and it does not come back. Members lose it at once. One that is off now loses it when it
              comes back, if this controller still answers it then.
            </p>
            <div className="fields">
              <Field
                form={id}
                id={sure}
                label={`${byName ? "Name" : "ID"} of the network to delete`}
                hint={
                  <>
                    {"Type "}
                    <strong>
                      <LabelOf n={n} />
                    </strong>
                    {" to go on."}
                  </>
                }
              />
            </div>
            <div className="row">
              <button type="submit" className="danger" aria-disabled={busy.has(id) ? true : undefined}>
                {busy.has(id) ? "Deleting…" : "Delete it for good"}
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
