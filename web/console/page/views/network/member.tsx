import { memo, type ReactNode } from "react";
import type { Member, Network } from "../../api";
import { ask, learnMember, memberPath, refresh, run, sendOver, wrong } from "../../ask";
import { Button, careful, Code, Copied, Fact, Field, Form, InPlace, type Kind, Meanwhile, Named, State, Submit, Tick, When } from "../../parts";
import { busy, cells, drafts, draw, errors, mayChange, members, open, sights, state, status, typed, type Watched } from "../../state";
import { ADDRESS, clean, dayOf, delay, endOf, HERE, plural, seen, since, tidy, untilWords, whoIs } from "../../text";
import { asksFirst } from "./settings";

/** What a machine says about itself, or nothing. Anybody can say anything, so this never stands where the name does. */
export function says(m: Member) {
  const name = seen(m.claimedName),
    runs = [seen(m.claimedSystem), seen(m.claimedVersion) && `Vein ${m.claimedVersion}`]
      .filter(Boolean)
      .map(x => clean(x))
      .join(", ");
  if (!name)
    return (
      runs && (
        <>
          {"Says it runs "}
          <bdi>{runs}</bdi>
        </>
      )
    );
  return (
    <>
      {"Says it is "}
      <Named>{name}</Named>
      {runs && (
        <>
          {" ("}
          <bdi>{runs}</bdi>)
        </>
      )}
    </>
  );
}

export const isWaiting = (m: Member) => !m.authorized && !m.ignored && !m.ipAssignments.length;

export const isAway = (m: Member) => !m.authorized && !isWaiting(m);

export const isOver = (m: Member) => !!m.until && m.until <= status().clock;

/** What the network uses that the Vein of a machine is too old for, or nothing. */
export const oldFor = (m: Member) =>
  !!m.tooOldFor?.length &&
  `Its Vein is too old for ${m.tooOldFor.map(x => clean(x)).join(" and ")}. ${m.cutOff ? "The network is off there until somebody updates it" : "It cannot reach the members who have that until somebody updates it"}.`;

/** For one that says it has an older version than others. The words are also what finds it. */
export const agedText = (m: Member) => `Vein ${m.claimedVersion}, older than others`;

/** Two machines take turns with one key, as when a disk was copied. */
const isTwice = (m: Member) => Array.isArray(m.usedTwice) && m.usedTwice.length === 2;

const twicePlace = (at: string | undefined) => (at ? <Code>{at}</Code> : "behind a heart");

interface How { kind: Kind; word: string; /** When, if that says more. */ more: string; /** Where it is. */ at: string; /** For the order of a list. */ rank: number }

/** How a member is doing: a word for it, where it is, and when it was last heard from. */
export function howIs(m: Member): How {
  const p = state.peerAt.get(m.address),
    up = p && p.online,
    last = Math.max(m.lastSeen || 0, (p && p.lastReceive) || 0);
  const at = (up && p.paths.length && p.paths[0]!.address) || m.physicalAddress || "";
  if (state.problem)
    return {
      kind: "off",
      word: m.expected ? "Not here yet" : "Not known now",
      more: "",
      at,
      rank: m.address === status().address ? 3e15 : up || m.online ? 2e15 : last,
    };
  if (m.address === status().address) return { kind: "good", word: HERE, more: "", at: "", rank: 3e15 };
  if (m.notFollowed) return { kind: "wait", word: "Has not followed yet", more: "", at, rank: last };
  if (m.authorized && m.cutOff) return { kind: "bad", word: "Its Vein is too old", more: "", at, rank: up || m.online ? 2e15 : last };
  if (isTwice(m)) return { kind: "out", word: "Two machines have its key", more: "", at, rank: 2e15 };
  if (up && p.paths.length) return { kind: "good", word: p.paths[0]!.tcp ? "Direct, over TCP" : "Direct", more: "", at, rank: 2e15 };
  if (up && p.relayed) return { kind: "wait", word: "Through a heart", more: "", at, rank: 2e15 };
  if (m.online || up) return { kind: "good", word: "Online", more: "", at, rank: 2e15 };
  if (m.expected) return { kind: "off", word: "Not here yet", more: "", at, rank: 0 };
  return { kind: "out", word: "Offline", more: last > 0 ? since(last) : "lastSeen" in m ? "never seen" : "", at, rank: last };
}

/** Another key for a member: a stolen or lost one, or a new computer. The new machine gets all that the old one has here. */
function replacePart(n: Network, m: Member): [press: ReactNode, form: ReactNode] {
  const id = `replace-${n.id}-${m.address}`,
    to = `replace-by-${n.id}-${m.address}`,
    who = whoIs(m),
    on = open.has(id),
    waits = (members.get(n.id)?.list || []).filter(isWaiting).slice(0, 100);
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
        if (!ADDRESS.test(want)) throw wrong("Type the address of the new machine, 16 letters and digits.", to);
        if (want === m.address) throw wrong("This is its current address. A new key comes with a new address.", to);
        await ask("POST", memberPath(n.id, m.address), { replacedBy: want });
        open.delete(id);
        open.delete(`more-${n.id}-${m.address}`);
      },
      `${who} has a new key. The old one is out.`,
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
        Replace the key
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
            <p>{`For a key that was stolen or lost, or a new computer. The old key loses the network now and stays out. The new machine gets the name, the IPv4 address, the rights, the groups, the owner, the last day and the note of ${who}. Its IPv6 address is a new one, since that comes from the key.`}</p>
            <div className="fields">
              <Field
                form={id}
                id={to}
                label="Address of the new machine"
                mono
                list={`${id}-list`}
                hint={
                  waits.length
                    ? "Pick one that waits for approval, or type what the Vein app or “vein id” shows there."
                    : "The Vein app or “vein id” shows it there. If it has not asked to join yet, it gets in as soon as it does."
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
                {busy.has(id) ? "Replacing it…" : "Replace it"}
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
  const said = count ? plural(count, "machine", "machines") : "Nobody. No rule lets it reach another machine, or another one reach it";
  // Whoever has it open keeps the button, also when the last one goes.
  if (!count && !on) return <>{said}</>;
  return (
    <div className="stack">
      <span className="row">
        {said}
        <Button onPress={press} id={id} className="small" about={`${on ? "the list of " : ""}machines ${whoIs(m)} sees`} expanded={on}>
          {on ? "Close" : "Show which"}
        </Button>
      </span>
      {on && !got && <p className="soft">{state.problem ? "The list appears when the node answers again." : "Asking for the list…"}</p>}
      {got && got.length > 0 && (
        <ul className="stack">
          {got.slice(0, SHOWN).map(x => (
            <li key={x.address}>
              {seen(x.name) ? <Named>{x.name}</Named> : <Code>{x.address}</Code>}
              <span className="soft">
                {x.rule ? (
                  <>
                    {x.sends ? ", because of " : ", which may reach it because of "}
                    <Code>{x.rule}</Code>
                  </>
                ) : (
                  ", because no rule stops it"
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
      {got && got.length > SHOWN && <span className="hint">{`And ${got.length - SHOWN} more`}</span>}
    </div>
  );
}

/** What is known of a member and what can be done with it, in a row of its own below it. */
function MoreRow({ n, m, how }: { n: Network; m: Member; how: How }) {
  const id = `more-${n.id}-${m.address}`,
    note = `note-${n.id}-${m.address}`,
    noteForm = `notes-${n.id}-${m.address}`,
    out = `out-${n.id}-${m.address}`,
    forget = `forget-${n.id}-${m.address}`,
    who = whoIs(m),
    path = memberPath(n.id, m.address);
  // Older nodes do not know it. They have no reason to know who has not asked, so that tells them apart.
  const [swapButton, swapForm] = "expected" in m && m.address !== status().address ? replacePart(n, m) : [];
  const p = state.peerAt.get(m.address),
    fields: Watched<Member>[] = [{ id: note, label: "Private note", of: x => x.description ?? "" }];
  const owner = `owner-${n.id}-${m.address}`,
    ownerForm = `owners-${n.id}-${m.address}`,
    owners: Watched<Member>[] = [{ id: owner, label: "Owner", of: x => x.owner || "" }];
  const saveOwner = () =>
    run(
      ownerForm,
      () =>
        sendOver(
          ownerForm,
          () => ask<Member>("GET", path),
          learnMember(n.id),
          owners,
          () => ask<Member>("POST", path, { owner: typed(owner, m.owner).trim() }),
        ),
      x => (seen(x.owner) ? `${clean(x.owner)} answers for ${who} now.` : `Nobody answers for ${who} now.`),
      [owner],
    );
  const known = [...new Set((members.get(n.id)?.list || []).map(x => x.owner).filter(seen))].slice(0, 100);
  const last = `until-${n.id}-${m.address}`,
    lastForm = `untils-${n.id}-${m.address}`,
    days: Watched<Member>[] = [{ id: last, label: "Last day", of: x => dayOf(x.until) }];
  const saveLast = () =>
    run(
      lastForm,
      () =>
        sendOver(
          lastForm,
          () => ask<Member>("GET", path),
          learnMember(n.id),
          days,
          async () => {
            const day = typed(last, dayOf(m.until));
            if (day && !/^\d{4}-\d\d-\d\d$/.test(day)) throw wrong("This is not a date.", last);
            return ask<Member>("POST", path, { until: day ? endOf(day) : 0 });
          },
        ),
      x => (x.until ? `${who} is a member until ${untilWords(x.until)}.` : `${who} has no end date.`),
      [last],
    );
  const saveNote = () =>
    run(
      noteForm,
      () =>
        sendOver(
          noteForm,
          () => ask<Member>("GET", path),
          learnMember(n.id),
          fields,
          () => ask<Member>("POST", path, { description: typed(note, m.description).trim() }),
        ),
      "The note is saved.",
      [note],
    );
  const [outButton, outAsks] = m.expected
    ? []
    : careful({
        id: out,
        label: "Put out",
        why: `${who} loses the network now and stays out, also from an open network. It keeps its name and address for when you let it back in.`,
        yes: "Put it out",
        doing: "Putting it out…",
        act: () =>
          run(
            out,
            async () => {
              await ask<Member>("POST", path, { authorized: false });
              open.delete(id);
            },
            `${who} is off the network. You find it under “Put out and ignored”.`,
            [],
            "members",
          ),
        about: who,
      });
  const [forgetButton, forgetAsks] = careful({
    id: forget,
    label: "Forget",
    why: `${who} loses the network, its name and its address. ${asksFirst(n) ? "If it still wants in, it waits for approval again." : "This network is open, so it can come straight back. To keep it out, put it out instead."}`,
    yes: "Forget it",
    doing: "Forgetting it…",
    act: () =>
      run(
        forget,
        async () => {
          await ask("DELETE", path);
          open.delete(id);
        },
        `${who} is forgotten.`,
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
              {"One is "}
              {m.usedTwice![0] && "at "}
              {twicePlace(m.usedTwice![0])}
              {" and one "}
              {m.usedTwice![1] && "at "}
              {twicePlace(m.usedTwice![1])}. Connections to them break again and again.
            </p>
            <p>
              {"If one is a copy of the other, such as from a disk image or a container volume, stop it, remove the file "}
              <code>identity</code>
              {" from its state directory, and start it again. Then it has a key of its own and asks to join."}
            </p>
            <p>If you know of only one, somebody may have stolen the key. Put it out, and give the machine a new key.</p>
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
            <Fact name="Name for programs">
              <Copied text={m.dnsName} what="name for programs" />
            </Fact>
          )}
          {m.dnsNameShared && <Fact name="Name for programs">None. Another member has the same name, so neither can be found by it. Rename one of them</Fact>}
          {how.at && (
            <Fact name={["off", "out"].includes(how.kind) ? "Was last at" : "Is at"}>
              <Code>{how.at}</Code>
            </Fact>
          )}
          {p && p.online && p.latency >= 0 && (
            <Fact name="Round trip">
              <span className="num">{`${delay(p)} from the controller`}</span>
            </Fact>
          )}
          {m.creationTime > 0 && (
            <Fact name="First asked">
              <When at={m.creationTime} />
            </Fact>
          )}
          {n.hides && m.sees !== undefined && (
            <Fact name="Sees">
              <SeesPart n={n} m={m} />
            </Fact>
          )}
          {says(m) && <Fact name="Says about itself">{says(m)}</Fact>}
          {oldFor(m) && <Fact name="Needs an update">{oldFor(m)}</Fact>}
          {m.invitedBy && (
            <Fact name="Let in by">
              {"An invite, made by "}
              <Named>{m.invitedBy}</Named>
            </Fact>
          )}
          {m.stranger && <Fact name="Let in by">Nobody. The network was open when it came</Fact>}
          {m.identity && (
            <Fact name="Key">
              <Code>{m.identity}</Code>
            </Fact>
          )}
          {!mayChange() && !!m.groups?.length && <Fact name="Groups">{m.groups.map(g => `@${g}`).join(" ")}</Fact>}
          {!mayChange() && seen(m.owner) && (
            <Fact name="Owner">
              <Named>{m.owner}</Named>
            </Fact>
          )}
          {!!m.until && <Fact name="Member until">{untilWords(m.until)}</Fact>}
          {!mayChange() && m.activeBridge && <Fact name="Bridge">It may bring in machines behind it</Fact>}
          {!mayChange() && m.whole && <Fact name="Can take over">{m.canTakeOver ? "It has the whole list of members" : "Not yet. It gets the whole list of members as soon as it is there"}</Fact>}
          {!mayChange() && m.description && (
            <Fact name="Note">
              <p className="lines">{clean(m.description, 500, true)}</p>
            </Fact>
          )}
        </dl>
        {mayChange() && (
          <>
            {"owner" in m && (
              <Form id={ownerForm} onSend={saveOwner}>
                <div className="fields">
                  <Field
                    form={ownerForm}
                    id={owner}
                    label="Owner"
                    saved={m.owner}
                    list={`${owner}-known`}
                    hint="Who answers for this machine. Only people who control the network see it."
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
            )}
            {"until" in m && (
              <Form id={lastForm} onSend={saveLast}>
                <div className="fields">
                  <Field
                    form={lastForm}
                    id={last}
                    label="Last day"
                    day
                    saved={dayOf(m.until)}
                    hint="It loses the network at the end of this day by itself. Leave it empty for no end."
                  />
                </div>
                <Meanwhile form={lastForm} now={m} fields={days} send={saveLast} />
                <Submit form={lastForm} busy="Saving…" ready={drafts.has(last)}>
                  Save last day
                </Submit>
              </Form>
            )}
            {"description" in m && (
              <Form id={noteForm} onSend={saveNote}>
                <div className="fields">
                  <Field form={noteForm} id={note} label="Private note" saved={m.description} lines wide hint="Only people who control the network see it." />
                </div>
                <Meanwhile form={noteForm} now={m} fields={fields} send={saveNote} />
                <Submit form={noteForm} busy="Saving…" ready={drafts.has(note)}>
                  Save note
                </Submit>
              </Form>
            )}
            <Tick
              id={`bridge-${n.id}-${m.address}`}
              label="Bridge"
              hint="It may bring in machines behind it that do not run Vein, such as a whole LAN."
              on={m.activeBridge}
              save={on => ask<Member>("POST", path, { activeBridge: on })}
              done={on => (on ? `${who} is a bridge now.` : `${who} is no bridge any more.`)}
            />
            {n.hides && "whole" in m && m.address !== status().address && (
              <Tick
                id={`whole-${n.id}-${m.address}`}
                label="Can take over the network"
                hint="It gets the whole list of members, also of those that it has nothing to do with. Whoever is to be the controller one day needs that before the day comes."
                on={!!m.whole}
                save={on => ask<Member>("POST", path, { whole: on })}
                done={on => (on ? `${who} gets the whole list of members now.` : `${who} gets only its own part of the list now.`)}
              />
            )}
            <GroupTicks n={n} m={m} />
            <div className="row">
              {swapButton}
              {outButton}
              {forgetButton}
            </div>
            {swapForm}
            {outAsks}
            {forgetAsks}
          </>
        )}
      </td>
    </tr>
  );
}

/** The groups of one member, each a box. */
function GroupTicks({ n, m }: { n: Network; m: Member }) {
  const { groups } = m;
  if (!groups || !n.groups?.length) return null;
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
            return ask<Member>("POST", path, { groups: on ? [...(now.groups ?? []), g.name] : (now.groups ?? []).filter(x => x !== g.name) });
          }}
          done={on => (on ? `${who} is in @${g.name} now.` : `${who} is not in @${g.name} any more.`)}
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
  const save = (change: object) => ask<Member>("POST", path, change);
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
          what={seen(m.name) ? "the name" : `the name of ${m.address}`}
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
      {!!m.groups?.length && <p className="note soft">{m.groups.map(g => `@${g}`).join(" ")}</p>}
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
          {"Says it is "}
          <Named>{m.claimedName}</Named>
        </p>
      )}
      {m.behind && !m.cutOff && <p className="note soft">{clean(agedText(m))}</p>}
    </td>
    <td role="cell" className="m-ip">
      {edits ? (
        <InPlace
          id={ip}
          what={`the IPv4 address of ${who}`}
          saved={v4}
          shown={v4}
          mono
          none="–"
          now={now(x => x.ipAssignments[0] || "")}
          save={x => {
            if (!x) throw wrong(`Type an address in ${subnet}.`, ip);
            return save({ ipAssignments: [x] });
          }}
        />
      ) : (
        <code>{v4 || "–"}</code>
      )}
    </td>
    <td role="cell" className="m-how">
      <State kind={kind}>{word}</State>
      {more && (
        <span className="soft">
          {", "}
          {more}
        </span>
      )}
      {m.activeBridge && <p className="soft">Bridge</p>}
      {m.whole && <p className="soft">{m.canTakeOver ? "Can take over" : "Gets the whole list"}</p>}
      {!!m.until && <p className="soft m-until">{`Until ${untilWords(m.until)}`}</p>}
    </td>
    <td role="cell" className="m-at">
      {at ? <code className="soft">{clean(at)}</code> : <span className="soft">–</span>}
    </td>
    <td role="cell" className="act">
      <button id={id} type="button" className="small" aria-expanded={shown} aria-label={`More about ${who}`} onClick={toggle}>
        {shown ? "Less" : "More"}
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
