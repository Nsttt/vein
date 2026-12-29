import type { Links, Network, Pair, Reach } from "../../api";
import { Button, Cell, Code, Field, type Kind, Live, Named, ShowAll, State, Table } from "../../parts";
import { draw, links, open, state, typed } from "../../state";
import { clean, delay, plural, tidy } from "../../text";

const REACHED: Record<Reach, [Kind, string]> = { DIRECT: ["good", "Direct"], RELAYED: ["wait", "Relayed"], NONE: ["out", "Not connected"], MIXED: ["wait", "Conflicting reports"] };
/** How two members reach each other. A newer node may know ways that this page does not. */
const reached = (path: Reach): [Kind, string] => REACHED[path] || ["off", clean(path)];

const SOME_PAIRS = 25;

/** How the members reach each other, as they say. Only where the network asks them. Pairs with a trouble come first. */
export function LinksPart({ n }: { n: Network }) {
  if (!n.askLinks) return null;
  const v = links.get(n.id)?.says,
    filter = `find-links-${n.id}`,
    word = tidy(typed(filter)),
    whole = `links-all-${n.id}`;
  const about = (
    <div className="head">
      <h2 id="links" tabIndex={-1}>
        Connections
      </h2>
      <p className="soft">Reported by the members once a minute. Both ends report separately, so their reports can differ.</p>
    </div>
  );
  if (!v)
    return (
      <section>
        {about}
        <p className="soft">{state.problem ? "Unavailable until the node responds." : "Loading…"}</p>
      </section>
    );
  const who = (p: Pair, i: number) => (p.names[i] === p.members[i] ? <Code>{p.members[i]}</Code> : <Named>{p.names[i]}</Named>);
  const total = v.direct + v.relayed + v.unconnected + v.mixed;
  const found = word ? v.pairs.filter(p => `${p.names.join(" ")} ${p.members.join(" ")}`.toLowerCase().includes(word)) : v.pairs,
    shown = open.has(whole) ? found : found.slice(0, SOME_PAIRS);
  const counts = [
    [v.direct, "direct"],
    [v.relayed, "relayed"],
    [v.unconnected, "not connected"],
    [v.mixed, "conflicting"],
  ]
    .filter(([k]) => k)
    .map(([k, how]) => `${k} ${how}`);
  const row = (p: Pair) => {
    const told = p.says.map((s, i) => s && { ...s, i }).filter(s => s !== null),
      alone = told.length === 1 && told[0]!.i,
      why = [...new Set(told.map(s => s.reason).filter(Boolean))];
    const times = [
        ...new Set(
          told
            .map(s => s.latency)
            .filter(x => x !== null)
            .sort((a, b) => a - b)
            .map(latency => delay({ latency })),
        ),
      ],
      asked = told.reduce((k, s) => k + s.asked, 0),
      lost = told.reduce((k, s) => k + s.lost, 0);
    const from = (s: { i: number }) => <>{who(p, s.i)}{": "}</>;
    return (
      <tr key={p.members.join()} role="row">
        <Cell>
          <div className="stack">
            <span>{who(p, 0)}</span>
            <span>{who(p, 1)}</span>
          </div>
        </Cell>
        <Cell label="Path">
          <div className="stack">
            <span>
              <Live kind={reached(p.path)[0]}>{reached(p.path)[1]}</Live>
            </span>
            {p.path === "MIXED"
              ? told.map(s => (
                  <p key={s.i} className="soft">
                    {from(s)}
                    {reached(s.path)[1].toLowerCase()}
                    {". "}
                    {clean(s.reason)}
                  </p>
                ))
              : why.length > 1
                ? told
                    .filter(s => s.reason)
                    .map(s => (
                      <p key={s.i} className="soft">
                        {from(s)}
                        {clean(s.reason)}
                      </p>
                    ))
                : why.map(t => (
                    <p className="soft">
                      {clean(t)}
                    </p>
                  ))}
            {alone !== false && (
              <p className="soft">
                {"Reported by "}
                {who(p, alone)}
                {" only."}
              </p>
            )}
          </div>
        </Cell>
        <Cell label="Latency">
          {times.length ? <span className="num">{times.length > 1 ? `${times[0]} to ${times.at(-1)}` : times[0]}</span> : <State kind="off">Unknown</State>}
        </Cell>
        {/* Below that it can be chance: one of 64 questions is more than 1 %. */}
        <Cell label="Packet loss">
          {asked ? (
            <span className="num">{asked >= 20 && lost * 20 >= asked ? <Live kind="wait">{`${lost} of ${asked}`}</Live> : `${lost} of ${asked}`}</span>
          ) : (
            <State kind="off">Unknown</State>
          )}
        </Cell>
      </tr>
    );
  };
  return (
    <section>
      {about}
      <p>
        {total
          ? `${plural(total, "pair", "pairs")}: ${counts.join(" · ")}`
          : v.telling
            ? "No members are connected to each other."
            : "No reports yet. This can take a minute."}
      </p>
      {v.pairs.length > 10 && (
        <div className="fields">
          <Field form="find" id={filter} label="Search connections" hint={`${found.length} of ${v.pairs.length}`} />
        </div>
      )}
      {shown.length > 0 && (
        <Table label="Connections" head={["Members", "Path", "Latency", "Packet loss"]} className="pairs">
          {shown.map(row)}
        </Table>
      )}
      {found.length > shown.length && (
        <ShowAll id={whole}>{`Showing the first ${SOME_PAIRS} of ${found.length}${word ? "" : ", problems first"}`}</ShowAll>
      )}
      {total > v.pairs.length && <p className="soft">{`${total - v.pairs.length} more pairs are not listed.`}</p>}
      {v.unnamed > 0 && <p className="soft">{`${v.unnamed} connections are not listed, because each member reports at most 64.`}</p>}
      {v.silent > 0 && (
        <p
          className="soft">{`No reports from ${plural(v.silent, "online member", "online members")}. A machine can opt out, or it has just connected.`}</p>
      )}
      <LossHint v={v} />
    </section>
  );
}

/** The same in a few words for the head of the page, since a long list of members can stand before it. */
export function LinksGlance({ n }: { n: Network }) {
  const v = n.askLinks && links.get(n.id)?.says;
  if (!v || state.problem) return null;
  const total = v.direct + v.relayed + v.unconnected + v.mixed,
    far = total - v.direct;
  return (
    <div>
      <dt>Connections</dt>
      <dd>
        {!total ? (
          "None"
        ) : (
          <Button
            onPress={() => {
              state.focusNext = "links";
              draw();
            }}
            id={`to-links-${n.id}`}
            className="small"
            about="in the list below">
            {far ? `${far} of ${total} not direct` : "All direct"}
          </Button>
        )}
      </dd>
    </div>
  );
}

/** What packet loss means, once there is a number. */
const LossHint = ({ v }: { v: Links }) =>
  v.pairs.some(p => p.says.some(s => s?.asked)) && (
    <p className="soft">
      Packet loss counts unanswered probes on the direct path, sent every five seconds while two machines are connected. One or two are normal.
    </p>
  );
