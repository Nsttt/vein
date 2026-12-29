import { Fragment, memo, type ReactNode } from "react";
import type { Member, Network, Peer } from "../../api";
import { ask, learnMember, memberPath, refresh, run, saveOver, wrong } from "../../ask";
import { Button, careful, Code, Copied, Fact, Field, Form, InPlace, type Kind, Meanwhile, Named, State, Submit, Tick, When } from "../../parts";
import { busy, cells, drafts, draw, errors, mayChange, members, open, sights, state, status, typed, type Watched } from "../../state";
import { ADDRESS, clean, dayOf, delay, endOf, HERE, lapse, plural, seen, tidy, untilWords, whoIs } from "../../text";
import { asksFirst } from "./settings";

/** What a machine says about itself, or nothing. */
function claims(m: Member) {
  const all = [seen(m.claimedName), seen(m.claimedSystem), seen(m.claimedVersion) && `Vein ${m.claimedVersion}`].filter(Boolean);
  return (
    all.length > 0 &&
    all.map((x, i) => (
      <Fragment key={i}>
        {i > 0 && " · "}
        <Named>{x}</Named>
      </Fragment>
    ))
  );
}

/** Marks what a machine says about itself. Anybody can say anything, so this never stands where the name does. */
const Claim = ({ children }: { children: ReactNode }) => <>{children} <span className="claim">(self-reported)</span></>;

/** The same, marked. */
export function says(m: Member) {
  const all = claims(m);
  return all && <Claim>{all}</Claim>;
}

export const isPending = (m: Member) => !m.authorized && !m.denied && !m.ipAssignments.length;

/** Revoked, expired or denied. */
export const isAway = (m: Member) => !m.authorized && !isPending(m);

export const isOver = (m: Member) => !!m.until && m.until <= status().clock;

/** What the network uses that the Vein of a machine is too old for, or nothing. */
export const oldFor = (m: Member) =>
  m.tooOldFor.length > 0 &&
  `This version is too old for ${m.tooOldFor.map(x => clean(x)).join(" and ")}. ${m.cutOff ? "The network is off on this machine until it is updated" : "It cannot reach members that have this until it is updated"}.`;

export const OUTDATED = "outdated";
/** For one that says it has an older version than others. The words are also what finds it. */
export const agedText = (m: Member) => `Vein ${m.claimedVersion} (${OUTDATED})`;

/** Two machines take turns with one key, as when a disk was copied. */
const isTwice = (m: Member) => m.usedTwice.length === 2;

const twicePlace = (at: string | undefined) => (at ? <Code>{at}</Code> : "through a heart");

interface How { kind: Kind; word: string; /** Its latency, or for how long it has been offline. */ more: string; /** Where it is. */ at: string; /** For the order of a list. */ rank: number }

/** The latency in whole milliseconds, so that a list need not be drawn again for every little change. */
const latencyOf = (p: Peer) => (p.latency < 0 ? "" : p.latency < 1 ? "<1 ms" : `${Math.round(p.latency)} ms`);

/** How a member is doing: a word for it, where it is, and when it was last heard from. */
export function howIs(m: Member): How {
  const p = state.peerAt.get(m.address),
    up = p && p.online,
    last = Math.max(m.lastSeen, (p && p.lastReceive) || 0);
  const at = (up && p.paths.length && p.paths[0]!.address) || m.physicalAddress;
  if (state.problem)
    return {
      kind: "off",
      word: m.expected ? "Not joined yet" : "Unknown",
      more: "",
      at,
      rank: m.address === status().address ? 3e15 : up || m.online ? 2e15 : last,
    };
  if (m.address === status().address) return { kind: "good", word: HERE, more: "", at: "", rank: 3e15 };
  if (m.notFollowed) return { kind: "wait", word: "Handover pending", more: "", at, rank: last };
  if (m.authorized && m.cutOff) return { kind: "bad", word: "Update required", more: "", at, rank: up || m.online ? 2e15 : last };
  if (isTwice(m)) return { kind: "out", word: "Duplicate key", more: "", at, rank: 2e15 };
  if (up && p.paths.length) return { kind: "good", word: p.paths[0]!.tcp ? "Direct (TCP)" : "Direct", more: latencyOf(p), at, rank: 2e15 };
  if (up && p.relayed) return { kind: "wait", word: "Relayed", more: latencyOf(p), at, rank: 2e15 };
  if (m.online || up) return { kind: "good", word: "Online", more: "", at, rank: 2e15 };
  if (m.expected) return { kind: "off", word: "Not joined yet", more: "", at, rank: 0 };
  return { kind: "out", word: "Offline", more: last > 0 ? lapse(last) : "never seen", at, rank: last };
}

/** Another key for a member: a stolen or lost one, or a new computer. The new machine gets all that the old one has here. */
function replacePart(n: Network, m: Member): [press: ReactNode, form: ReactNode] {
  const id = `replace-${n.id}-${m.address}`,
    to = `replace-by-${n.id}-${m.address}`,
    who = whoIs(m),
    on = open.has(id),
    waits = (members.get(n.id)?.list || []).filter(isPending).slice(0, 100);
  const stop = () => {
    open.delete(id);
    drafts.delete(to);
    errors.delete(id);
    state.focusNext = id;
    draw();
  };
  const swap = () =>
    run(
      id,
      async () => {
        const want = tidy(typed(to));
        if (!ADDRESS.test(want)) throw wrong("Enter the 16-character address of the new machine.", to);
        if (want === m.address) throw wrong("This is the current address. A new key has a new address.", to);
        await ask("POST", memberPath(n.id, m.address), { replacedBy: want });
        open.delete(id);
        open.delete(`more-${n.id}-${m.address}`);
      },
      `Replaced the key of ${who}`,
      [to],
      "members",
    );
  return [
      <Button
        key={id}
        onPress={() => {
          if (on) stop();
          else {
            open.add(id);
            state.focusNext = to;
            draw();
          }
        }}
        id={id}
        about={`of ${who}`}
        expanded={on}>
        Replace key
      </Button>,
      on && (
        <div
          key={`${id}-ask`}
          className="ask stack"
          role="group"
          aria-label={`Replace the key of ${who}`}
          onKeyDown={e => {
            if (e.key === "Escape") stop();
          }}>
          <Form id={id} onSend={swap}>
            <p>{`For a stolen or lost key, or a new computer. The old key loses access now. The new machine gets the name, IPv4 address, permissions, groups, owner, expiry date and note of ${who}. Its IPv6 address changes with the key.`}</p>
            <div className="fields">
              <Field
                form={id}
                id={to}
                label="New machine address"
                mono
                list={`${id}-list`}
                hint={
                  waits.length
                    ? "Select a pending machine, or enter the address shown in the Vein app or by “vein id”."
                    : "Shown in the Vein app or by “vein id”. If the machine has not joined yet, it is approved when it does."
                }
              />
            </div>
            <datalist id={`${id}-list`}>
              {waits.map(x => (
                <option key={x.address} value={x.address}>{clean(seen(x.claimedName) ? x.claimedName : x.name)}</option>
              ))}
            </datalist>
            <div className="row">
              <button type="submit" className="danger" aria-disabled={busy.has(id) ? true : undefined}>
                {busy.has(id) ? "Replacing…" : "Replace key"}
              </button>
              <Button onPress={stop} id={`${id}-no`}>
                Cancel
              </Button>
            </div>
          </Form>
        </div>
      ),
  ];
}

/** How many of those that a machine sees are shown. */
const SHOWN = 100;

/** Whom a machine sees where members are hidden, and by which rule. That can be a long list, so it comes when somebody asks, and stays up to date while it is open. */
function SeesPart({ n, m }: { n: Network; m: Member }) {
  const key = `${n.id}-${m.address}`,
    id = `sees-${key}`,
    on = open.has(id),
    had = on ? sights.get(key) : undefined,
    got = had && had.revision >= n.revision ? had.sees : null,
    // The number is that of the list beside it.
    count = got ? got.length : m.sees;
  const press = () => {
    if (!open.delete(id)) open.add(id);
    // With nobody in the list the button goes too, so a keyboard goes back to the one that has opened all of this.
    if (on && !count) state.focusNext = `more-${key}`;
    draw();
    if (!on) void refresh();
  };
  const said = count ? plural(count, "machine", "machines") : "None. No rule connects it to another machine";
  // Whoever has it open keeps the button, also when the last one goes.
  if (!count && !on) return <>{said}</>;
  return (
    <div className="stack">
      <span className="row">
        {said}
        <Button onPress={press} id={id} className="small" about={`machines ${whoIs(m)} sees`} expanded={on}>
          {on ? "Hide" : "Show"}
        </Button>
      </span>
      {on && !got && <p className="soft">{state.problem ? "Unavailable until the node responds." : "Loading…"}</p>}
      {got && got.length > 0 && (
        <ul className="stack">
          {got.slice(0, SHOWN).map(x => (
            <li key={x.address}>
              {seen(x.name) ? <Named>{x.name}</Named> : <Code>{x.address}</Code>}
              <span className="soft">
                {x.rule ? (
                  <>
                    {x.sends ? " · Outbound: " : " · Inbound: "}
                    <Code>{x.rule}</Code>
                  </>
                ) : (
                  " · No rule blocks it"
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
      {got && got.length > SHOWN && <span className="hint">{`${got.length - SHOWN} more`}</span>}
    </div>
  );
}

/** What is known of a member and what can be done with it, in a row of its own below it. */
function MoreRow({ n, m, how }: { n: Network; m: Member; how: How }) {
  const id = `more-${n.id}-${m.address}`,
    note = `note-${n.id}-${m.address}`,
    noteForm = `notes-${n.id}-${m.address}`,
    out = `revoke-${n.id}-${m.address}`,
    gone = `remove-${n.id}-${m.address}`,
    who = whoIs(m),
    path = memberPath(n.id, m.address);
  const [swapButton, swapForm] = m.address !== status().address ? replacePart(n, m) : [];
  const p = state.peerAt.get(m.address),
    fields: Watched<Member>[] = [{ id: note, label: "Note", of: x => x.description }];
  const owner = `owner-${n.id}-${m.address}`,
    ownerForm = `owners-${n.id}-${m.address}`,
    owners: Watched<Member>[] = [{ id: owner, label: "Owner", of: x => x.owner }];
  const saveOwner = () =>
    saveOver(
      ownerForm,
      path,
      learnMember(n.id),
      owners,
      () => ask<Member>("POST", path, { owner: typed(owner, m.owner).trim() }),
      x => (seen(x.owner) ? `Owner set to ${clean(x.owner)}` : "Owner removed"),
    );
  const known = [...new Set((members.get(n.id)?.list || []).map(x => x.owner).filter(seen))].slice(0, 100);
  const last = `until-${n.id}-${m.address}`,
    lastForm = `untils-${n.id}-${m.address}`,
    days: Watched<Member>[] = [{ id: last, label: "Expires", of: x => dayOf(x.until) }];
  const saveLast = () =>
    saveOver(
      lastForm,
      path,
      learnMember(n.id),
      days,
      async () => {
        const day = typed(last, dayOf(m.until));
        if (day && !/^\d{4}-\d\d-\d\d$/.test(day)) throw wrong("Invalid date.", last);
        return ask<Member>("POST", path, { until: day ? endOf(day) : 0 });
      },
      x => (x.until ? `Access expires ${untilWords(x.until)}` : "Expiry date removed"),
    );
  const saveNote = () =>
    saveOver(
      noteForm,
      path,
      learnMember(n.id),
      fields,
      () => ask<Member>("POST", path, { description: typed(note, m.description).trim() }),
      "Note saved",
    );
  const [outButton, outAsks] = m.expected
    ? []
    : careful({
        id: out,
        label: "Revoke access",
        why: `Revoke access for ${who}? It cannot join again until you restore access. Its name and address are kept.`,
        yes: "Revoke access",
        doing: "Revoking…",
        act: () =>
          run(
            out,
            async () => {
              await ask<Member>("POST", path, { authorized: false });
              open.delete(id);
            },
            `Access revoked for ${who}`,
            [],
            "members",
          ),
        about: `for ${who}`,
      });
  const [goneButton, goneAsks] = careful({
    id: gone,
    label: "Remove",
    why: `Remove ${who}? Its access, name and address are deleted. ${asksFirst(n) ? "To join again, it needs approval." : "This network is open, so it can join again right away. To keep it out, revoke access instead."}`,
    yes: "Remove",
    doing: "Removing…",
    act: () =>
      run(
        gone,
        async () => {
          await ask("DELETE", path);
          open.delete(id);
        },
        `Removed ${who}`,
        [],
        "members",
      ),
    about: who,
  });
  return (
    <tr key={id} className="edit" role="row">
      <td colSpan={6} role="cell">
        {isTwice(m) && !state.problem && (
          <div className="notice bad">
            <p>
              <strong>{"Two machines use this key. "}</strong>
              {"One "}
              {m.usedTwice![0] && "at "}
              {twicePlace(m.usedTwice![0])}
              {" and one "}
              {m.usedTwice![1] && "at "}
              {twicePlace(m.usedTwice![1])}. Their connections are unstable.
            </p>
            <p>
              {"If one is a copy of the other, for example from a disk image or container volume, stop it, delete the file "}
              <code>identity</code>
              {" in its state directory, and start it again. It then joins with its own key."}
            </p>
            <p>If you know only one of them, the key may be stolen. Revoke access and give the machine a new key.</p>
          </div>
        )}
        <dl className="facts">
          <Fact name="Address">
            <Copied text={m.address} what="address" />
          </Fact>
          {m.ipAssignments.length > 0 && (
            <Fact name="IPv4 address">
              <Copied text={m.ipAssignments[0]} what="IPv4 address" />
            </Fact>
          )}
          {m.ipv6 && (
            <Fact name="IPv6 address">
              <Copied text={m.ipv6} what="IPv6 address" />
            </Fact>
          )}
          {m.dnsName && (
            <Fact name="DNS name">
              <Copied text={m.dnsName} what="DNS name" />
            </Fact>
          )}
          {m.dnsNameShared && <Fact name="DNS name">None. Another member has the same name. Rename one of them</Fact>}
          {how.at && (
            <Fact name={["off", "out"].includes(how.kind) ? "Last endpoint" : "Endpoint"}>
              <Code>{how.at}</Code>
            </Fact>
          )}
          {p && p.online && p.latency >= 0 && (
            <Fact name="Latency">
              <span className="num">{`${delay(p)} from the controller`}</span>
            </Fact>
          )}
          {m.creationTime > 0 && (
            <Fact name="First requested">
              <When at={m.creationTime} />
            </Fact>
          )}
          {n.hides && m.sees !== undefined && (
            <Fact name="Sees">
              <SeesPart n={n} m={m} />
            </Fact>
          )}
          {claims(m) && <Fact name="Self-reported">{claims(m)}</Fact>}
          {oldFor(m) && <Fact name="Update required">{oldFor(m)}</Fact>}
          {m.invitedBy && (
            <Fact name="Approved by">
              {"Invite by "}
              <Named>{m.invitedBy}</Named>
            </Fact>
          )}
          {m.stranger && <Fact name="Approved by">Not approved · Joined while the network was open</Fact>}
          {m.identity && (
            <Fact name="Public key">
              <Code>{m.identity}</Code>
            </Fact>
          )}
          {!mayChange() && m.groups.length > 0 && <Fact name="Groups">{m.groups.map(g => `@${g}`).join(" ")}</Fact>}
          {!mayChange() && seen(m.owner) && (
            <Fact name="Owner">
              <Named>{m.owner}</Named>
            </Fact>
          )}
          {!!m.until && <Fact name="Expires">{untilWords(m.until)}</Fact>}
          {!mayChange() && m.activeBridge && <Fact name="Bridge">Connects the LAN behind this machine to the network</Fact>}
          {!mayChange() && m.whole && <Fact name="Can take over">{m.canTakeOver ? "Yes" : "Not yet. It has not received the whole member list"}</Fact>}
          {!mayChange() && m.description && (
            <Fact name="Note">
              <p className="lines">{clean(m.description, 500, true)}</p>
            </Fact>
          )}
        </dl>
        {mayChange() && (
          <>
            <Form id={ownerForm} onSend={saveOwner}>
              <div className="fields">
                <Field
                  form={ownerForm}
                  id={owner}
                  label="Owner (optional)"
                  saved={m.owner}
                  list={`${owner}-known`}
                  hint="Not visible to members."
                />
              </div>
              <datalist id={`${owner}-known`}>
                {known.map(x => (
                  <option key={x} value={x} />
                ))}
              </datalist>
              <Meanwhile form={ownerForm} now={m} fields={owners} send={saveOwner} />
              <Submit form={ownerForm} busy="Saving…" ready={drafts.has(owner)}>
                Save owner
              </Submit>
            </Form>
            <Form id={lastForm} onSend={saveLast}>
              <div className="fields">
                <Field
                  form={lastForm}
                  id={last}
                  label="Expires (optional)"
                  day
                  saved={dayOf(m.until)}
                  hint="Access ends after this date."
                />
              </div>
              <Meanwhile form={lastForm} now={m} fields={days} send={saveLast} />
              <Submit form={lastForm} busy="Saving…" ready={drafts.has(last)}>
                Save expiry date
              </Submit>
            </Form>
            <Form id={noteForm} onSend={saveNote}>
              <div className="fields">
                <Field form={noteForm} id={note} label="Note (optional)" saved={m.description} lines wide hint="Not visible to members." />
              </div>
              <Meanwhile form={noteForm} now={m} fields={fields} send={saveNote} />
              <Submit form={noteForm} busy="Saving…" ready={drafts.has(note)}>
                Save note
              </Submit>
            </Form>
            <Tick
              id={`bridge-${n.id}-${m.address}`}
              label="Bridge"
              hint="Connects the LAN behind this machine to the network."
              on={m.activeBridge}
              save={on => ask<Member>("POST", path, { activeBridge: on })}
              done={on => (on ? "Bridge turned on" : "Bridge turned off")}
            />
            {n.hides && m.address !== status().address && (
              <Tick
                id={`whole-${n.id}-${m.address}`}
                label="Can take over the network"
                hint="Receives the whole member list. Required before a handover to this machine."
                on={m.whole}
                save={on => ask<Member>("POST", path, { whole: on })}
                done={on => (on ? "Takeover turned on" : "Takeover turned off")}
              />
            )}
            <GroupTicks n={n} m={m} />
            <div className="row">
              {swapButton}
              {outButton}
              {goneButton}
            </div>
            {swapForm}
            {outAsks}
            {goneAsks}
          </>
        )}
      </td>
    </tr>
  );
}

/** The groups of one member, each a box. */
function GroupTicks({ n, m }: { n: Network; m: Member }) {
  const { groups } = m;
  if (!n.groups.length) return null;
  const path = memberPath(n.id, m.address),
    who = whoIs(m);
  return (
    <fieldset className="ticks">
      <legend>Groups</legend>
      {n.groups.map(g => (
        <Tick
          id={`in-${n.id}-${m.address}-${g.name}`}
          label={`@${g.name}`}
          hint=""
          on={groups.includes(g.name)}
          line={`groups-${path}`}
          save={async on => {
            const now = await ask<Member>("GET", path);
            return ask<Member>("POST", path, { groups: on ? [...now.groups, g.name] : now.groups.filter(x => x !== g.name) });
          }}
          done={on => (on ? `Added ${who} to @${g.name}` : `Removed ${who} from @${g.name}`)}
        />
      ))}
    </fieldset>
  );
}

interface Row { m: Member; net: string; subnet: string; edits: boolean; shown: boolean; kind: Kind; word: string; more: string; at: string; /** Another number with each drawing, for a row that somebody works on. */ round: number }

/** One member in the list. What somebody works on is drawn each time, all others only when something in them is new. */
const MemberRow = memo(function MemberRow({ m, net, subnet, edits, shown, kind, word, more, at }: Row) {
  const id = `more-${net}-${m.address}`, ip = `ip-${net}-${m.address}`, who = whoIs(m), path = memberPath(net, m.address), v4 = m.ipAssignments[0] || "";
  const toggle = () => {
    if (open.has(id)) open.delete(id); else open.add(id);
    state.asking = "";
    draw();
  };
  const save = (change: object) => ask<Member>("POST", path, change), press = shown ? "Close" : edits ? "Edit" : "Details";
  const now = (of: (x: Member) => string) => async () => {
    const x = await ask<Member>("GET", path);
    learnMember(net)(x);
    return of(x);
  };
  return (
  <tr role="row" className={shown ? "shown" : undefined}>
    <td role="cell" className="m-name">
      {edits ? (
        <InPlace
          id={`name-${net}-${m.address}`}
          what={seen(m.name) ? "name" : `name of ${m.address}`}
          saved={m.name}
          shown={seen(m.name) && clean(m.name)}
          none="No name"
          now={now(x => x.name)}
          save={x => save({ name: x })}
        />
      ) : seen(m.name) ? (
        <Named>{m.name}</Named>
      ) : (
        <span className="soft">No name</span>
      )}
      {m.groups.length > 0 && <p className="note soft">{m.groups.map(g => `@${g}`).join(" ")}</p>}
      {seen(m.owner) && (
        <p className="note soft">
          {"Owner: "}
          <Named>{m.owner}</Named>
        </p>
      )}
      {m.description && <p className="note soft">{clean(m.description, 500, true)}</p>}
    </td>
    <td role="cell" className="m-id">
      <code>{m.address}</code>
      {seen(m.claimedName) && m.claimedName !== m.name && (
        <p className="note soft">
          <Claim><Named>{m.claimedName}</Named></Claim>
        </p>
      )}
      {m.behind && !m.cutOff && <p className="note soft">{clean(agedText(m))}</p>}
    </td>
    <td role="cell" className="m-ip">
      {edits ? (
        <InPlace
          id={ip}
          what={`IPv4 address of ${who}`}
          saved={v4}
          shown={v4}
          mono
          none="–"
          now={now(x => x.ipAssignments[0] || "")}
          save={x => {
            if (!x) throw wrong(`Enter an address in ${subnet}.`, ip);
            return save({ ipAssignments: [x] });
          }}
        />
      ) : (
        <code>{v4 || "–"}</code>
      )}
    </td>
    <td role="cell" className="m-how">
      <State kind={kind}>{more ? `${word} · ${more}` : word}</State>
      {m.activeBridge && <p className="soft">Bridge</p>}
      {m.whole && <p className="soft">{m.canTakeOver ? "Can take over" : "Cannot take over yet"}</p>}
      {!!m.until && <p className="soft m-until">{`Expires ${untilWords(m.until)}`}</p>}
    </td>
    <td role="cell" className="m-at">
      {at ? <code className="soft">{clean(at)}</code> : <span className="soft">–</span>}
    </td>
    <td role="cell" className="act">
      <button id={id} type="button" className="small" aria-expanded={shown} aria-label={`${press} ${who}`} onClick={toggle}>
        {press}
      </button>
    </td>
  </tr>
  );
});

let rounds = 0;
/** A member in the list, and what is known of it below that when somebody has opened it. */
export function MemberRows({ n, m }: { n: Network; m: Member }) {
  const how = howIs(m), shown = open.has(`more-${n.id}-${m.address}`), calm = !cells.has(`name-${n.id}-${m.address}`) && !cells.has(`ip-${n.id}-${m.address}`);
  return (
    <>
      <MemberRow m={m} net={n.id} subnet={n.subnet} edits={mayChange()} shown={shown} kind={how.kind} word={how.word} more={how.more} at={how.at} round={calm ? 0 : ++rounds} />
      {shown && <MoreRow n={n} m={m} how={how} />}
    </>
  );
}
