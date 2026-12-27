import type { Member, Network } from "../../api";
import { ask, memberPath, Refused, run } from "../../ask";
import { Button, careful, Cell, Code, ErrorLine, Named, ShowAll, Table, When } from "../../parts";
import { busy, draw, mayChange, open, state, status } from "../../state";
import { clean, HERE, plural, seen, since } from "../../text";
import { isWaiting, oldFor, says } from "./member";
import { ToSetting } from "./row";
import { asksFirst, isHolding } from "./settings";

/** Lets it in. One without a name gets the one that the person saw it say, unless somebody has named it meanwhile, or another member
 * has that name. */
export async function letIn(path: string, m: Member, more: object = {}) {
  const claim = !seen(m.name) && seen(m.claimedName),
    free = claim && !seen((await ask<Member>("GET", path)).name),
    bare = { authorized: true, ...more };
  if (!free) return ask<Member>("POST", path, bare);
  try {
    return await ask<Member>("POST", path, { ...bare, name: claim });
  } catch (e) {
    if (!(e instanceof Refused) || e.status !== 409 || e.leftBehind) throw e;
    return ask<Member>("POST", path, bare);
  }
}

export function RushPart({ n, list }: { n: Network; list: Member[] | null }) {
  if (!isHolding(n)) return null;
  const id = `over-${n.id}`,
    newest = `newest-${n.id}`,
    wait = n.waitingMembers;
  const [over, asks] = careful({
    id: id,
    label: "Let newcomers in again",
    why: `${wait ? `${plural(wait, "machine waits", "machines wait")} now, and ${wait === 1 ? "gets" : "get"} in within a minute, like every other that has the ID.` : "Every machine that has the ID gets in at once again."} If strangers go on coming, the network asks again when they have taken half of what is left.`,
    yes: "Let them in",
    doing: "Letting them in…",
    act: () => run(id, () => ask("POST", `/controller/network/${n.id}`, { approvalSince: 0 }), "Anyone with the ID now gets in again.", [], "members"),
  });
  return (
    <section>
      <div className="notice bad">
        <p>
          <strong>{`This network began to ask for approval by itself ${since(n.approvalSince ?? 0)}.`}</strong>
          {" Strangers took half of its free places within a day. Whoever is new has to wait now, also those you know. Members stay in."}
        </p>
        {mayChange() && (
          <p>
            {"Look at who came. If you know them, let newcomers in again. If not, choose “Machines you approve” in the "}
            <ToSetting n={n} what="who">settings</ToSetting>, and put out whom you do not want.
          </p>
        )}
        <div className="row">
          {list && (
            <Button
              onPress={() => {
                open.add(newest);
                state.focusNext = "members";
                draw();
              }}
              id={`see-${n.id}`}>
              See who came
            </Button>
          )}
          {mayChange() && over}
        </div>
        {mayChange() && asks}
      </div>
    </section>
  );
}

/** Somebody has to look at who comes into this open network: strangers from one place hold their share, or were turned away today. */
export const isCrowded = (n: Network) => !asksFirst(n) && (!!n.fullShares || (!!n.turnedAway && status().clock - (n.lastTurnedAway ?? 0) < 86400000));

/** Who was turned away is not on any list, so this is all there is to see of them. */
export function CrowdPart({ n }: { n: Network }) {
  if (!isCrowded(n)) return null;
  const strong = (text: string) => <strong>{text}</strong>,
    turned = n.turnedAway ?? 0,
    full = n.fullShares ?? 0,
    hold = `Strangers from ${plural(full, "internet address", "internet addresses")} hold all that one address can have in an open network.`;
  return (
    <section>
      <div className="notice bad">
        <p>
          {turned > 0 && <>{strong(`${plural(turned, "machine was", "machines were")} turned away, the last one ${since(n.lastTurnedAway ?? 0)}.`)} </>}
          {full > 0 ? (
            <>
              {turned > 0 ? hold : strong(hold)}
              {" The next one from there has to wait."}
            </>
          ) : (
            "Strangers from one internet address can hold only a part of an open network. There is room again now."
          )}
        </p>
        {mayChange() && (
          <p>
            {"If you know such a machine, let it in by its address, under “Add a machine”. If you do not know who comes, choose “Machines you approve” in the "}
            <ToSetting n={n} what="who">settings</ToSetting>.
          </p>
        )}
      </div>
    </section>
  );
}

export function WaitingPart({ n, list }: { n: Network; list: Member[] }) {
  // Who asks last comes last, or anybody who knows the ID could move the rows under a pointer.
  const wait = list.filter(isWaiting).sort((a, b) => a.creationTime - b.creationTime || (a.address < b.address ? -1 : 1)),
    whole = `waiting-all-${n.id}`,
    shown = open.has(whole) ? wait : wait.slice(0, 100);
  if (!wait.length)
    return (
      asksFirst(n) && (
        <section>
          <h2 id="waiting" tabIndex={-1}>
            Nobody is waiting
          </h2>
          <p className="soft">
            {mayChange()
              ? "When a machine joins with the invite, it appears here until you let it in."
              : "When a machine joins with the invite, it appears here until an admin lets it in."}
          </p>
        </section>
      )
    );
  const row = (m: Member) => {
    const id = `allow-${n.id}-${m.address}`,
      path = memberPath(n.id, m.address);
    return (
      <tr key={m.address} role="row">
        <Cell>
          <span className="stack">
            {seen(m.name) && <Named>{m.name}</Named>}
            <Code>{m.address}</Code>
            {says(m) && <span className="soft">{says(m)}</span>}
            {oldFor(m) && <span>{oldFor(m)}</span>}
            {m.address === status().address && <span className="soft">{HERE}</span>}
          </span>
        </Cell>
        <Cell label="Asked">
          <When at={m.creationTime} />
        </Cell>
        {mayChange() && (
          <td className="act" role="cell">
            <div className="row">
              <Button
                onPress={() =>
                  run(
                    id,
                    () => letIn(path, m),
                    x =>
                      `Let ${m.address} in as ${x.ipAssignments[0]}. ${seen(x.name) ? `It is called ${clean(x.name)} now. You can change that below.` : "You can name it below."}`,
                    [],
                    "members",
                  )
                }
                id={id}
                className="main"
                about={m.address}
                busy={busy.has(id)}>
                {busy.has(id) ? "Letting it in…" : "Allow"}
              </Button>
              {/* Older nodes can only forget that it asked. */}
              {"ignored" in m ? (
                <Button
                  onPress={() => run(id, () => ask<Member>("POST", path, { ignored: true }), "Ignored. You find it below under “Put out and ignored”.", [], "waiting")}
                  about={m.address}
                  busy={busy.has(id)}>
                  Ignore
                </Button>
              ) : (
                <Button
                  onPress={() => run(id, () => ask("DELETE", path), "Dismissed. If the machine still wants in, it asks again within a minute.", [], "waiting")}
                  about={m.address}
                  busy={busy.has(id)}>
                  Dismiss
                </Button>
              )}
            </div>
            <ErrorLine form={id} />
          </td>
        )}
      </tr>
    );
  };
  return (
    <section className="waiting">
      <div className="head">
        <h2 id="waiting" tabIndex={-1}>
          {wait.length === 1 ? "One machine waits for approval" : `${wait.length} machines wait for approval`}
        </h2>
        <p className="soft">Anyone who has the ID can ask, and can say any name. Compare the address with the one that the machine itself shows.</p>
      </div>
      <Table label="Machines that wait for approval" head={["Address", "Asked", ...(mayChange() ? [""] : [])]}>
        {shown.map(row)}
      </Table>
      {wait.length > shown.length && (
        <ShowAll id={whole}>{`These are the first 100 of ${wait.length} to ask.`}</ShowAll>
      )}
    </section>
  );
}
