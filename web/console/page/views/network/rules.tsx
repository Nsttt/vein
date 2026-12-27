import { Fragment, useLayoutEffect } from "react";
import type { Member, Network, Verdict } from "../../api";
import { ask, learnNetwork, run, sendOver, wrong } from "../../ask";
import { belowRow, Button, careful, Cell, Code, Fact, Field, Fold, Form, InPlace, Meanwhile, Named, Pick, Submit, Table } from "../../parts";
import { drafts, draw, errors, keep, labels, mayChange, state, tried, typed, type Watched } from "../../state";
import { clean, plural, seen } from "../../text";
import { Row } from "./row";

const RULES = `# Laptops may open connections to the web servers, and ping them by IPv4 and IPv6
accept tcp from @laptops to @servers dport 443
accept icmp from @laptops to @servers
accept icmp6 from @laptops to @servers

# A machine that is in no group may do nothing
drop from @none

# Nobody may use telnet
drop tcp dport 23`;

const GRAMMAR = `accept|drop [arp|ipv4|ipv6|ethertype 0xNNNN] [tcp|udp|icmp|icmp6|proto N] [syn]
            [from @GROUP] [from RANGE] [to @GROUP] [to RANGE] [sport A[-B]] [dport A[-B]]`;

const ruleOf = (line: string) => line.replace(/#.*/, "").trim().split(/\s+/).join(" ");

/** Whether there is a bare `drop`. It fits everything, so it ends the list, and only what a rule before it allows passes. */
const closes = (text: string) => text.split("\n").some(x => ruleOf(x) === "drop");

/** The same rules, for a network where nobody reaches anybody by default, or everybody does. */
function started(text: string, closed: boolean) {
  if (closed === closes(text)) return text;
  return closed
    ? [text.trimEnd(), "drop"].filter(Boolean).join("\n")
    : text
        .split("\n")
        .filter(x => ruleOf(x) !== "drop")
        .join("\n")
        .trimEnd();
}

const STARTS: [closed: boolean, label: string, hint: string][] = [
  [false, "Everybody reaches everybody", "Rules say what does not pass."],
  [
    true,
    "Nobody reaches anybody until a rule allows it",
    "Rules say what passes. Answers come back by themselves, and machines still find each other.",
  ],
];

export const StartPart = ({ name, legend, closed, hides, pick }: { name: string; legend: string; closed: boolean; hides?: boolean; pick: (closed: boolean) => void }) => (
  <fieldset className="ticks">
    <legend>{legend}</legend>
    {STARTS.map(([on, label, hint]) => (
      <Pick key={label} id={`${name}-${on ? "closed" : "open"}`} group={name} label={label} hint={on && hides ? "Rules say what passes. Two machines see each other only if a rule lets one of them reach the other." : hint} on={closed === on} onPick={() => pick(on)} />
    ))}
  </fieldset>
);

export function GroupsRow({ n, list }: { n: Network; list: Member[] }) {
  if (!n.groups) return null;
  const path = `/controller/network/${n.id}`,
    id = `group-${n.id}`,
    name = `new-group-${n.id}`;
  // The list as it is at this moment, because somebody else may have added a group too.
  const change = (f: (now: string[]) => string[]) => ask<Network>("GET", path).then(now => ask("POST", path, { groups: f((now.groups ?? []).map(g => g.name)) }));
  const row = (g: { name: string; members: number }) => {
    const cellId = `group-name-${n.id}-${g.name}`,
      gone = `group-gone-${n.id}-${g.name}`,
      inside = list.filter(m => m.groups?.includes(g.name));
    const [press, asks] = careful({
        id: gone,
        label: "Remove",
        why: `${g.members ? `${plural(g.members, "machine is", "machines are")} in @${g.name}, and ${g.members === 1 ? "loses" : "lose"} it.` : `Nobody is in @${g.name}.`} The machines stay on the network.`,
        yes: "Remove the group",
        doing: "Removing it…",
        act: () => run(gone, () => change(all => all.filter(x => x !== g.name)), `The group @${g.name} is gone.`, [], "groups"),
        about: `the group ${g.name}`,
      }),
      below = mayChange() && belowRow(3, asks);
    return (
      <Fragment key={g.name}>
      <tr key={g.name} role="row" className={below ? "shown" : undefined}>
        <Cell label="Group">
          {mayChange() ? (
            <InPlace
              id={cellId}
              what={`the name of the group ${g.name}`}
              saved={g.name}
              shown={`@${g.name}`}
              mono
              now={async () => ((await ask<Network>("GET", path)).groups?.some(x => x.name === g.name) ? g.name : "")}
              save={to => ask("POST", path, { renameGroup: { name: g.name, to } })}
            />
          ) : (
            <Code>{`@${g.name}`}</Code>
          )}
        </Cell>
        <Cell label="Machines">
          {inside.length ? (
            <span>
              {inside.slice(0, 5).map((m, i) => (
                <Fragment key={m.address}>
                  {i > 0 && ", "}
                  {seen(m.name) ? <Named>{m.name}</Named> : <Code>{m.address}</Code>}
                </Fragment>
              ))}
              {inside.length > 5 && ` and ${inside.length - 5} more`}
            </span>
          ) : (
            "Nobody"
          )}
        </Cell>
        {mayChange() && (
          <td className="act" role="cell">
            {press}
          </td>
        )}
      </tr>
      {below}
      </Fragment>
    );
  };
  const table = n.groups.length > 0 && (
    <Table label="Groups" head={["Group", "Machines", ...(mayChange() ? [""] : [])]}>
      {n.groups.map(row)}
    </Table>
  );
  const some = n.groups.slice(0, 5),
    inShort = (
      <>
        {some.map(g => (
          <span key={g.name}>
            <Code>{`@${g.name}`}</Code>
            <span className="soft">{` ${g.members ? plural(g.members, "machine", "machines") : "nobody"}`}</span>
          </span>
        ))}
        {n.groups.length > some.length && <span className="hint">{`And ${n.groups.length - some.length} more`}</span>}
      </>
    );
  return (
    <Row
      n={n}
      what="groups"
      name="Groups"
      now={shown => (!table ? <span className="soft">None</span> : !mayChange() ? table : shown ? <span>{plural(n.groups!.length, "group", "groups")}</span> : inShort)}
      change={mayChange() && (table ? "Change" : "Add a group")}
      about={table ? "groups" : undefined}
      fields={[name, ...n.groups.map(g => `group-name-${n.id}-${g.name}`)]}
      forms={[id, ...n.groups.flatMap(g => [`group-name-${n.id}-${g.name}`, `group-gone-${n.id}-${g.name}`])]}>
      <p className="soft">
        Rules can name a group, so a machine that comes into it needs no rule of its own. You put a machine into groups under “More” in the list of members.
      </p>
      {table}
      <Form
        id={id}
        onSend={() =>
          run(
            id,
            async () => {
              const x = typed(name).trim().replace(/^@/, "").toLowerCase();
              if (!x) throw wrong("Type a name, such as laptops.", name);
              if (n.groups?.some(g => g.name === x)) throw wrong("There is a group with this name already.", name);
              await change(all => [...all, x]);
            },
            "The group is ready. Put machines into it under “More” in the list of members.",
            [name],
            name,
          )
        }>
        <div className="fields">
          <Field form={id} id={name} label="New group" mono example="laptops" hint="Small letters, digits, - and _." />
        </div>
        <Submit form={id} busy="Adding…" ready={drafts.has(name)}>
          Add group
        </Submit>
      </Form>
    </Row>
  );
}

/** May one machine open something to another? It goes by the rules in the box, saved or not. */
function TryPart({ n, list, text, draft }: { n: Network; list: Member[]; text: string; draft: boolean }) {
  if (!n.groups) return null;
  const id = `try-${n.id}`,
    at = (x: string) => `find-try-${x}-${n.id}`,
    kind = typed(at("kind"), "tcp"),
    all = list.filter(m => m.authorized && m.identity),
    lines = text.split("\n");
  const asked = JSON.stringify([typed(at("from")), typed(at("to")), kind, kind === "ping" ? "" : typed(at("port")), text]),
    last = tried.get(n.id),
    results = last && last.asked === asked ? last.results : null;
  // Lines without a rule are not counted by the node.
  const lineOf = (number: number) => lines.map((x, i) => ruleOf(x) ? i + 1 : 0).filter(Boolean)[number - 1];
  const find = (x: "from" | "to") => {
    const word = typed(at(x)).trim(),
      found = all.filter(m => [m.name, clean(m.name), m.address, m.ipAssignments[0]].includes(word));
    if (!word) throw wrong(x === "from" ? "Type the machine that opens the connection." : "Type the machine that it wants to reach.", at(x));
    if (found.length !== 1) throw wrong(found.length ? "More than one machine has this name. Type its address." : "No member has this name or address.", at(x));
    return found[0]!.address;
  };
  const go = () =>
    run(
      id,
      async () => {
        const body = { from: find("from"), to: find("to"), protocol: kind },
          port = typed(at("port")).trim(),
          open = kind !== "ping";
        if (open && (!/^\d{1,5}$/.test(port) || Number(port) < 1 || Number(port) > 65535)) throw wrong("Type a port from 1 to 65535.", at("port"));
        const says = await ask<{ results: Verdict[] }>("POST", `/controller/network/${n.id}/test`, { ...body, ...(open && { port: Number(port) }), ...(draft && { rules: lines }) });
        tried.set(n.id, { asked, results: says.results });
      },
      null,
      [],
      null,
    );
  const why = (number: number, rule: string) => (number ? <>{`Line ${lineOf(number)} decides: `}<Code>{rule}</Code></> : "No rule matches");
  return (
    <div className="stack">
      <h3>Try it out</h3>
      <p className="soft">
        {"Can one machine reach another in this way? Nothing is sent. "}
        {draft && "It goes by the rules above, which are not saved yet."}
      </p>
      <Form id={id} onSend={go}>
        <div className="fields">
          <Field form={id} id={at("from")} label="From machine" list={at("who")} hint="The name or address of a member." />
          <Field form={id} id={at("to")} label="To machine" list={at("who")} />
          <div className="field narrow">
            <label htmlFor={at("kind")}>Protocol</label>
            <select
              id={at("kind")}
              value={kind}
              onChange={e => {
                drafts.set(at("kind"), e.target.value);
                draw();
              }}>
              {[
                ["tcp", "TCP"],
                ["udp", "UDP"],
                ["ping", "Ping"],
              ].map(([x, label]) => (
                <option key={x} value={x}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          {kind !== "ping" && <Field form={id} id={at("port")} label="Port" digits narrow />}
        </div>
        <datalist id={at("who")}>
          {all.slice(0, 200).map(m => (
            <option key={m.address} value={seen(m.name) ? clean(m.name) : m.address} />
          ))}
        </datalist>
        <Submit form={id} busy="Trying…" ready={!results}>
          Try it
        </Submit>
      </Form>
      {results && (
        <dl key="said" className="facts" role="status">
          {results.map(r => (
            <Fact key={r.ip} name={r.ip}>
              <div className="stack">
                <strong>{r.passes ? (r.answered ? "Yes" : "It arrives, but no answer comes back") : "No"}</strong>
                <span>{why(r.rule, r.text)}</span>
                {r.passes && !r.answered && (
                  <span>
                    {"For the answer: "}
                    {why(r.answerRule, r.answerText)}
                  </span>
                )}
              </div>
            </Fact>
          ))}
        </dl>
      )}
    </div>
  );
}

/** How the rules are now, in words. The first bare `accept` or `drop` fits everything, so it says what holds for all, and only what comes
 * before it and decides otherwise is an exception. */
function inWords(n: Network) {
  const rules = n.rules.map(ruleOf).filter(Boolean),
    last = rules.findIndex(x => x === "accept" || x === "drop"),
    closed = rules[last] === "drop",
    but = (last < 0 ? rules : rules.slice(0, last)).filter(x => x.startsWith("accept") === closed).length;
  return `${closed ? "Nobody reaches anybody" : "Everybody reaches everybody"}${but ? `, except for ${plural(but, "rule", "rules")}` : ""}`;
}

export function RulesRow({ n, list }: { n: Network; list: Member[] }) {
  const some = n.rules.slice(0, 3);
  const now = (shown: boolean) => (
    <>
      <span>{inWords(n)}</span>
      {!mayChange()
        ? n.rules.length > 0 && (
            <pre tabIndex={0} aria-label="Rules">
              {n.rules.map(r => clean(r)).join("\n")}
            </pre>
          )
        : !shown && (
            <>
              {some.map((r, i) => (
                <span key={i} className="soft">
                  <Code>{r}</Code>
                </span>
              ))}
              {n.rules.length > some.length && <span className="hint">{`And ${n.rules.length - some.length} more`}</span>}
            </>
          )}
    </>
  );
  return (
    <Row n={n} what="rules" name="Rules" now={now} change={mayChange() && (n.groups ? "Change or try out" : "Change")} about="rules" fields={[`text-${n.id}`]} forms={[`rules-${n.id}`, `try-${n.id}`]}>
      <RulesPart n={n} list={list} />
    </Row>
  );
}

function RulesPart({ n, list }: { n: Network; list: Member[] }) {
  const path = `/controller/network/${n.id}`,
    id = `rules-${n.id}`,
    box = `text-${n.id}`,
    saved = n.rules.join("\n"),
    text = typed(box, saved);
  const count = text.split("\n").length,
    bad = errors.get(id),
    line = bad && bad.line && bad.line <= count ? bad.line : 0,
    closed = closes(text);
  const fields: Watched<Network>[] = [{ id: box, label: "Rules", of: x => x.rules.join("\n") }];
  useLayoutEffect(() => { labels.set(box, "Rules"); });
  const save = () =>
    run(
      id,
      () =>
        sendOver(
          id,
          () => ask<Network>("GET", path),
          learnNetwork,
          fields,
          now => ask<Network>("POST", path, { rules: typed(box, now.rules.join("\n")).split("\n") }),
        ),
      r =>
        !r.rules.length
          ? "No rules: everything passes."
          : r.closed && r.rules.length === 1
            ? "Nobody reaches anybody now."
            : `${plural(r.rules.length, "rule is", "rules are")} in force.`,
      [box],
    ).then(() => {
      const e = errors.get(id),
        area = document.getElementById(box);
      if (!e || !e.line || !(area instanceof HTMLTextAreaElement)) return;
      const lines = area.value.split("\n"),
        from = lines.slice(0, e.line - 1).join("\n").length + (e.line > 1 ? 1 : 0);
      area.focus();
      area.setSelectionRange(from, from + (lines[e.line - 1] || "").length);
    });
  return (
    <>
      <p className="soft">
        {"What may pass between members, one rule on each line. The first one that matches decides. "}
        {closed ? (
          <>
            {"What matches no rule before the line with only "}
            <code>drop</code>
            {" does not pass."}
          </>
        ) : (
          "What matches no rule passes."
        )}
      </p>
      {n.groups && (
        <StartPart
          name={`start-${n.id}`}
          legend="Without a rule"
          closed={closed}
          pick={on => {
            errors.delete(id);
            keep(box, saved, started(text, on), id);
          }}
        />
      )}
      <Form id={id} onSend={save}>
        <label htmlFor={box} className="unseen">
          Rules, one on each line
        </label>
        <div className="rules">
          <div className="gutter" aria-hidden="true">
            {Array.from({ length: Math.max(count, 5) }, (_, i) => (
              <span key={i} className={i + 1 === line ? "wrong" : undefined}>{String(i + 1)}</span>
            ))}
          </div>
          <div className="paper">
            {line > 0 && <div className="stripe" style={{ top: `${8 + 26 * (line - 1)}px` }} />}
            <textarea
                            id={box}
              rows={Math.max(count, 5)}
              wrap="off"
              spellCheck={false}
              autoCapitalize="off"
              autoComplete="off"
              value={text}
              placeholder="drop tcp dport 23"
              aria-invalid={bad ? true : undefined}
              aria-describedby={bad ? `${id}-error` : undefined}
              onChange={e => {
                errors.delete(id);
                keep(box, saved, e.target.value, id);
              }}
            />
          </div>
        </div>
        <Meanwhile form={id} now={n} fields={fields} send={save} />
        <div className="row">
          <Submit form={id} busy="Saving…" ready={drafts.has(box)}>
            Save rules
          </Submit>
          {drafts.has(box) && (
            <Button
              onPress={() => {
                drafts.delete(box);
                errors.delete(id);
                state.focusNext = box;
                draw();
              }}>
              Undo changes
            </Button>
          )}
          <span className="hint">Comments are not kept.</span>
        </div>
      </Form>
      <Fold name="grammar" title="How to write rules">
        <div className="stack">
          <pre tabIndex={0} aria-label="An example">
            {RULES}
          </pre>
          <p>
            {
              "All words that a rule may have, in this order. A group is about the machine that sends or gets something, whatever address it uses, and what is behind a bridge counts as the bridge. "
            }
            <code>@none</code>
            {" stands for all that are in no group. "}
            <code>syn</code>
            {" matches the first packet of a TCP connection."}
          </p>
          <pre tabIndex={0} aria-label="The grammar">
            {GRAMMAR}
          </pre>
        </div>
      </Fold>
      <TryPart n={n} list={list} text={text} draft={drafts.has(box)} />
    </>
  );
}
