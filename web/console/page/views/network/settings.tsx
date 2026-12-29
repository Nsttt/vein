import type { Member, Move, Network, Route } from "../../api";
import { ask, choose, learnNetwork, run, saveOver, wrong } from "../../ask";
import { Button, Cell, Clash, Code, ErrorLine, Field, Fold, Form, LabelOf, Live, Meanwhile, Named, Question, Submit, Table, Tick } from "../../parts";
import { busy, cameIn, drafts, draw, errors, looks, mayChange, members, open, opened, state, turned, typed, type Watched } from "../../state";
import { cidr, clean, plural, seen, sentence, sharing } from "../../text";
import { cut, MOST, Rest, SOME } from "./members";
import { Row } from "./row";

/** This open network has filled up quickly, and requires approval until somebody has looked. */
export const isHolding = (n: Network) => !n.private && !!n.approvalSince;

/** New machines wait for approval. */
export const asksFirst = (n: Network) => n.private || isHolding(n);

export const accessOf = (n: Network) => (n.private ? "Approval required" : isHolding(n) ? "Approval required for now" : "Open");

/** A length of time that somebody chooses, and that saves itself. */
function Hours({ id, label, hint, saved, choices, words, save, done }: { id: string; label: string; hint: string; saved: number; choices: number[]; words: (hours: number) => string; save: (hours: number) => Promise<unknown>; done: (hours: number) => string }) {
  const now = turned.has(id) ? turned.get(id) as number : saved;
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <select id={id} value={now} aria-describedby={`${id}-hint`} onChange={e => { const want = Number(e.target.value); void choose(id, want, id, () => save(want), () => done(want)); }}>
        {(choices.includes(now) ? choices : [now, ...choices]).map(x => <option key={x} value={x}>{words(x)}</option>)}
      </select>
      <p className="hint" id={`${id}-hint`}>{hint}</p>
      <ErrorLine form={id} />
    </div>
  );
}

/** How long a silent stranger keeps its place, in hours. 0 is for ever. */
const STAYS = [24, 168, 720, 2160, 8760, 0];
const stayText = (hours: number) => !hours ? "Never" : `After ${hours % 24 ? plural(hours, "hour", "hours") : plural(hours / 24, "day", "days")}`;
const stayNow = (hours: number) => !hours ? "Inactive machines are kept" : `Inactive machines are removed ${stayText(hours).toLowerCase()}`;

const StayPart = ({ n, path }: { n: Network; path: string }) => !n.private && (
  <Hours id={`stay-${n.id}`} label="Remove inactive machines" saved={n.strangerHours} choices={STAYS} words={stayText}
    hint="Applies to machines that joined without approval. Those with a name, note or assigned address are kept."
    save={hours => ask("POST", path, { strangerHours: hours })} done={stayNow} />
);

const rushText = (on: boolean) => (on ? "Approval turns on if the network fills up quickly" : "Approval does not turn on automatically");

const RushTick = ({ n, path }: { n: Network; path: string }) =>
  !n.private && (
    <Tick
      id={`rush-${n.id}`}
      label="Require approval if it fills up quickly"
      hint="Turns on when new machines take half of the free places within a day, and stays on until you open the network again."
      on={n.approvalInRush}
      save={on => ask("POST", path, { approvalInRush: on })}
      done={rushText}
    />
  );

/** The name of a network, and what it is for. */
export function NameRow({ n }: { n: Network }) {
  const path = `/controller/network/${n.id}`,
    id = `rename-${n.id}`,
    title = `title-${n.id}`,
    about = `about-${n.id}`;
  const fields: Watched<Network>[] = [
    { id: title, label: "Name", of: x => x.name },
    { id: about, label: "Description", of: x => x.description },
  ];
  const save = () =>
    saveOver(
      id,
      path,
      learnNetwork,
      fields,
      async now => {
        const name = typed(title, now.name).trim(),
          change: Partial<Network> = {},
          text = typed(about, now.description).trim();
        if (!name) throw wrong("Enter a name.", title);
        if (name !== now.name) change.name = name;
        if (text !== now.description) change.description = text;
        return Object.keys(change).length ? ask<Network>("POST", path, change) : now;
      },
      "Saved",
    );
  const now = (
    <>
      <span>
        <LabelOf n={n} />
      </span>
      {n.description && <p className="hint lines">{clean(n.description, 500, true)}</p>}
    </>
  );
  return (
    <Row n={n} what="name" name="Name" now={() => now} change={mayChange() && "Edit"} about="name" fields={[title, about]} forms={[id]}>
      <Form id={id} onSend={save}>
        <div className="fields">
          <Field form={id} id={title} label="Name" saved={n.name} hint="Visible to members." />
          <Field form={id} id={about} label="Description (optional)" saved={n.description} lines wide hint="Not visible to members." />
        </div>
        <Meanwhile form={id} now={n} fields={fields} send={save} />
        <Submit form={id} busy="Saving…" ready={drafts.has(title) || drafts.has(about)}>
          Save
        </Submit>
      </Form>
    </Row>
  );
}

/** Whether new machines wait for approval, and what becomes of those that come without it. */
export function AccessRow({ n }: { n: Network }) {
  const path = `/controller/network/${n.id}`,
    free = `free-${n.id}`,
    wait = n.waitingMembers,
    came = cameIn.get(n.id);
  const option = (value: boolean, label: string, hint: string) => (
    <Tick
      id={value ? `ask-${n.id}` : free}
      label={label}
      hint={hint}
      on={(n.private && state.asking !== free) === value}
      save={() => ask("POST", path, { private: true })}
      done={() =>
        opened.has(n.id) || cameIn.has(n.id) ? "Approval turned on" : "Approval turned on. Existing members are kept."
      }
      group={`access-${n.id}`}
      ask={!value}
      not={() => {
        // While it is being opened this would come before that, and be lost. While that is only a question, this is a no.
        const only = state.asking === free;
        if (only && !busy.has(free)) state.asking = "";
        return only || busy.has(free);
      }}
    />
  );
  const openUp = () =>
    run(
      free,
      async () => {
        const before = await ask<Member[]>("GET", `${path}/member`);
        await ask("POST", path, { private: false });
        opened.set(n.id, new Set(before.filter(m => m.authorized).map(m => m.address)));
        cameIn.delete(n.id);
      },
      "Network opened",
      [],
      free,
    );
  const now = (
    <>
      <span>{accessOf(n)}</span>
      {!n.private && (
        <>
          <p className="hint">{`${rushText(n.approvalInRush)}.`}</p>
          <p className="hint">{`${stayNow(n.strangerHours)}.`}</p>
        </>
      )}
    </>
  );
  return (
    <Row
      n={n}
      what="access"
      name="Access"
      now={() => now}
      change={mayChange() && "Edit"}
      about="access"
      forms={[free, `ask-${n.id}`, `rush-${n.id}`, `stay-${n.id}`]}
      held={came !== undefined}>
      <fieldset className="ticks">
        <legend className="unseen">Access</legend>
        {option(true, "Require approval", "New machines wait until approved.")}
        {option(false, "Open", "Anyone with the network ID can join. Revoked machines stay revoked.")}
        <RushTick n={n} path={path} />
        <StayPart n={n} path={path} />
        {state.asking === free && (
          <Question
            id={free}
            label="Open network"
            why={`Open this network? ${wait ? `${plural(wait, "pending machine joins", "pending machines join")} at once, and anyone` : "Anyone"} with the network ID can join without approval. Machines that join stay members if you turn approval back on.`}
            yes="Open network"
            doing="Opening…"
            act={openUp}
          />
        )}
        {came && (
          <div className="notice" role="status">
            <p>
              <strong>{`${plural(came.length, "machine", "machines")} joined while the network was open: `}</strong>
              {came.slice(0, 20).map((a, i) => {
                const m = members.get(n.id)?.list.find(x => x.address === a);
                return [i > 0 && ", ", m && seen(m.name) ? [<Named>{m.name}</Named>, " ", <Code>{a}</Code>] : <Code>{a}</Code>];
              })}
              {came.length > 20 && ` and ${came.length - 20} more`}. They keep access until you revoke it.
            </p>
            <div className="row">
              <Button
                onPress={() => {
                  cameIn.delete(n.id);
                  state.focusNext = `ask-${n.id}`;
                  draw();
                }}
                id={`came-${n.id}`}
                about="this notice">
                Close
              </Button>
            </div>
          </div>
        )}
      </fieldset>
    </Row>
  );
}

/** What goes to all members, and how long a packet can be. */
export function BroadcastRow({ n }: { n: Network }) {
  const path = `/controller/network/${n.id}`,
    id = `size-${n.id}`,
    mtu = `mtu-${n.id}`,
    pass = `broadcast-${n.id}`;
  const fields: Watched<Network>[] = [{ id: mtu, label: "MTU", of: x => String(x.mtu) }];
  const save = () =>
    saveOver(
      id,
      path,
      learnNetwork,
      fields,
      async now => {
        const size = typed(mtu, String(now.mtu)).trim();
        if (size === String(now.mtu)) return now;
        if (!/^\d{1,5}$/.test(size)) throw wrong("Enter a number of bytes, such as 1320.", mtu);
        return ask<Network>("POST", path, { mtu: Number(size) });
      },
      "Saved",
    );
  return (
    <Row
      n={n}
      what="broadcast"
      name="Broadcast and MTU"
      now={() => <span>{`${n.enableBroadcast ? "Forwarded to all members" : "Not forwarded, except ARP"} · ${n.mtu} bytes`}</span>}
      change={mayChange() && "Edit"}
      about="broadcast and MTU"
      fields={[mtu]}
      forms={[id, pass]}>
      <Tick
        id={pass}
        label="Forward broadcasts to all members"
        hint="Needed by some games and printers. ARP is always forwarded."
        on={n.enableBroadcast}
        save={on => ask("POST", path, { enableBroadcast: on })}
        done={on => (on ? "Broadcast turned on" : "Broadcast turned off")}
      />
      <Form id={id} onSend={save}>
        <div className="fields">
          <Field form={id} id={mtu} label="MTU" saved={String(n.mtu)} digits narrow hint="Bytes per packet." />
        </div>
        <Meanwhile form={id} now={n} fields={fields} send={save} />
        <Submit form={id} busy="Saving…" ready={drafts.has(mtu)}>
          Save MTU
        </Submit>
      </Form>
    </Row>
  );
}

/** Whether members report how they reach each other. */
export function ReportsRow({ n }: { n: Network }) {
  const id = `ask-links-${n.id}`;
  return (
    <Row
      n={n}
      what="reports"
      name="Connection reports"
      now={() => <span>{n.askLinks ? "On" : "Off"}</span>}
      change={mayChange() && "Edit"}
      about="connection reports"
      forms={[id]}>
      <Tick
        id={id}
        label="Collect connection reports"
        hint="Shows who is connected to whom, how well, and why a connection is relayed. Visible under “Members”. Members can see that this is on, and each machine can opt out."
        on={n.askLinks}
        save={on => ask("POST", `/controller/network/${n.id}`, { askLinks: on })}
        done={on => (on ? "Connection reports turned on. The first ones arrive within two minutes." : "Connection reports turned off")}
      />
    </Row>
  );
}

/** Whether two machines see each other that may not reach each other. */
export function VisibilityRow({ n, list }: { n: Network; list: Member[] }) {
  const id = `hide-${n.id}`,
    counts = list.map(m => m.sees).filter(x => x !== undefined);
  return (
    <Row
      n={n}
      what="visibility"
      name="Visibility"
      now={() => (
        <>
          <span>{n.hides ? "Unreachable members are hidden" : "All members see each other"}</span>
          {n.hides && counts.length > 1 && counts.every(x => x === counts.length - 1) && <p className="hint">The rules connect all members, so none are hidden.</p>}
          {!n.hides && n.closed && <p className="hint">The rules block unmatched traffic, so members that cannot reach each other can be hidden.</p>}
        </>
      )}
      change={mayChange() && "Edit"}
      about="visibility"
      forms={[id]}>
      <Tick
        id={id}
        label="Hide unreachable members"
        hint="Members see only machines the rules connect them to. They can still read the rules, and a machine that can take over the network has the whole member list."
        on={n.hides}
        save={on => ask("POST", `/controller/network/${n.id}`, { hides: on })}
        done={on => (on ? "Unreachable members are now hidden" : "All members now see each other")}
      />
    </Row>
  );
}

/** After how long without news a member stops, in hours. */
const LIMITS = [0, 24, 168, 720];
const limitText = (hours: number) => !hours ? "Never" : hours % 24 ? plural(hours, "hour", "hours") : plural(hours / 24, "day", "days");

export function LimitRow({ n }: { n: Network }) {
  const id = `limit-${n.id}`;
  return (
    <Row
      n={n}
      what="limit"
      name="Offline limit"
      now={() => (
        <>
          <span>{n.limitHours ? limitText(n.limitHours) : "None"}</span>
          <p className="hint">{n.limitHours ? "Members disconnect after this time without contact to the controller." : "Members keep access while the controller is unreachable."}</p>
        </>
      )}
      change={mayChange() && "Edit"}
      about="offline limit"
      forms={[id]}>
      <div className="ticks">
        <Hours id={id} label="Disconnect after" saved={n.limitHours} choices={LIMITS.includes(n.limitHours) ? LIMITS : [...LIMITS, n.limitHours].sort((a, b) => a - b)} words={limitText}
          hint="A machine that reaches neither the controller nor an up-to-date member does not learn whose access was revoked. With a limit it disconnects after this time. If the controller is offline for longer, all machines disconnect. Requires correct clocks."
          save={hours => ask("POST", `/controller/network/${n.id}`, { limitHours: hours })} done={hours => hours ? `Offline limit set to ${limitText(hours)}` : "Offline limit removed"} />
      </div>
    </Row>
  );
}

const KIND: Record<string, string> = { member: "Member", expected: "Not joined yet", away: "Revoked", route: "Route", nameServer: "DNS server", rule: "Rule" };

/** Another range moves every member at once, so the node says first what will change, and then does that and nothing else. */
export function RangeRow({ n }: { n: Network }) {
  const path = `/controller/network/${n.id}`,
    id = `range-${n.id}`,
    to = `range-to-${n.id}`,
    title = `range-look-${n.id}`,
    go = `range-go-${n.id}`,
    whole = `range-all-${n.id}`;
  const want = typed(to, n.subnet).trim(),
    look = looks.get(n.id),
    v = look && look.range === want ? look.says : null;
  const see = () =>
    run(
      id,
      async () => {
        if (!cidr(want)) throw wrong("Enter a range, such as 10.1.2.0/24.", to);
        if (want === n.subnet) throw wrong("This is the current range.", to);
        errors.delete(go);
        looks.set(n.id, { range: want, says: await ask<Move>("POST", `${path}/subnet`, { subnet: want }) });
      },
      null,
      [],
      title,
    );
  const stop = () => {
    looks.delete(n.id);
    drafts.delete(to);
    errors.delete(go);
    state.focusNext = to;
    draw();
  };
  const move = (v: Move) =>
    run(
      go,
      async () => {
        await ask("POST", path, { subnet: v.to, plan: v.plan });
        looks.delete(n.id);
      },
      `Range changed to ${v.to}`,
      [to],
      to,
    );
  const answer = (v: Move) => {
    const old = v.revision !== n.revision,
      again = old || errors.has(go),
      // Behind a long list of machines nobody would find the few routes and rules.
      all = v.changes.length > SOME ? [...v.changes.filter(c => !c.address), ...v.changes.filter(c => c.address)] : v.changes,
      shown = cut(whole, all),
      text = `${whole}-text`;
    const since = old && (
        <p role="status">
          The network has changed since this preview. Preview it again.
        </p>
      ),
      look = (
        <Button onPress={see} id={`${go}-again`} busy={busy.has(id)}>
          Preview again
        </Button>
      );
    if (v.problems.length)
      return (
        <div className="notice bad">
          <h3 id={title} tabIndex={-1}>
            Cannot change range
          </h3>
          <ul>
            {v.problems.slice(0, 50).map((p, i) => (
              <li key={i}>{sentence(clean(p, 500))}</li>
            ))}
          </ul>
          {v.problems.length > 50 && <p>{`${v.problems.length - 50} more`}</p>}
          {since}
          {old && <div className="row">{look}</div>}
        </div>
      );
    return (
      <div className="look">
        <h3 id={title} tabIndex={-1}>{`Changes for ${v.to}`}</h3>
        <p>Online members get their new IPv4 address within seconds and lose the old one. IPv6 addresses do not change.</p>
        <Clash nets={sharing(v.to, n.id)} />
        {shown.length ? (
          <Table label="Changes" head={["Item", "Current", "New"]}>
            {shown.map((c, i) => (
              <tr key={String(i)} role="row">
                <Cell>
                  <div className="stack">
                    {c.address ? seen(c.name) ? <Named>{c.name}</Named> : <Code>{c.address}</Code> : KIND[c.kind]}
                    {c.address && c.kind !== "member" && <span className="soft">{KIND[c.kind]}</span>}
                  </div>
                </Cell>
                <Cell label="Current">
                  <Code>{c.from}</Code>
                </Cell>
                <Cell label="New">
                  <Code>{c.to}</Code>
                </Cell>
              </tr>
            ))}
          </Table>
        ) : (
          <p>No addresses change.</p>
        )}
        <Rest id={whole} all={all.length} next={title} else="The full list is below as text." />
        {all.length > MOST && (
          <Fold name={text} title={`All ${all.length} changes as text`}>
            {open.has(text) && (
              <pre tabIndex={0} aria-label="All changes">
                {all.map(c => `${c.address ? (seen(c.name) ? clean(c.name) : c.address) : KIND[c.kind]}: ${clean(c.from, 2000)} \u2192 ${clean(c.to, 2000)}`).join("\n")}
              </pre>
            )}
          </Fold>
        )}
        {since}
        <div className="row">
          {again ? (
            look
          ) : (
            <Button onPress={() => move(v)} id={go} className="danger" busy={busy.has(go)}>
              {busy.has(go) ? "Changing…" : "Change range"}
            </Button>
          )}
          <Button onPress={stop} id={`${go}-no`}>
            Cancel
          </Button>
        </div>
        <ErrorLine form={go} />
      </div>
    );
  };
  const now = (
    <>
      <span>
        <Code>{n.subnet}</Code>
      </span>
      {sharing(n.subnet, n.id).length > 0 && <p className="clash">Overlaps with another network</p>}
    </>
  );
  return (
    <Row n={n} what="range" name="IPv4 range" now={() => now} change={mayChange() && "Edit"} about="IPv4 range" fields={[to]} forms={[id, go]}>
      <p className="soft">
        Change the range if it overlaps with another network or is full. Members keep the last part of their address. You can preview the changes first.
      </p>
      <Form id={id} onSend={see}>
        <div className="fields">
          <Field form={id} id={to} label="IPv4 range" mono saved={n.subnet} hint="Must not overlap with the LANs of members." />
        </div>
        <Submit form={id} busy="Loading…" ready={want !== n.subnet && !v}>
          Preview changes
        </Submit>
      </Form>
      {v && answer(v)}
    </Row>
  );
}

export function RoutesRow({ n, list }: { n: Network; list: Member[] }) {
  const path = `/controller/network/${n.id}`,
    id = `route-${n.id}`,
    to = `to-${n.id}`,
    via = `via-${n.id}`;
  // The list as it is at this moment, because somebody else may have added a route too.
  const change = (f: (now: Route[]) => Route[]) => ask<Network>("GET", path).then(now => ask("POST", path, { routes: f(now.routes) }));
  // What the gateways say of themselves.
  const forwards = new Map(n.gateways.map(g => [g.via, g.forwards])),
    all = state.problem ? [] : [...forwards.values()];
  const does = (via: string) => {
    const forwarding = forwards.get(via);
    if (typeof forwarding !== "boolean") return <Live kind="off">Forwarding unknown</Live>;
    return forwarding ? <Live kind="good">Forwarding</Live> : <Live kind="bad">Not forwarding</Live>;
  };
  // One that leads nowhere is not among those that are only counted.
  const lost = (r: Route) => r.via !== null && forwards.get(r.via) === false,
    some = [...n.routes.filter(lost), ...n.routes.filter(r => !lost(r))].slice(0, 3);
  const inShort = (
    <>
      {some.map(r => (
        <span key={r.target}>
          <Code>{r.target}</Code>
          {r.via && (
            <>
              {" via "}
              <Code>{r.via}</Code>
              <MemberAt list={list} ip={r.via} />
              {lost(r) && <> {does(r.via)}</>}
            </>
          )}
        </span>
      ))}
      {n.routes.length > some.length && <span className="hint">{`${n.routes.length - some.length} more`}</span>}
    </>
  );
  const table = (
    <>
      {n.routes.length > 0 && (
        <Table label="Routes" head={["Destination", "Gateway", ...(mayChange() ? [""] : [])]}>
          {n.routes.map(r => (
            <tr key={r.target} role="row">
              <Cell label="Destination">
                <Code>{r.target}</Code>
              </Cell>
              <Cell label="Gateway">
                {r.via ? (
                  <div className="stack">
                    <span>
                      <Code>{r.via}</Code>
                      <MemberAt list={list} ip={r.via} />
                    </span>
                    {does(r.via)}
                  </div>
                ) : (
                  "None (on this network)"
                )}
              </Cell>
              {mayChange() && (
                <td className="act" role="cell">
                  <Button
                    onPress={() => run(id, () => change(list => list.filter(x => x.target !== r.target)), `Route to ${r.target} removed`, [], "routes")}
                    about={`route to ${r.target}`}
                    busy={busy.has(id)}>
                    Remove
                  </Button>
                </td>
              )}
            </tr>
          ))}
        </Table>
      )}
      {all.includes(false) && (
        <p>
          {"A gateway that is not forwarding drops this traffic. Run "}
          <code>vein status</code>
          {" on that machine to see how to turn it on."}
        </p>
      )}
      {all.includes(null) && (
        <p className="soft">
          Unknown means that no member with this address has reported it in the last three minutes. The machine may be offline, opted out of reports, or behind a
          bridge.
        </p>
      )}
    </>
  );
  return (
    <Row
      n={n}
      what="routes"
      name="Routes"
      now={shown => (!n.routes.length ? <span className="soft">None</span> : !mayChange() ? table : shown ? <span>{plural(n.routes.length, "route", "routes")}</span> : inShort)}
      change={mayChange() && (n.routes.length ? "Edit" : "Add route")}
      about={n.routes.length ? "routes" : undefined}
      fields={[to, via]}
      forms={[id]}>
      <p className="soft">
        Reach addresses outside the network through a member. Each machine decides which routes it accepts. Public ranges and 0.0.0.0/0 must be allowed there.
      </p>
      {table}
      <Form
        id={id}
        onSend={() =>
          run(
            id,
            async () => {
              const target = typed(to).trim(),
                through = typed(via).trim();
              if (!target) throw wrong("Enter the destination range, such as 192.168.50.0/24.", to);
              await change(list => [...list, { target, via: through || null }]);
            },
            "Route added",
            [to, via],
            to,
          )
        }>
        <div className="fields">
          <Field form={id} id={to} label="Destination" mono example="192.168.50.0/24" hint="IP range." />
          <Field form={id} id={via} label="Gateway" mono list={`ips-${n.id}`} hint="IPv4 address of the member that forwards the traffic." />
        </div>
        <datalist id={`ips-${n.id}`}>
          {list
            .filter(m => m.authorized && m.ipAssignments.length)
            .slice(0, 200)
            .map(m => (
              <option key={m.address} value={m.ipAssignments[0]}>{clean(m.name)}</option>
            ))}
        </datalist>
        <Submit form={id} busy="Adding…" ready={drafts.has(to)}>
          Add route
        </Submit>
      </Form>
    </Row>
  );
}

function MemberAt({ list, ip }: { list: Member[]; ip: string }) {
  const m = list.find(x => x.ipAssignments[0] === ip);
  return m && seen(m.name) ? (
    <span className="soft">
      {" "}
      <Named>{m.name}</Named>
    </span>
  ) : null;
}

/** The DNS servers that somebody runs. */
const theirs = (n: Network) => (n.dns.builtIn ? "" : n.dns.servers.join(", "));

export function DnsRow({ n, list }: { n: Network; list: Member[] }) {
  const path = `/controller/network/${n.id}`,
    id = `dns-${n.id}`,
    domain = `domain-${n.id}`,
    servers = `servers-${n.id}`,
    off = `dnsoff-${n.id}`;
  const fields: Watched<Network>[] = [
    { id: domain, label: "Domain", of: x => x.dns.domain },
    { id: servers, label: "DNS servers", of: x => theirs(x) },
  ];
  const save = () =>
    saveOver(
      id,
      path,
      learnNetwork,
      fields,
      async now => {
        const d = typed(domain, now.dns.domain).trim(),
          s = typed(servers, theirs(now))
            .split(/[\s,]+/)
            .filter(Boolean);
        if (!d) throw wrong("Enter a domain, such as home.internal.", domain);
        return ask<Network>("POST", path, { dns: { domain: d, servers: s } });
      },
      "DNS saved",
    );
  const example = list.find(m => m.dnsName),
    shared = list.filter(m => m.dnsNameShared).map(m => clean(m.name));
  const now = n.dns.domain ? (
    <>
      <span>
        <Code>{n.dns.domain}</Code>
      </span>
      <p className="hint">
        {n.dns.builtIn ? (
          "Resolved on each member."
        ) : (
          <>
            {n.dns.servers.length === 1 ? "DNS server: " : "DNS servers: "}
            <Code>{n.dns.servers.join(", ")}</Code>
          </>
        )}
      </p>
      {shared.length > 0 && (
        <p className="notice">
          {"More than one member is named "}
          <Named>{shared[0]}</Named>, so the name does not resolve. Rename all but one.
        </p>
      )}
    </>
  ) : (
    <span className="soft">None</span>
  );
  return (
    <Row n={n} what="dns" name="DNS" now={() => now} change={mayChange() && "Edit"} about="DNS" fields={[domain, servers]} forms={[id]}>
      <p className="soft">
        {"Reach members by name, such as "}
        <code>{example?.dnsName || `nas.${n.dns.domain || "home.internal"}`}</code>, on machines that allow it. Other names are not affected.
      </p>
      <Form id={id} onSend={save}>
        <div className="fields">
          <Field
            form={id}
            id={domain}
            label="Domain"
            mono
            saved={n.dns.domain}
            example="home.internal"
            hint="Domains ending in .internal do not exist on the internet."
          />
          <Field
            form={id}
            id={servers}
            label="DNS servers (optional)"
            mono
            saved={theirs(n)}
            hint="Leave empty to resolve names on each member. For your own servers, enter 1 to 4 IP addresses separated by commas."
          />
        </div>
        <Meanwhile form={id} now={n} fields={fields} send={save} />
        <div className="row">
          <Submit form={id} busy="Saving…" ready={drafts.has(domain) || drafts.has(servers)}>
            Save DNS
          </Submit>
          {n.dns.domain && (
            <Button
              onPress={() => run(id, () => ask<Network>("POST", path, { dns: { domain: "", servers: [] } }), "DNS turned off", [domain, servers])}
              id={off}
              about="DNS"
              busy={busy.has(id)}>
              Turn off
            </Button>
          )}
        </div>
      </Form>
    </Row>
  );
}
