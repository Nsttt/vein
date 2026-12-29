import type { Member, Network } from "../../api";
import { ask, memberPath, Refused, run } from "../../ask";
import { Button, careful, Cell, Code, ErrorLine, Named, ShowAll, Table, When } from "../../parts";
import { busy, draw, mayChange, open, state, status } from "../../state";
import { HERE, plural, seen, since, whoIs } from "../../text";
import { isPending, oldFor, says } from "./member";
import { ToSetting } from "./row";
import { asksFirst, isHolding } from "./settings";

/** Approves a machine. One without a name gets the one that the person saw it say, unless somebody has named it meanwhile, or another
 * member has that name. */
export async function approve(path: string, m: Member, more: object = {}) {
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
    label: "Open again",
    why: `Open this network again? ${wait ? `${plural(wait, "pending machine joins", "pending machines join")} within a minute, and anyone` : "Anyone"} with the network ID can join without approval. If it fills up quickly again, approval turns back on.`,
    yes: "Open network",
    doing: "Opening…",
    act: () => run(id, () => ask("POST", `/controller/network/${n.id}`, { approvalSince: 0 }), "Network opened", [], "members"),
  });
  return (
    <section>
      <div className="notice bad">
        <p>
          <strong>{`Approval turned on automatically ${since(n.approvalSince)}.`}</strong>
          {" New machines took half of the free places within a day. Existing members are not affected."}
        </p>
        {mayChange() && (
          <p>
            {"Review the new members. If you know them, open the network again. If not, select “Require approval” in the "}
            <ToSetting n={n} what="access">settings</ToSetting> and revoke their access.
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
              Review new members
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
export const isCrowded = (n: Network) => !asksFirst(n) && (!!n.fullShares || (!!n.turnedAway && status().clock - n.lastTurnedAway < 86400000));

/** Who was turned away is not on any list, so this is all there is to see of them. */
export function CrowdPart({ n }: { n: Network }) {
  if (!isCrowded(n)) return null;
  const strong = (text: string) => <strong>{text}</strong>,
    turned = n.turnedAway,
    full = n.fullShares,
    hold = `${plural(full, "internet address has", "internet addresses have")} reached the limit for an open network.`;
  return (
    <section>
      <div className="notice bad">
        <p>
          {turned > 0 && <>{strong(`${plural(turned, "machine", "machines")} turned away, the last one ${since(n.lastTurnedAway)}.`)} </>}
          {full > 0 ? (
            <>
              {turned > 0 ? hold : strong(hold)}
              {" More machines from there are turned away."}
            </>
          ) : (
            "An open network accepts only so many machines per internet address. There is room again."
          )}
        </p>
        {mayChange() && (
          <p>
            {"To add a machine you know, use “Approve by address” under “Add machine”. To stop unknown machines, select “Require approval” in the "}
            <ToSetting n={n} what="access">settings</ToSetting>.
          </p>
        )}
      </div>
    </section>
  );
}

export function PendingPart({ n, list }: { n: Network; list: Member[] }) {
  // Who asks last comes last, or anybody who knows the ID could move the rows under a pointer.
  const wait = list.filter(isPending).sort((a, b) => a.creationTime - b.creationTime || (a.address < b.address ? -1 : 1)),
    whole = `pending-all-${n.id}`,
    shown = open.has(whole) ? wait : wait.slice(0, 100);
  if (!wait.length)
    return (
      asksFirst(n) && (
        <section>
          <h2 id="pending" tabIndex={-1}>
            No pending machines
          </h2>
          <p className="soft">Machines that join with the invite appear here for approval.</p>
        </section>
      )
    );
  const row = (m: Member) => {
    const id = `approve-${n.id}-${m.address}`,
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
        <Cell label="Requested">
          <When at={m.creationTime} />
        </Cell>
        {mayChange() && (
          <td className="act" role="cell">
            <div className="row">
              <Button
                onPress={() =>
                  run(
                    id,
                    () => approve(path, m),
                    x => `Approved ${whoIs(x)} · ${x.ipAssignments[0]}`,
                    [],
                    "members",
                  )
                }
                id={id}
                className="main"
                about={m.address}
                busy={busy.has(id)}>
                {busy.has(id) ? "Approving…" : "Approve"}
              </Button>
              <Button
                onPress={() => run(id, () => ask<Member>("POST", path, { denied: true }), "Denied. Listed under “Revoked”.", [], "pending")}
                about={m.address}
                busy={busy.has(id)}>
                Deny
              </Button>
            </div>
            <ErrorLine form={id} />
          </td>
        )}
      </tr>
    );
  };
  return (
    <section className="pending">
      <div className="head">
        <h2 id="pending" tabIndex={-1}>
          {`${wait.length} pending`}
        </h2>
        <p className="soft">Names are self-reported. Approve only if the machine shows the same address.</p>
      </div>
      <Table label="Pending machines" head={["Address", "Requested", ...(mayChange() ? [""] : [])]}>
        {shown.map(row)}
      </Table>
      {wait.length > shown.length && (
        <ShowAll id={whole}>{`Showing the first 100 of ${wait.length}`}</ShowAll>
      )}
    </section>
  );
}
