import { Fragment } from "react";
import type { Member, Network } from "../../api";
import { adopt, ask, memberPath, run } from "../../ask";
import { belowRow, Button, careful, Cell, ErrorLine, Fold, Input, Named, ShowAll, State, Table, When } from "../../parts";
import { busy, cells, drafts, draw, errors, full, keep, liking, mayChange, open, state, status, typed } from "../../state";
import { cidr, clean, HERE, names, plural, seen, tidy, untilWords, whoIs } from "../../text";
import { agedText, howIs, isAway, isOver, MemberRows, says } from "./member";
import { asksFirst } from "./settings";
import { letIn } from "./waiting";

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
    <p className="soft">{`These are the first ${MOST} of ${all}. ${other}`}</p>
  ) : (
    <ShowAll id={id} next={next} label={all > MOST ? `Show ${MOST}` : undefined}>{`These are the first ${SOME} of ${all}.`}</ShowAll>
  );

export function MembersPart({ n, list }: { n: Network; list: Member[] }) {
  // Only those that an open network let in by itself, for who wants to see who came.
  const newest = `newest-${n.id}`,
    came = open.has(newest);
  const all = list.filter(m => m.authorized && (!came || m.stranger)),
    filter = `find-${n.id}`,
    word = tidy(typed(filter)),
    whole = `all-${n.id}`;
  const found = word
    ? all.filter(m =>
        `${m.name} ${m.claimedName || ""} ${m.address} ${m.ipAssignments} ${(m.groups || []).map(g => `@${g}`).join(" ")} ${m.description || ""} ${m.owner || ""} ${howIs(m).at} ${m.behind ? agedText(m) : ""}`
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
        title={x === "seen" ? "Sort by when it was last seen" : `Sort by ${label === "Name" ? "name" : label}`}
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
                    {x === "seen" ? "Last seen, longest ago first" : `${label}, reversed`}
                  </option>
                </Fragment>
              ))}
            </select>
          </div>
        )}
        {all.length > 5 && (
          <div className="row find">
            <label htmlFor={filter} className="unseen">
              Find a member
            </label>
            <Input
              id={filter}
              type="search"
              placeholder="Find by name, address, owner or note"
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
          <p className="soft">{all.length ? "These got in by themselves, the last one first." : "None of the machines that got in by themselves are left."}</p>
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
          <p>{`${plural(n.behindMembers, "member has", "members have")} an older Vein than ${clean(n.newestVersion)}, by what they say. Whoever runs those machines can update them.`}</p>
          {all.length > 5 && !word && (
            <Button
              onPress={() => {
                drafts.set(filter, "older than others");
                draw();
              }}
              id={`behind-${n.id}`}>
              Show them
            </Button>
          )}
        </div>
      )}
      {shown.length > 0 && (
        <Table label="Members" head={[...head, "Reached at", ""]} className="people">
          {shown.map(m => <MemberRows key={m.address} n={n} m={m} />)}
        </Table>
      )}
      {word && !found.length && <p className="soft">No member has that in its name, address, groups, owner or note.</p>}
      <Rest id={whole} all={rows.length} next={`more-${n.id}-${rows[SOME]?.address}`} else="For another one, type a part of its name or address above." />
      {!all.length && !came && (
        <div className="blank">
          <p>No members yet. “Add a machine” has the invite for them.</p>
        </div>
      )}
      {full() && mayChange() && !here && (
        <div className="row">
          <p className="soft">{`${HERE} runs the network but is not on it.`}</p>
          <Button onPress={() => run(self, () => adopt(n.id), `${HERE} is on the network.`)} id={self} busy={busy.has(self)}>
            {busy.has(self) ? "Joining…" : "Put it on the network"}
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
const lastOf = (m: Member) => Math.max(m.lastSeen || 0, state.peerAt.get(m.address)?.lastReceive || 0) || m.creationTime;

/** Members that nobody has heard of for so long, the longest first. Each could be a machine that was sold or lost. */
export function SilentPart({ n, list }: { n: Network; list: Member[] }) {
  const away = list
      .filter(m => "lastSeen" in m && m.authorized && !m.expected && m.address !== status().address && lastOf(m) > 0 && status().clock - lastOf(m) > LONG_AWAY)
      .sort((a, b) => lastOf(a) - lastOf(b)),
    id = `silent-${n.id}`;
  if (!away.length) return null;
  const row = (m: Member) => {
    const out = `silent-out-${n.id}-${m.address}`,
      who = whoIs(m);
    const [press, asks] = careful({
        id: out,
        label: "Put out",
        why: `${who} stays out until you let it back in. It keeps its name and address for that.`,
        yes: "Put it out",
        doing: "Putting it out…",
        act: () =>
          run(
            out,
            () => ask("POST", memberPath(n.id, m.address), { authorized: false }),
            `${who} is off the network. You find it under “Put out and ignored”.`,
            [],
            "members",
          ),
        about: who,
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
        <Cell label="Last seen">{m.lastSeen ? <When at={m.lastSeen} /> : "Never"}</Cell>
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
      <Fold name={id} title={`Not seen for 90 days (${away.length})`}>
        {open.has(id) && (
          <>
            <p className="soft">They can still come back at any time. Put out the ones that nobody needs any more.</p>
            <Table label="Not seen for 90 days" head={["Machine", "Owner", "Last seen", ...(mayChange() ? [""] : [])]}>
              {away.slice(0, SOME).map(row)}
            </Table>
            {away.length > SOME && <p className="soft">{`These are the first ${SOME} of ${away.length}.`}</p>}
          </>
        )}
      </Fold>
    </section>
  );
}

/** Who was put out or is ignored, out of the way, and how to take that back. */
export function AwayPart({ n, list }: { n: Network; list: Member[] }) {
  const away = list.filter(isAway),
    id = `away-${n.id}`;
  if (!away.length) return null;
  const row = (m: Member) => {
    const back = `back-${n.id}-${m.address}`,
      forget = `forget-${n.id}-${m.address}`,
      path = memberPath(n.id, m.address),
      who = whoIs(m);
    const [press, asks] = careful({
        id: forget,
        label: "Forget",
        why: `${who} loses its name and address here. ${asksFirst(n) ? "If it still wants in, it waits for approval again." : "This network is open, so it can come straight back in."}`,
        yes: "Forget it",
        doing: "Forgetting it…",
        act: () => run(forget, () => ask("DELETE", path), `${who} is forgotten.`, [], "members"),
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
        <Cell label="State">
          {m.ignored ? (
            <State kind="off">Ignored</State>
          ) : m.until && isOver(m) ? (
            <div className="stack">
              <State kind="bad">Ended</State>
              <span className="soft">{untilWords(m.until)}</span>
            </div>
          ) : (
            <State kind="bad">Put out</State>
          )}
        </Cell>
        <Cell label="Last seen">{m.lastSeen !== undefined ? <When at={m.lastSeen} /> : "–"}</Cell>
        {mayChange() && (
          <td className="act" role="cell">
            <div className="row">
              <Button
                onPress={() =>
                  run(
                    back,
                    () => letIn(path, m, { ...(m.ignored && { ignored: false }), ...(isOver(m) && { until: 0 }) }),
                    `${who} is on the network${isOver(m) ? ", without an end date" : ""}.`,
                    [],
                    "members",
                  )
                }
                about={who}
                busy={busy.has(back)}>
                {m.ignored ? "Let in" : "Let back in"}
              </Button>
              {m.ignored && (
                <Button
                  onPress={() => run(back, () => ask("POST", path, { ignored: false }), `${who} waits for approval again.`, [], "waiting")}
                  about={who}
                  busy={busy.has(back)}>
                  Stop ignoring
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
      <Fold name={id} title={`Put out and ignored (${away.length})`}>
        {open.has(id) && (
          <Table label="Put out and ignored" head={["Machine", "State", "Last seen", ...(mayChange() ? [""] : [])]}>
            {away.slice(0, SOME).map(row)}
          </Table>
        )}
        {open.has(id) && away.length > SOME && <p className="soft">{`These are the first ${SOME} of ${away.length}.`}</p>}
      </Fold>
    </section>
  );
}
