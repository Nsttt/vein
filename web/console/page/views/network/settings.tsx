import type { Member, Move, Network, Route } from "../../api";
import { ask, learnNetwork, run, sendOver, wrong } from "../../ask";
import { Button, Cell, Code, ErrorLine, Fact, Field, Form, Listed, Live, Meanwhile, Named, Question, ShowAll, Submit, Table, Tick } from "../../parts";
import { busy, cameIn, drafts, draw, errors, looks, mayChange, members, modern, open, opened, state, turned, typed, type Watched } from "../../state";
import { cidr, clean, plural, seen, sentence, sharing } from "../../text";
import { SOME } from "./members";

/** This open network has filled up quickly, and asks for approval by itself until somebody has looked. */
export const isHolding = (n: Network) => !n.private && !!n.approvalSince;

/** Whoever is new waits. */
export const asksFirst = (n: Network) => n.private || isHolding(n);

export const getsIn = (n: Network) => (n.private ? "By approval" : isHolding(n) ? "By approval for now" : "Anyone with the ID");

/** A length of time that somebody chooses, and that saves itself. */
function Hours({ id, label, hint, saved, choices, words, save, done }: { id: string; label: string; hint: string; saved: number; choices: number[]; words: (hours: number) => string; save: (hours: number) => Promise<unknown>; done: (hours: number) => string }) {
  const chosen = () => turned.get(id) as number, now = turned.has(id) ? chosen() : saved;
  // The arrow keys choose one after the other, faster than they are saved. The last one counts. One that is refused goes back to what is so.
  const send = async (): Promise<void> => {
    const want = chosen();
    await run(id, () => save(want), done(want));
    if (chosen() !== want) return send();
    turned.delete(id);
    draw();
  };
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <select id={id} value={now} aria-describedby={`${id}-hint`} onChange={e => { turned.set(id, Number(e.target.value)); draw(); if (!busy.has(id)) void send(); }}>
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
  <Hours id={`stay-${n.id}`} label="Keep the place of a machine that is silent" saved={n.strangerHours} choices={STAYS} words={x => sentence(stayText(x)).slice(0, -1)}
    hint="This is about machines that got in by themselves. One that you name, or give a note or an address, stays."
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
      hint="When strangers have taken half of the free places within a day, whoever is new waits on this page until you have looked. Honest newcomers wait then too."
      on={n.approvalInRush}
      save={on => ask("POST", path, { approvalInRush: on })}
      done={rushText}
    />
  );

export function AboutPart({ n }: { n: Network }) {
  const path = `/controller/network/${n.id}`,
    id = `rename-${n.id}`,
    title = `title-${n.id}`,
    about = `about-${n.id}`,
    mtu = `mtu-${n.id}`;
  const free = `free-${n.id}`,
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
  if (!mayChange())
    return (
      <section className="rail">
        <h2>Settings</h2>
        <dl className="facts">
          {!n.private && n.strangerHours !== undefined && (
            <Fact name="Silent machines">{sentence(`Those that got in by themselves keep their place ${stayText(n.strangerHours)}`).slice(0, -1)}</Fact>
          )}
          {!n.private && "approvalInRush" in n && (
            <Fact name="When it fills up quickly">{n.approvalInRush ? "New machines wait for approval" : "Anyone with the ID still gets in"}</Fact>
          )}
          <Fact name="Broadcasts">{n.enableBroadcast ? "Pass to all members" : "Do not pass, other than ARP"}</Fact>
          {"askLinks" in n && (
            <Fact name="Connections">{n.askLinks ? "Members are asked how they reach each other" : "Members are not asked how they reach each other"}</Fact>
          )}
          {"requireQuantumSafe" in n && <Fact name="Quantum-safe keys">{n.requireQuantumSafe ? "Required" : "Used by members that can"}</Fact>}
          <Fact name="MTU">
            <span className="num">{String(n.mtu)}</span>
          </Fact>
        </dl>
      </section>
    );
  const fields: Watched<Network>[] = [
    { id: title, label: "Name of the network", of: x => x.name },
    { id: about, label: "Description", of: x => x.description || "" },
    { id: mtu, label: "MTU", of: x => String(x.mtu) },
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
              size = typed(mtu, String(now.mtu)).trim(),
              text = typed(about, now.description || "").trim();
            if (!name) throw wrong("Give the network a name.", title);
            if (name !== now.name) change.name = name;
            if ("description" in now && text !== now.description) change.description = text;
            if (size !== String(now.mtu)) {
              if (!/^\d{1,5}$/.test(size)) throw wrong("Type a number of bytes, such as 1320.", mtu);
              change.mtu = Number(size);
            }
            return Object.keys(change).length ? ask<Network>("POST", path, change) : now;
          },
        ),
      "Saved.",
      [title, about, mtu],
    );
  return (
    <section className="rail">
      <h2>Access and name</h2>
      <Form id={id} onSend={save}>
        <div className="fields">
          <Field form={id} id={title} label="Name of the network" saved={n.name} hint="Members see it." />
          {modern() && <Field form={id} id={about} label="Description" saved={n.description} lines wide hint="Only people who control the network see it." />}
          {modern() && <Field form={id} id={mtu} label="MTU" saved={String(n.mtu)} digits narrow hint="In bytes." />}
        </div>
        <Meanwhile form={id} now={n} fields={fields} send={save} />
        <Submit form={id} busy="Saving…" ready={drafts.has(title) || drafts.has(about) || drafts.has(mtu)}>
          Save
        </Submit>
      </Form>
      <fieldset className="ticks">
        <legend>Who gets in</legend>
        {who(true, "Machines you approve", "Each new machine waits on this page until you let it in.")}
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
      <fieldset className="ticks">
        <legend>Broadcasts</legend>
        <Tick
          id={`broadcast-${n.id}`}
          label="Pass broadcasts to all members"
          hint="Some programs find each other with them, such as games and printers. Without them there is less traffic. Finding addresses with ARP always works."
          on={n.enableBroadcast}
          save={on => ask("POST", path, { enableBroadcast: on })}
          done={on => (on ? "Broadcasts pass." : "Broadcasts are stopped.")}
        />
      </fieldset>
      {n.askLinks !== undefined && (
        <fieldset className="ticks">
          <legend>Connections</legend>
          <Tick
            id={`ask-links-${n.id}`}
            label="Ask members how they reach each other"
            hint="Once a minute each then says whom it has talked to, which way and how well that works, and why a pair needs a heart. You see who talks to whom. Every member can see that you ask, and each machine can refuse."
            on={n.askLinks}
            save={on => ask("POST", path, { askLinks: on })}
            done={on => (on ? "Members are asked. Their answers come within a minute or two." : "Members are not asked any more.")}
          />
        </fieldset>
      )}
      {n.requireQuantumSafe !== undefined && (
        <fieldset className="ticks">
          <legend>Recorded traffic</legend>
          <Tick
            id={`quantum-${n.id}`}
            label="Require quantum-safe keys"
            hint="Members make them by themselves, against somebody who records traffic now and has a quantum computer later. When they are required, the network is off on a machine whose Vein is too old for them."
            on={n.requireQuantumSafe}
            save={on => ask("POST", path, { requireQuantumSafe: on })}
            done={on => (on ? "Quantum-safe keys are required now." : "Members with an older Vein can talk again.")}
          />
        </fieldset>
      )}
      <LimitPart n={n} path={path} />
    </section>
  );
}

/** After how long without news a member stops, in hours. */
const LIMITS = [0, 24, 168, 720];
const limitText = (hours: number) => !hours ? "Never" : hours % 24 ? plural(hours, "hour", "hours") : plural(hours / 24, "day", "days");

const LimitPart = ({ n, path }: { n: Network; path: string }) => n.limitHours !== undefined && (
  <fieldset className="ticks">
    <legend>Machines that hear nothing</legend>
    <Hours id={`limit-${n.id}`} label="Leave the network after" saved={n.limitHours} choices={LIMITS.includes(n.limitHours) ? LIMITS : [...LIMITS, n.limitHours].sort((a, b) => a - b)} words={limitText}
      hint="A machine that reaches neither this controller nor another member with news does not hear whom you put out. With a limit it stops after that time. While this controller is off for longer, all machines do. Their clocks have to be right."
      save={hours => ask("POST", path, { limitHours: hours })} done={hours => hours ? `A machine that hears nothing for ${limitText(hours)} leaves the network until it does.` : "No machine leaves the network because it hears nothing."} />
  </fieldset>
);

const KIND: Record<string, string> = { member: "Member", expected: "Not here yet", away: "Put out", route: "Route", nameServer: "Name server", rule: "Rule" };

/** Another range moves every member at once, so the node says first what will change, and then does that and nothing else. */
export function RangePart({ n }: { n: Network }) {
  if (!mayChange() || !modern()) return null;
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
        if (want === n.subnet) throw wrong("This is the range that the network has.", to);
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
      shown = open.has(whole) ? v.changes : v.changes.slice(0, SOME);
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
        {v.changes.length > shown.length && (
          <ShowAll id={whole}>{`These are the first ${SOME} of ${v.changes.length}.`}</ShowAll>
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
  return (
    <section className="rail">
      <div className="head">
        <h2>IPv4 range</h2>
        <p className="soft">
          Change it when another network has the same one, or when it is full. Each member keeps the last part of its address. You see what changes first.
        </p>
      </div>
      <Form id={id} onSend={see}>
        <div className="fields">
          <Field form={id} id={to} label="IPv4 range" mono saved={n.subnet} hint="Pick one that no network around the members uses." />
        </div>
        <Submit form={id} busy="Looking…" ready={want !== n.subnet && !v}>
          See what changes
        </Submit>
      </Form>
      {v && answer(v)}
    </section>
  );
}

export function RoutesPart({ n, list }: { n: Network; list: Member[] }) {
  const path = `/controller/network/${n.id}`,
    id = `route-${n.id}`,
    to = `to-${n.id}`,
    via = `via-${n.id}`;
  if (!mayChange() && !n.routes.length) return null;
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
  return (
    <section className="rail">
      <div className="head">
        <h2 id="routes" tabIndex={-1}>
          Routes
        </h2>
        <p className="soft">
          A route tells members which one of them leads to other addresses, such as the LAN of an office. Each member decides what it takes: public ranges and
          0.0.0.0/0 only where its user allows them.
        </p>
      </div>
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
          Where it is not known, no member with that address has said it in the last three minutes. The machine may be off, have an older Vein, or not want to
          say. One behind a bridge never says it.
        </p>
      )}
      {mayChange() && (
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
      )}
    </section>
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

export function DnsPart({ n, list }: { n: Network; list: Member[] }) {
  const path = `/controller/network/${n.id}`,
    id = `dns-${n.id}`,
    domain = `domain-${n.id}`,
    servers = `servers-${n.id}`,
    off = `dnsoff-${n.id}`;
  if (!mayChange())
    return (
      n.dns.domain && (
        <section className="rail">
          <h2>Names</h2>
          <dl className="facts">
            <Fact name="Domain">
              <Code>{n.dns.domain}</Code>
            </Fact>
            <Fact name="Name servers">{n.dns.builtIn ? "None needed. Each machine answers itself" : <Code>{n.dns.servers.join(", ")}</Code>}</Fact>
          </dl>
        </section>
      )
    );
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
  return (
    <section className="rail">
      <div className="head">
        <h2>Names</h2>
        <p className="soft">
          A member called nas is found as nas and the domain, on machines that allow it. They look up nothing else here.
          {example && (
            <>
              {" Here that is, for one, "}
              <code>{example.dnsName}</code>.
            </>
          )}
        </p>
      </div>
      {shared.length > 0 && (
        <p className="notice">
          {"More than one member has the name "}
          <Named>{shared[0]}</Named>, so none of them is found by it. Rename all but one.
        </p>
      )}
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
    </section>
  );
}
