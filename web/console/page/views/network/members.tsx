import { Fragment } from "react";
import type { Member, Network } from "../../api";
import { adopt, ask, memberPath, run } from "../../ask";
import { belowRow, Button, careful, Cell, ErrorLine, Fold, Input, Named, ShowAll, State, Table, When } from "../../parts";
import { busy, cells, drafts, draw, errors, full, keep, liking, mayChange, open, state, status, typed } from "../../state";
import { cidr, clean, HERE, names, plural, seen, tidy, untilWords, whoIs } from "../../text";
import { agedText, howIs, isAway, isOver, MemberRows, OUTDATED, says } from "./member";
import { asksFirst } from "./settings";
import { approve } from "./waiting";

const SORTS = [
  ["name", "Name"],
  ["address", "Address"],
  ["ip", "IPv4 address"],
  ["seen", "Status"],
];

/** What the list goes by, with a - before it for the other way round. */
let sorting = liking.get("sort");
if (!SORTS.some(([x]) => x === sorting.replace("-", ""))) sorting = "name";

function sortBy(how: string) {
  sorting = how;
  liking.set("sort", how);
  draw();
}

function inOrder(list: Member[]) {
  const by = sorting.replace("-", ""),
    up = sorting.startsWith("-") ? -1 : 1,
    rank = new Map<Member, number>(), at = (m: Member) => rank.get(m) ?? 0;
  if (by === "seen") for (const m of list) rank.set(m, howIs(m).rank);
  if (by === "ip") for (const m of list) rank.set(m, (cidr(`${m.ipAssignments[0]}/32`) || { at: 2 ** 33 }).at);
  const byName = (a: Member, b: Member) => (!a.name !== !b.name ? (a.name ? -1 : 1) : names.compare(a.name, b.name));
  return [...list].sort(
    (a, b) =>
      up * (by === "name" ? byName(a, b) : by === "address" ? 0 : by === "seen" ? at(b) - at(a) : at(a) - at(b)) ||
      (a.address < b.address ? -1 : 1) * (by === "address" ? up : 1),
  );
}

let placed = { key: "", at: new Map<string, number>() };

/** Sorted as the person wants it. Nothing jumps while they are typing in a row. */
function arranged(key: string, list: Member[], order = inOrder) {
  if (placed.key === key && (cells.size || state.asking)) {
    const at = (m: Member) => placed.at.get(m.address) ?? 1e9;
    return [...list].sort((a, b) => at(a) - at(b));
  }
  const now = order(list);
  placed = { key, at: new Map(now.map((m, i) => [m.address, i])) };
  return now;
}

const lastFirst = (list: Member[]) => [...list].sort((a, b) => b.creationTime - a.creationTime || (a.address < b.address ? -1 : 1));

/** How many rows a long list begins with, and how many it ever shows. Nobody reads through ten thousand, and a browser takes minutes to draw them. */
export const SOME = 200;
export const MOST = 2000;
/** The rows of a list that are shown, where somebody can ask for more of them with the button `id`. One that `stays` is shown wherever it has got to. */
export const cut = <T,>(id: string, rows: T[], stays?: (row: T) => boolean) => {
  const some = rows.slice(0, open.has(id) ? MOST : SOME),
    last = stays && rows.slice(some.length).find(stays);
  return last ? [...some, last] : some;
};
/** Stands below such a list. `else` says what to do about those that it never shows, and `next` has the focus once there are more. */
export const Rest = ({ id, all, else: other, next }: { id: string; all: number; else: string; next: string }) =>
  all <= (open.has(id) ? MOST : SOME) ? null : open.has(id) ? (
    <p className="soft">{`Showing the first ${MOST} of ${all}. ${other}`}</p>
  ) : (
    <ShowAll id={id} next={next} label={all > MOST ? `Show ${MOST}` : undefined}>{`Showing the first ${SOME} of ${all}`}</ShowAll>
  );

export function MembersPart({ n, list }: { n: Network; list: Member[] }) {
  // Only those that joined an open network without approval, for who wants to see who came.
  const newest = `newest-${n.id}`,
    came = open.has(newest);
  const all = list.filter(m => m.authorized && (!came || m.stranger)),
    filter = `find-${n.id}`,
    word = tidy(typed(filter)),
    whole = `all-${n.id}`;
  const found = word
    ? all.filter(m =>
        `${m.name} ${m.claimedName} ${m.address} ${m.ipAssignments} ${m.groups.map(g => `@${g}`).join(" ")} ${m.description} ${m.owner} ${howIs(m).at} ${m.behind ? agedText(m) : ""}`
          .toLowerCase()
          .includes(word),
      )
    : all;
  // Somebody who is about to press a button in a row does not lose it because that one has moved to where nobody sees it.
  const at = document.activeElement?.id || "",
    rows = arranged(`${n.id} ${came ? "came" : sorting} ${word}`, found, came ? lastFirst : inOrder),
    shown = cut(whole, rows, m => at.endsWith(`-${n.id}-${m.address}`));
  const self = `self-${n.id}`,
    here = state.networks.some(x => x.id === n.id),
    by = came ? "" : sorting.replace("-", ""),
    down = sorting.startsWith("-");
  const head = SORTS.map(([x, label]) => (
    <th key={x} scope="col" role="columnheader" aria-sort={x !== by ? undefined : down ? "descending" : "ascending"}>
      <button
        type="button"
        className="sort"
        title={x === "seen" ? "Sort by last seen" : `Sort by ${label === "Name" ? "name" : label}`}
        onClick={() => {
          open.delete(newest);
          sortBy(x === by && !down ? `-${x}` : x);
        }}>
        {label}
      </button>
    </th>
  ));
  return (
    <section className="members">
      <div className="row apart tools">
        <h2 id="members" tabIndex={-1}>
          Members
        </h2>
        {!came && all.length > 1 && (
          <div className="row order">
            <label htmlFor="sort-by">Sort by</label>
            <select id="sort-by" value={sorting} onChange={e => sortBy(e.target.value)}>
              {SORTS.map(([x, label]) => (
                <Fragment key={x}>
                  <option value={x}>
                    {x === "seen" ? "Last seen" : label}
                  </option>
                  <option value={`-${x}`}>
                    {x === "seen" ? "Last seen, oldest first" : `${label}, reversed`}
                  </option>
                </Fragment>
              ))}
            </select>
          </div>
        )}
        {all.length > 5 && (
          <div className="row find">
            <label htmlFor={filter} className="unseen">
              Search members
            </label>
            <Input
              id={filter}
              type="search"
              placeholder="Search members"
              autoComplete="off"
              spellCheck={false}
              autoCapitalize="off"
              value={typed(filter)}
              onChange={e => keep(filter, "", e.target.value)}
              aria-describedby={`${filter}-found`}
            />
            <span id={`${filter}-found`} className="soft num" role="status">
              {word ? `${found.length} of ${all.length}` : `${all.length}`}
            </span>
          </div>
        )}
      </div>
      {came && (
        <div className="row">
          <p className="soft">{all.length ? "Joined without approval, newest first." : "No machines that joined without approval."}</p>
          <Button
            onPress={() => {
              open.delete(newest);
              state.focusNext = "members";
              draw();
            }}
            id={newest}>
            Show all members
          </Button>
        </div>
      )}
      {!came && !!n.behindMembers && (
        <div className="row">
          <p>{`${plural(n.behindMembers, "member runs", "members run")} a version older than ${clean(n.newestVersion)}.`}</p>
          {all.length > 5 && !word && (
            <Button
              onPress={() => {
                drafts.set(filter, OUTDATED);
                draw();
              }}
              id={`behind-${n.id}`}
              about="outdated members">
              Show
            </Button>
          )}
        </div>
      )}
      {shown.length > 0 && (
        <Table label="Members" head={[...head, "Endpoint", ""]} className="people">
          {shown.map(m => <MemberRows key={m.address} n={n} m={m} />)}
        </Table>
      )}
      {word && !found.length && <p className="soft">No matching members</p>}
      <Rest id={whole} all={rows.length} next={`more-${n.id}-${rows[SOME]?.address}`} else="Search to find others." />
      {!all.length && !came && (
        <div className="blank">
          <p>No members yet. Use “Add machine” to invite one.</p>
        </div>
      )}
      {full() && mayChange() && !here && (
        <div className="row">
          <p className="soft">The controller is not a member of this network.</p>
          <Button onPress={() => run(self, () => adopt(n.id), `${HERE} added`)} id={self} busy={busy.has(self)}>
            {busy.has(self) ? "Adding…" : "Add controller"}
          </Button>
          <ErrorLine form={self} />
        </div>
      )}
    </section>
  );
}

/** How long a machine may be away before somebody should ask whether it is still needed. */
const LONG_AWAY = 90 * 86400000;

/** When we last heard of a member, or when it came if that is not known. */
const lastOf = (m: Member) => Math.max(m.lastSeen, state.peerAt.get(m.address)?.lastReceive || 0) || m.creationTime;

/** Members that nobody has heard of for so long, the longest first. Each could be a machine that was sold or lost. */
export function SilentPart({ n, list }: { n: Network; list: Member[] }) {
  const away = list
      .filter(m => m.authorized && !m.expected && m.address !== status().address && lastOf(m) > 0 && status().clock - lastOf(m) > LONG_AWAY)
      .sort((a, b) => lastOf(a) - lastOf(b)),
    id = `silent-${n.id}`;
  if (!away.length) return null;
  const row = (m: Member) => {
    const out = `silent-revoke-${n.id}-${m.address}`,
      who = whoIs(m);
    const [press, asks] = careful({
        id: out,
        label: "Revoke access",
        why: `Revoke access for ${who}? Its name and address are kept, so you can restore access later.`,
        yes: "Revoke access",
        doing: "Revoking…",
        act: () =>
          run(
            out,
            () => ask("POST", memberPath(n.id, m.address), { authorized: false }),
            `Access revoked for ${who}`,
            [],
            "members",
          ),
        about: `for ${who}`,
      }),
      below = mayChange() && belowRow(4, asks);
    return (
      <Fragment key={m.address}>
      <tr role="row" className={below ? "shown" : undefined}>
        <Cell>
          <div className="stack">
            {seen(m.name) && <Named>{m.name}</Named>}
            <code className={seen(m.name) ? "soft" : undefined}>{m.address}</code>
          </div>
        </Cell>
        <Cell label="Owner">{seen(m.owner) ? <Named>{m.owner}</Named> : "–"}</Cell>
        <Cell label="Last seen">{m.lastSeen ? <When at={m.lastSeen} /> : "Never seen"}</Cell>
        {mayChange() && (
          <td className="act" role="cell">
            <div className="row">{press}</div>
          </td>
        )}
      </tr>
      {below}
      </Fragment>
    );
  };
  return (
    <section>
      <Fold name={id} title={`Offline for 90 days or more (${away.length})`}>
        {open.has(id) && (
          <>
            <p className="soft">They still have access. Revoke it for machines that are no longer needed.</p>
            <Table label="Offline for 90 days or more" head={["Machine", "Owner", "Last seen", ...(mayChange() ? [""] : [])]}>
              {away.slice(0, SOME).map(row)}
            </Table>
            {away.length > SOME && <p className="soft">{`Showing the first ${SOME} of ${away.length}`}</p>}
          </>
        )}
      </Fold>
    </section>
  );
}

/** Who was revoked or denied, out of the way, and how to take that back. */
export function AwayPart({ n, list }: { n: Network; list: Member[] }) {
  const away = list.filter(isAway),
    id = `away-${n.id}`;
  if (!away.length) return null;
  const row = (m: Member) => {
    const back = `restore-${n.id}-${m.address}`,
      gone = `remove-${n.id}-${m.address}`,
      path = memberPath(n.id, m.address),
      who = whoIs(m);
    const [press, asks] = careful({
        id: gone,
        label: "Remove",
        why: `Remove ${who}? Its name and address are deleted. ${asksFirst(n) ? "To join again, it needs approval." : "This network is open, so it can join again right away."}`,
        yes: "Remove",
        doing: "Removing…",
        act: () => run(gone, () => ask("DELETE", path), `Removed ${who}`, [], "members"),
        about: who,
      }),
      below = mayChange() && belowRow(4, asks, errors.has(back) && <ErrorLine key="error" form={back} />);
    return (
      <Fragment key={m.address}>
      <tr role="row" className={below ? "shown" : undefined}>
        <Cell>
          <div className="stack">
            {seen(m.name) && <Named>{m.name}</Named>}
            <code className={seen(m.name) ? "soft" : undefined}>{m.address}</code>
            {says(m) && <span className="soft">{says(m)}</span>}
            {m.description && <p className="note soft">{clean(m.description, 500, true)}</p>}
          </div>
        </Cell>
        <Cell label="Status">
          {m.denied ? (
            <State kind="off">Denied</State>
          ) : m.until && isOver(m) ? (
            <div className="stack">
              <State kind="bad">Expired</State>
              <span className="soft">{untilWords(m.until)}</span>
            </div>
          ) : (
            <State kind="bad">Revoked</State>
          )}
        </Cell>
        <Cell label="Last seen"><When at={m.lastSeen} /></Cell>
        {mayChange() && (
          <td className="act" role="cell">
            <div className="row">
              <Button
                onPress={() =>
                  run(
                    back,
                    () => approve(path, m, { ...(m.denied && { denied: false }), ...(isOver(m) && { until: 0 }) }),
                    `${m.denied ? `Approved ${who}` : `Access restored for ${who}`}${isOver(m) ? " without an expiry date" : ""}`,
                    [],
                    "members",
                  )
                }
                about={m.denied ? who : `for ${who}`}
                busy={busy.has(back)}>
                {m.denied ? "Approve" : "Restore access"}
              </Button>
              {m.denied && (
                <Button
                  onPress={() => run(back, () => ask("POST", path, { denied: false }), `Moved ${who} to pending`, [], "pending")}
                  about={who}
                  busy={busy.has(back)}>
                  Move to pending
                </Button>
              )}
              {press}
            </div>
          </td>
        )}
      </tr>
      {below}
      </Fragment>
    );
  };
  return (
    <section>
      <Fold name={id} title={`Revoked (${away.length})`}>
        {open.has(id) && (
          <Table label="Revoked" head={["Machine", "Status", "Last seen", ...(mayChange() ? [""] : [])]}>
            {away.slice(0, SOME).map(row)}
          </Table>
        )}
        {open.has(id) && away.length > SOME && <p className="soft">{`Showing the first ${SOME} of ${away.length}`}</p>}
      </Fold>
    </section>
  );
}
