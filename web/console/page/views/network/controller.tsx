import type { Network } from "../../api";
import { ask, run, wrong } from "../../ask";
import { Button, careful, Command, Copied, Fact, Field, Form, LabelOf, When } from "../../parts";
import { go } from "../../place";
import { busy, drafts, draw, errors, isAdmin, state, typed } from "../../state";
import { clean, nameOf, plural, seen, tidy } from "../../text";
import { OnNode } from "./add";

/** Deleting is for good, so it takes the name of the network and not only a second click. */
/** Who may give the network another controller. Without a key for that, a stolen or lost controller is the end of it. */
export function ReignPart({ n }: { n: Network }) {
  if (!("handoverKey" in n)) return null;
  const sudo = state.system === "windows" ? "" : "sudo ";
  return (
    <section className="rail">
      <div className="head">
        <h2>If this controller is lost or stolen</h2>
        <p className="soft">A handover key gives the network another controller. Its ID stays, and members follow by themselves.</p>
      </div>
      {n.handoverKey ? (
        <div className="stack">
          <dl className="facts">
            <Fact name="Handover key">
              <Copied text={n.handoverKey} what="handover key" />
            </Fact>
            {!!n.handovers && <Fact name="Handed over">{n.handovers === 1 ? "Once" : `${n.handovers} times`}</Fact>}
          </dl>
          {isAdmin() && <p>To use it, pick a member that is to be the controller, and run this there. It says how to go on:</p>}
          {isAdmin() && <Command id={`copy-take-${n.id}`} text={`${sudo}vein net take ${n.id}`} />}
        </div>
      ) : (
        <div className="stack">
          <p>
            <strong>This network has no handover key.</strong>
            {" If the key of this controller is lost or stolen, every machine has to join a new network."}
            {!isAdmin() && " Whoever runs the machine of the controller can set one."}
          </p>
          {isAdmin() && (
            <p>
              Make one on another machine, never on this controller. This writes the file handover.json, which you keep secret and safe, and prints a line with
              the public key:
            </p>
          )}
          {isAdmin() && <Command id={`copy-heir-${n.id}`} text="vein handover init" />}
          {isAdmin() && (
            <p>
              Then name it where this controller runs, with that line in place of vein-key1/… The page cannot do it, because whoever has the key can take the
              network for good. It cannot be changed later, because members keep to the first one:
            </p>
          )}
          {isAdmin() && <OnNode id={`copy-name-heir-${n.id}`} line={`net handover ${n.id} vein-key1/…`} />}
        </div>
      )}
    </section>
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
      {!n.rival.known && <p>No member has said yet what is in it. That takes a minute after one of them is on.</p>}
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

export function DeletePart({ n }: { n: Network }) {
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
  return (
    <section className="rail">
      <h2>Delete the network</h2>
      {state.asking !== id ? (
        <div className="row">
          <Button
            onPress={() => {
              state.asking = id;
              errors.delete(id);
              state.focusNext = sure;
              draw();
            }}
            id={id}>
            Delete this network
          </Button>
        </div>
      ) : (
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
    </section>
  );
}
