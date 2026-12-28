import type { Member, Move, Network, Route } from "../../api";
import { ask, choose, learnNetwork, run, sendOver, wrong } from "../../ask";
import { Button, Cell, Code, ErrorLine, Field, Fold, Form, LabelOf, Listed, Live, Meanwhile, Named, Question, Submit, Table, Tick } from "../../parts";
import { busy, cameIn, drafts, draw, errors, looks, mayChange, members, modern, open, opened, state, turned, typed, type Watched } from "../../state";
import { cidr, clean, plural, seen, sentence, sharing } from "../../text";
import { cut, MOST, Rest, SOME } from "./members";
import { Row } from "./row";

/** This open network has filled up quickly, and asks for approval by itself until somebody has looked. */
export const isHolding = (n: Network) => !n.private && !!n.approvalSince;

/** Whoever is new waits. */
export const asksFirst = (n: Network) => n.private || isHolding(n);

export const getsIn = (n: Network) => (n.private ? "By approval" : isHolding(n) ? "By approval for now" : "Anyone with the ID");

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
const stayText = (hours: number) => !hours ? "for ever" : hours % 24 ? `for ${plural(hours, "hour", "hours")}` : `for ${plural(hours / 24, "day", "days")}`;

const StayPart = ({ n, path }: { n: Network; path: string }) => !n.private && n.strangerHours !== undefined && (
  <Hours id={`stay-${n.id}`} label="Keep the place of a silent machine" saved={n.strangerHours} choices={STAYS} words={x => sentence(stayText(x)).slice(0, -1)}
    hint="This applies to machines that got in by themselves. One that you name, or give a note or an address, always stays."
    save={hours => ask("POST", path, { strangerHours: hours })} done={hours => `A machine that goes silent keeps its place ${stayText(hours)}.`} />
);

const rushText = (on: boolean) =>
  on ? "The network asks for approval by itself when it fills up quickly." : "The network does not ask for approval by itself.";

const RushTick = ({ n, path }: { n: Network; path: string }) =>
  !n.private &&
  n.approvalInRush !== undefined && (
    <Tick
      id={`rush-${n.id}`}
      label="Ask for approval when it fills up quickly"
      hint="When strangers have taken half of the free places within a day, whoever is new waits under “Members” until you have looked. Honest newcomers wait then too."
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
    { id: title, label: "Name of the network", of: x => x.name },
    { id: about, label: "Description", of: x => x.description || "" },
  ];
  const save = () =>
    run(
      id,
      () =>
        sendOver(
          id,
          () => ask<Network>("GET", path),
          learnNetwork,
          fields,
          async now => {
            const name = typed(title, now.name).trim(),
              change: Partial<Network> = {},
              text = typed(about, now.description || "").trim();
            if (!name) throw wrong("Give the network a name.", title);
            if (name !== now.name) change.name = name;
            if ("description" in now && text !== now.description) change.description = text;
            return Object.keys(change).length ? ask<Network>("POST", path, change) : now;
          },
        ),
      "Saved.",
      [title, about],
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
    <Row n={n} what="name" name="Name" now={() => now} change={mayChange() && "Change"} about="name" fields={[title, about]} forms={[id]}>
      <Form id={id} onSend={save}>
        <div className="fields">
          <Field form={id} id={title} label="Name of the network" saved={n.name} hint="Members see it." />
          {modern() && <Field form={id} id={about} label="Description" saved={n.description} lines wide hint="Only people who control the network see it." />}
        </div>
        <Meanwhile form={id} now={n} fields={fields} send={save} />
        <Submit form={id} busy="Saving…" ready={drafts.has(title) || drafts.has(about)}>
          Save
        </Submit>
      </Form>
    </Row>
  );
}

/** Whether new machines wait for a yes, and what becomes of those that come without one. */
export function WhoRow({ n }: { n: Network }) {
  const path = `/controller/network/${n.id}`,
    free = `free-${n.id}`,
    wait = n.waitingMembers,
    came = cameIn.get(n.id);
  const who = (value: boolean, label: string, hint: string) => (
    <Tick
      id={value ? `ask-${n.id}` : free}
      label={label}
      hint={hint}
      on={(n.private && state.asking !== free) === value}
      save={() => ask("POST", path, { private: true })}
      done={() =>
        opened.has(n.id) || cameIn.has(n.id) ? "New machines now wait for approval." : "New machines now wait for approval. Who came in before stays a member."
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
      "Anyone with the ID now gets in.",
      [],
      free,
    );
  const now = (
    <>
      <span>{n.private ? "Machines you approve" : isHolding(n) ? "Machines you approve, for now" : "Anyone with the network ID"}</span>
      {!n.private && n.approvalInRush !== undefined && (
        <p className="hint">{`When it fills up quickly, ${n.approvalInRush ? "new machines wait for approval" : "anyone with the ID still gets in"}.`}</p>
      )}
      {!n.private && n.strangerHours !== undefined && (
        <p className="hint">{`Those that got in by themselves keep their place ${stayText(n.strangerHours)} when they are silent.`}</p>
      )}
    </>
  );
  return (
    <Row
      n={n}
      what="who"
      name="Who gets in"
      now={() => now}
      change={mayChange() && "Change"}
      about="who gets in"
      forms={[free, `ask-${n.id}`, `rush-${n.id}`, `stay-${n.id}`]}
      held={came !== undefined}>
      <fieldset className="ticks">
        <legend className="unseen">Who gets in</legend>
        {who(true, "Machines you approve", "Each new machine waits under “Members” until you let it in.")}
        {who(false, "Anyone with the network ID", "They get in at once. Machines you put out stay out.")}
        <RushTick n={n} path={path} />
        <StayPart n={n} path={path} />
        {state.asking === free && (
          <Question
            id={free}
            label="Anyone with the network ID"
            why={`${wait ? `${plural(wait, "machine waits", "machines wait")} for approval now, and ${wait === 1 ? "gets" : "get"} in at once, like every other that has the ID.` : "Nobody waits for approval now, but every machine that has the ID gets in at once."} Whoever came in stays a member when you switch back.`}
            yes="Open the network"
            doing="Opening it…"
            act={openUp}
          />
        )}
        {came && (
          <div className="notice" role="status">
            <p>
              <strong>{`${plural(came.length, "machine", "machines")} became ${came.length === 1 ? "a member" : "members"} while the network was open: `}</strong>
              {came.slice(0, 20).map((a, i) => {
                const m = members.get(n.id)?.list.find(x => x.address === a);
                return [i > 0 && ", ", m && seen(m.name) ? [<Named>{m.name}</Named>, " ", <Code>{a}</Code>] : <Code>{a}</Code>];
              })}
              {came.length > 20 && ` and ${came.length - 20} more`}. Each stays in until you put it out.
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

/** What passes to all members, and how long a packet can be. An older node cannot change the second, or does not say it. */
export function BroadcastsRow({ n }: { n: Network }) {
  const path = `/controller/network/${n.id}`,
    id = `size-${n.id}`,
    mtu = `mtu-${n.id}`,
    pass = `broadcast-${n.id}`,
    says = "mtu" in n;
  const fields: Watched<Network>[] = [{ id: mtu, label: "MTU", of: x => String(x.mtu) }];
  const save = () =>
    run(
      id,
      () =>
        sendOver(
          id,
          () => ask<Network>("GET", path),
          learnNetwork,
          fields,
          async now => {
            const size = typed(mtu, String(now.mtu)).trim();
            if (size === String(now.mtu)) return now;
            if (!/^\d{1,5}$/.test(size)) throw wrong("Type a number of bytes, such as 1320.", mtu);
            return ask<Network>("POST", path, { mtu: Number(size) });
          },
        ),
      "Saved.",
      [mtu],
    );
  return (
    <Row
      n={n}
      what="broadcasts"
      name={says ? "Broadcasts and MTU" : "Broadcasts"}
      now={() => <span>{`${n.enableBroadcast ? "Passed to all members" : "Not passed, except ARP"}${says ? `, ${n.mtu} bytes` : ""}`}</span>}
      change={mayChange() && "Change"}
      about={says ? "broadcasts and MTU" : "broadcasts"}
      fields={[mtu]}
      forms={[id, pass]}>
      <Tick
        id={pass}
        label="Pass broadcasts to all members"
        hint="Some programs find each other with them, such as games and printers. Without them there is less traffic. Finding addresses with ARP always works."
        on={n.enableBroadcast}
        save={on => ask("POST", path, { enableBroadcast: on })}
        done={on => (on ? "Broadcasts pass." : "Broadcasts are stopped.")}
      />
      {modern() && (
        <Form id={id} onSend={save}>
          <div className="fields">
            <Field form={id} id={mtu} label="MTU" saved={String(n.mtu)} digits narrow hint="In bytes." />
          </div>
          <Meanwhile form={id} now={n} fields={fields} send={save} />
          <Submit form={id} busy="Saving…" ready={drafts.has(mtu)}>
            Save MTU
          </Submit>
        </Form>
      )}
    </Row>
  );
}

export function ConnectionsRow({ n }: { n: Network }) {
  const id = `ask-links-${n.id}`;
  if (n.askLinks === undefined) return null;
  return (
    <Row
      n={n}
      what="connections"
      name="Connections"
      now={() => <span>{n.askLinks ? "Members are asked how they reach each other" : "Members are not asked how they reach each other"}</span>}
      change={mayChange() && "Change"}
      about="connections"
      forms={[id]}>
      <Tick
        id={id}
        label="Ask members how they reach each other"
        hint="Once a minute each then says whom it has talked to, which way and how well that works, and why a pair needs a heart. Under “Members” you see who talks to whom. Every member can see that you ask, and each machine can refuse."
        on={n.askLinks}
        save={on => ask("POST", `/controller/network/${n.id}`, { askLinks: on })}
        done={on => (on ? "Members are asked. Their answers come within a minute or two, under “Members”." : "Members are not asked any more.")}
      />
    </Row>
  );
}

/** Whether two machines see each other that may not reach each other. */
export function HideRow({ n, list }: { n: Network; list: Member[] }) {
  const id = `hide-${n.id}`,
    counts = list.map(m => m.sees).filter(x => x !== undefined);
  if (n.hides === undefined) return null;
  return (
    <Row
      n={n}
      what="hide"
      name="Who sees whom"
      now={() => (
        <>
          <span>{n.hides ? "Two machines see each other only if one of them may reach the other" : "Every machine sees all others"}</span>
          {n.hides && counts.length > 1 && counts.every(x => x === counts.length - 1) && <p className="hint">The rules let everybody reach everybody now, so nobody is hidden.</p>}
          {!n.hides && n.closed && <p className="hint">Only what a rule allows passes here. Machines that may not reach each other need not see each other either.</p>}
        </>
      )}
      change={mayChange() && "Change"}
      about="who sees whom"
      forms={[id]}>
      <Tick
        id={id}
        label="Hide machines from each other unless one may reach the other"
        hint="The rules decide, so there is nothing else to set. Of any other machine one learns no name, no address, and not even that it is there. Everybody can still read the rules, and a machine that can take over the network has the whole list."
        on={n.hides}
        save={on => ask("POST", `/controller/network/${n.id}`, { hides: on })}
        done={on => (on ? "Two machines see each other only if one of them may reach the other now." : "Every machine sees all others now.")}
      />
    </Row>
  );
}

/** After how long without news a member stops, in hours. */
const LIMITS = [0, 24, 168, 720];
const limitText = (hours: number) => !hours ? "Never" : hours % 24 ? plural(hours, "hour", "hours") : plural(hours / 24, "day", "days");

export function LimitRow({ n }: { n: Network }) {
  const id = `limit-${n.id}`;
  if (n.limitHours === undefined) return null;
  return (
    <Row
      n={n}
      what="limit"
      name="Machines out of touch"
      now={() => <span>{n.limitHours ? `Leave the network after ${limitText(n.limitHours)}` : "Stay on the network"}</span>}
      change={mayChange() && "Change"}
      about="machines out of touch"
      forms={[id]}>
      <div className="ticks">
        <Hours id={id} label="Leave the network after" saved={n.limitHours} choices={LIMITS.includes(n.limitHours) ? LIMITS : [...LIMITS, n.limitHours].sort((a, b) => a - b)} words={limitText}
          hint="A machine that reaches neither this controller nor another member with news does not hear whom you put out. With a limit it stops after that time. While this controller is off for longer, all machines do. Their clocks have to be right."
          save={hours => ask("POST", `/controller/network/${n.id}`, { limitHours: hours })} done={hours => hours ? `A machine that hears nothing for ${limitText(hours)} leaves the network until it does.` : "No machine leaves the network because it hears nothing."} />
      </div>
    </Row>
  );
}

const KIND: Record<string, string> = { member: "Member", expected: "Not here yet", away: "Put out", route: "Route", nameServer: "Name server", rule: "Rule" };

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
        if (!cidr(want)) throw wrong("Type a range such as 10.1.2.0/24.", to);
        if (want === n.subnet) throw wrong("This is the current range of the network.", to);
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
      `The network has the range ${v.to} now.`,
      [to],
      to,
    );
  const answer = (v: Move) => {
    const old = v.revision !== n.revision,
      again = old || errors.has(go),
      clash = sharing(v.to, n.id),
      // Behind a long list of machines nobody would find the few routes and rules.
      all = v.changes.length > SOME ? [...v.changes.filter(c => !c.address), ...v.changes.filter(c => c.address)] : v.changes,
      shown = cut(whole, all),
      text = `${whole}-text`;
    const since = old && (
        <p role="status">
          Something in the network has changed since. Look again before you go on.
        </p>
      ),
      look = (
        <Button onPress={see} id={`${go}-again`} busy={busy.has(id)}>
          Look again
        </Button>
      );
    if (v.problems.length)
      return (
        <div className="notice bad">
          <h3 id={title} tabIndex={-1}>
            This cannot be done yet
          </h3>
          <ul>
            {v.problems.slice(0, 50).map((p, i) => (
              <li key={i}>{sentence(clean(p, 500))}</li>
            ))}
          </ul>
          {v.problems.length > 50 && <p>{`And ${v.problems.length - 50} more.`}</p>}
          {since}
          {old && <div className="row">{look}</div>}
        </div>
      );
    return (
      <div className="look">
        <h3 id={title} tabIndex={-1}>{`What ${v.to} changes`}</h3>
        <p>{`This is for revision ${v.revision} of the network. Members that are on have their new address within seconds, and the old one is gone then. The IPv6 addresses stay, so the machines remain reachable.`}</p>
        {clash.length > 0 && (
          <p className="notice" role="status">
            {"This range overlaps with that of "}
            <Listed nets={clash} />. A machine that is on both can reach only one of them there.
          </p>
        )}
        {shown.length ? (
          <Table label="What changes" head={["What", "Now", "Then"]}>
            {shown.map((c, i) => (
              <tr key={String(i)} role="row">
                <Cell>
                  <div className="stack">
                    {c.address ? seen(c.name) ? <Named>{c.name}</Named> : <Code>{c.address}</Code> : KIND[c.kind]}
                    {c.address && c.kind !== "member" && <span className="soft">{KIND[c.kind]}</span>}
                  </div>
                </Cell>
                <Cell label="Now">
                  <Code>{c.from}</Code>
                </Cell>
                <Cell label="Then">
                  <Code>{c.to}</Code>
                </Cell>
              </tr>
            ))}
          </Table>
        ) : (
          <p>Nobody gets another address.</p>
        )}
        <Rest id={whole} all={all.length} next={title} else="Below are all of them as text." />
        {all.length > MOST && (
          <Fold name={text} title={`All ${all.length} as text`}>
            {open.has(text) && (
              <pre tabIndex={0} aria-label="Everything that changes">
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
              {busy.has(go) ? "Changing it…" : "Change the range"}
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
      {sharing(n.subnet, n.id).length > 0 && <p className="clash">Overlaps with another</p>}
    </>
  );
  return (
    <Row n={n} what="range" name="IPv4 range" now={() => now} change={mayChange() && modern() && "Change"} about="IPv4 range" fields={[to]} forms={[id, go]}>
      <p className="soft">
        Change it when another network has the same one, or when it is full. Each member keeps the last part of its address. You see what changes first.
      </p>
      <Form id={id} onSend={see}>
        <div className="fields">
          <Field form={id} id={to} label="IPv4 range" mono saved={n.subnet} hint="Pick one that no network around the members uses." />
        </div>
        <Submit form={id} busy="Looking…" ready={want !== n.subnet && !v}>
          See what changes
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
  // What the gateways say of themselves. Older nodes do not know.
  const tells = "gateways" in n,
    forwards = new Map((n.gateways || []).map(g => [g.via, g.forwards])),
    all = state.problem ? [] : [...forwards.values()];
  const does = (via: string) => {
    const forwarding = forwards.get(via);
    if (typeof forwarding !== "boolean") return <Live kind="off">Forwarding not known</Live>;
    return forwarding ? <Live kind="good">Forwards</Live> : <Live kind="bad">Does not forward</Live>;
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
              {" through "}
              <Code>{r.via}</Code>
              <MemberAt list={list} ip={r.via} />
              {lost(r) && <> {does(r.via)}</>}
            </>
          )}
        </span>
      ))}
      {n.routes.length > some.length && <span className="hint">{`And ${n.routes.length - some.length} more`}</span>}
    </>
  );
  const table = (
    <>
      {n.routes.length > 0 && (
        <Table label="Routes" head={["To", "Through", ...(mayChange() ? [""] : [])]}>
          {n.routes.map(r => (
            <tr key={r.target} role="row">
              <Cell label="To">
                <Code>{r.target}</Code>
              </Cell>
              <Cell label="Through">
                {r.via ? (
                  <div className="stack">
                    <span>
                      <Code>{r.via}</Code>
                      <MemberAt list={list} ip={r.via} />
                    </span>
                    {tells && does(r.via)}
                  </div>
                ) : (
                  "The network itself"
                )}
              </Cell>
              {mayChange() && (
                <td className="act" role="cell">
                  <Button
                    onPress={() => run(id, () => change(list => list.filter(x => x.target !== r.target)), `The route to ${r.target} is gone.`, [], "routes")}
                    about={`the route to ${r.target}`}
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
          {"A machine that does not forward drops all that comes for these addresses. "}
          <code>vein status</code>
          {" on that machine says how to turn it on."}
        </p>
      )}
      {all.includes(null) && (
        <p className="soft">
          Where it is not known, no member with that address has said it in the last three minutes. The machine may be off, or not want to
          say. One behind a bridge never says it.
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
      change={mayChange() && (n.routes.length ? "Change" : "Add a route")}
      about={n.routes.length ? "routes" : undefined}
      fields={[to, via]}
      forms={[id]}>
      <p className="soft">
        A route tells members which one of them leads to other addresses, such as the LAN of an office. Each member decides what it takes: public ranges and
        0.0.0.0/0 only where its user allows them.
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
              if (!target) throw wrong("Type the range that the route leads to, such as 192.168.50.0/24.", to);
              await change(list => [...list, { target, via: through || null }]);
            },
            "Members get the new route now.",
            [to, via],
            to,
          )
        }>
        <div className="fields">
          <Field form={id} id={to} label="To" mono example="192.168.50.0/24" hint="A range of addresses." />
          <Field form={id} id={via} label="Through" mono list={`ips-${n.id}`} hint="The IPv4 address of the member that leads there." />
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

/** The name servers that somebody runs. */
const theirs = (n: Network) => (n.dns.builtIn ? "" : n.dns.servers.join(", "));

export function NamesRow({ n, list }: { n: Network; list: Member[] }) {
  const path = `/controller/network/${n.id}`,
    id = `dns-${n.id}`,
    domain = `domain-${n.id}`,
    servers = `servers-${n.id}`,
    off = `dnsoff-${n.id}`;
  const fields: Watched<Network>[] = [
    { id: domain, label: "Domain", of: x => x.dns.domain },
    { id: servers, label: "Name servers", of: x => theirs(x) },
  ];
  const save = () =>
    run(
      id,
      () =>
        sendOver(
          id,
          () => ask<Network>("GET", path),
          learnNetwork,
          fields,
          async now => {
            const d = typed(domain, now.dns.domain).trim(),
              s = typed(servers, theirs(now))
                .split(/[\s,]+/)
                .filter(Boolean);
            if (!d) throw wrong("Type the domain, such as lab.example.", domain);
            return ask<Network>("POST", path, { dns: { domain: d, servers: s } });
          },
        ),
      "Saved. Members use these names where it is allowed.",
      [domain, servers],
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
          "Each machine answers for the names of members itself."
        ) : (
          <>
            {n.dns.servers.length === 1 ? "The name server is " : "The name servers are "}
            <Code>{n.dns.servers.join(", ")}</Code>
          </>
        )}
      </p>
      {shared.length > 0 && (
        <p className="notice">
          {"More than one member has the name "}
          <Named>{shared[0]}</Named>, so none of them can be found by it. Rename all but one.
        </p>
      )}
    </>
  ) : (
    <span className="soft">None</span>
  );
  return (
    <Row n={n} what="names" name="Names" now={() => now} change={mayChange() && "Change"} about="names" fields={[domain, servers]} forms={[id]}>
      <p className="soft">
        A member called nas is found as nas and the domain, on machines that allow it. They use this for no other names.
        {example && (
          <>
            {" Here that is, for one, "}
            <code>{example.dnsName}</code>.
          </>
        )}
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
            hint="One that ends in .internal is nobody's on the internet."
          />
          <Field
            form={id}
            id={servers}
            label="Name servers"
            mono
            saved={theirs(n)}
            hint="Leave this empty, and each machine answers for the names of members itself. For a name server of your own, 1 to 4 IP addresses with commas between them."
          />
        </div>
        <Meanwhile form={id} now={n} fields={fields} send={save} />
        <div className="row">
          <Submit form={id} busy="Saving…" ready={drafts.has(domain) || drafts.has(servers)}>
            Save names
          </Submit>
          {n.dns.domain && (
            <Button
              onPress={() => run(id, () => ask<Network>("POST", path, { dns: { domain: "", servers: [] } }), "The network has no names now.", [domain, servers])}
              id={off}
              about="names"
              busy={busy.has(id)}>
              Turn off
            </Button>
          )}
        </div>
      </Form>
    </Row>
  );
}
