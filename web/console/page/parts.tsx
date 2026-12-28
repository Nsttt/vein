/** The parts that all views are made of. DESIGN.md says how they look and when to use which. */
import { Fragment, memo, useCallback, useLayoutEffect, useRef, type ChangeEvent, type ComponentProps, type ReactNode } from "react";
import type { Joined, Network } from "./api";
import { choose, run } from "./ask";
import { began, busy, cells, drafts, draw, errors, keep, labels, leaving, open, overtaken, redraw, say, state, turned, typed, unsure, type Watched } from "./state";
import { clean, seen, sentence, since } from "./text";

/** Whether the page itself is moving the focus, so that a field that loses it is not one that somebody has left. */
export const moving = { focus: false };

// ---- Text ----

export const Named = ({ children }: { children: ReactNode }) => <bdi>{clean(children)}</bdi>;
export const Code = ({ children }: { children: ReactNode }) => <code>{clean(children)}</code>;
export const Fact = ({ name, children }: { name: string; children: ReactNode }) => <><dt>{name}</dt><dd>{children}</dd></>;

/** The name of a network, or what stands for it. */
export const LabelOf = ({ n }: { n: { id: string; name: string } }) => seen(n.name) ? <Named>{n.name}</Named> : n.name ? n.id : "Network without a name yet";
/** The first few of `nets`, in a sentence. */
export const Listed = ({ nets }: { nets: (Network | Joined)[] }) => nets.slice(0, 3).map((n, i) => <Fragment key={n.id}>{i > 0 && ", "}“<LabelOf n={n} />”</Fragment>);
/** Says that a range is also that of `nets`, if there are any. */
export const Clash = ({ nets }: { nets: (Network | Joined)[] }) => nets.length > 0 && <p className="notice" role="status">This range overlaps with that of <Listed nets={nets} />. A machine that is on both can reach only one of them there.</p>;

/** How long ago that was, with the whole date for who points at it. */
export function When({ at }: { at: number }) {
  if (!(at > 0 && at < 8e15)) return "–";
  const d = new Date(at);
  return <time dateTime={d.toISOString()} title={d.toLocaleString()}>{since(at)}</time>;
}

export type Kind = "good" | "wait" | "bad" | "out" | "off";
export const State = ({ kind, children }: { kind: Kind; children: ReactNode }) => <span className={`state ${kind}`}>{children}</span>;
/** A state that holds only as long as somebody answers. */
export const Live = ({ kind, children }: { kind: Kind; children: ReactNode }) => state.problem ? <State kind="off">Not known now</State> : <State kind={kind}>{children}</State>;

export const Brand = () => <p className="brand"><img src="/console/mark.svg" alt="Vein" /></p>;

// ---- Buttons ----

interface ButtonOptions {
  id?: string;
  className?: string;
  /** What it is about, for who hears the button without what stands around it. */
  about?: string;
  busy?: boolean;
  expanded?: boolean;
}
export const Button = ({ onPress, id, className, about, busy, expanded, children }: ButtonOptions & { onPress: () => void; children: string }) =>
  <button id={id} type="button" className={className} aria-label={about ? `${children} ${about}` : undefined} aria-disabled={busy || undefined} aria-expanded={expanded} onClick={onPress}>{children}</button>;

/** The button of a form. Where there are many forms, only one with something to send stands out, which is `ready`. */
export const Submit = ({ form, busy: doing, ready = true, className, children }: { form: string; busy: string; ready?: boolean; className?: string; children: string }) =>
  <button type="submit" className={className ?? (ready ? "main" : undefined)} aria-disabled={busy.has(form) || undefined}>{busy.has(form) ? doing : children}</button>;

export function Copy({ text, what, id = `copy-${what.replace(/\W/g, "-")}-${text.slice(0, 24)}` }: { text: string; what: string; id?: string }) {
  const copy = async () => {
    try { await putOnClipboard(text); say(`Copied the ${what}.`); }
    catch { say(`This browser does not let the page copy. The ${what} is ${text}`); }
  };
  return <Button onPress={copy} id={id} className="small" about={`the ${what}`}>Copy</Button>;
}
export const Copied = ({ text, what }: { text: string; what: string }) => <span className="row"><Code>{text}</Code><Copy text={text} what={what} /></span>;
export const Command = ({ id, text, what = "command" }: { id: string; text: string; what?: string }) => <div className="command"><code>{text}</code><Copy text={text} what={what} id={id} /></div>;

/** Over plain HTTP from another machine a browser has only the old way. */
async function putOnClipboard(text: string) {
  // Browsers leave it out there, whatever the types say.
  if (navigator.clipboard as Clipboard | undefined) return navigator.clipboard.writeText(text);
  const area = document.createElement("textarea"), back = document.activeElement;
  area.value = text; area.className = "unseen";
  document.body.append(area);
  area.select();
  const done = document.execCommand("copy");
  area.remove();
  if (back instanceof HTMLElement) back.focus();
  if (!done) throw new Error();
}

// ---- Forms ----

const Plain = memo((props: ComponentProps<"input">) => <input {...props} />);
/** A box or field to type into. React writes the attributes of an `<input>` again whenever something around it is drawn, so this one is
 * only drawn when something about it is new. */
export function Input({ onChange, ...props }: Omit<ComponentProps<"input">, "onChange"> & { onChange: (e: ChangeEvent<HTMLInputElement>) => void }) {
  const latest = useRef(onChange);
  useLayoutEffect(() => { latest.current = onChange; });
  return <Plain {...props} onChange={useCallback((e: ChangeEvent<HTMLInputElement>) => latest.current(e), [])} />;
}

export const Form = ({ id, onSend, children }: { id: string; onSend: () => void; children: ReactNode }) =>
  <form id={`${id}-form`} noValidate onSubmit={e => { e.preventDefault(); onSend(); }}>{children}<ErrorLine form={id} /></form>;

export function ErrorLine({ form }: { form: string }) {
  const e = errors.get(form);
  if (!e) return null;
  if (e.again) return <div className="ask stack" id={`${form}-error`} role="group" aria-label="Members that are too old">
    <p role="alert">{clean(e.text)}</p>
    <div className="row"><Button onPress={e.again} id={`${form}-behind`} className="danger">Leave them behind</Button><Button onPress={() => { errors.delete(form); draw(); }} id={`${form}-behind-no`}>Cancel</Button></div>
  </div>;
  return <p className="error" id={`${form}-error`} role="alert">{e.line ? `Line ${e.line}: ` : ""}{clean(e.text)}</p>;
}

interface FieldOptions {
  /** What the node has. */
  saved?: string;
  hint?: ReactNode;
  example?: string;
  /** The id of a list of suggestions. */
  list?: string;
  fill?: string;
  /** For something that a machine reads. */
  mono?: boolean;
  wide?: boolean;
  narrow?: boolean;
  /** For text of several lines. */
  lines?: boolean;
  secret?: boolean;
  day?: boolean;
  digits?: boolean;
}
export function Field({ form, id, label, saved = "", ...o }: FieldOptions & { form: string; id: string; label: string }) {
  const e = errors.get(form), about = [o.hint && `${id}-hint`, e && `${form}-error`].filter(Boolean).join(" ") || undefined;
  useLayoutEffect(() => {
    labels.set(id, label);
    // It is what the node has, so nobody is typing anything here any more.
    if (drafts.get(id) === saved && !unsure(form, id)) { drafts.delete(id); redraw(); }
  });
  const value = typed(id, saved), both = { id, value, "aria-describedby": about, "aria-invalid": e?.field === id || undefined, onChange: (x: { target: { value: string } }) => keep(id, saved, x.target.value, form) };
  return <div className={o.wide ? "field wide" : o.narrow ? "field narrow" : "field"}>
    <label htmlFor={id}>{label}</label>
    {o.lines ? <textarea {...both} autoComplete="off" rows={Math.min(Math.max(value.split("\n").reduce((n, line) => n + Math.max(1, Math.ceil(line.length / 40)), 0), 2), 8)} />
      : <Input {...both} type={o.secret ? "password" : o.day ? "date" : "text"} className={o.mono ? "mono" : undefined} placeholder={o.example} list={o.list} autoComplete={o.fill || "off"} inputMode={o.digits ? "numeric" : undefined} spellCheck={false} autoCapitalize="off" />}
    {o.hint && <p className="hint" id={`${id}-hint`}>{o.hint}</p>}
  </div>;
}

/** A box or dot with its label, that does nothing by itself. */
export const Pick = ({ id, label, hint, on, group, onPick, children }: { id: string; label: ReactNode; hint?: ReactNode; on: boolean; group?: string; onPick: (on: boolean) => void; children?: ReactNode }) =>
  <div className="tick">
    <Input type={group ? "radio" : "checkbox"} id={id} name={group} checked={on} aria-describedby={hint ? `${id}-hint` : undefined} onChange={e => onPick(e.target.checked)} />
    <label htmlFor={id}>{label}</label>
    {hint && <p className="hint" id={`${id}-hint`}>{hint}</p>}
    {children}
  </div>;

/** A box that saves itself. Of a `group` only one is on, and `ask` stops for a question before anything is saved. `not` says that this
 * time there is nothing to save. Boxes with the same `line` are saved one after the other. */
export function Tick({ id, label, hint, on, save, done, group, ask, not, line }: { id: string; label: string; hint: ReactNode; on: boolean; save: (on: boolean) => Promise<unknown>; done: (on: boolean) => string; group?: string; ask?: boolean; not?: () => boolean; line?: string }) {
  const slot = group || id, now = turned.has(slot) ? turned.get(slot) === (group ? id : true) : on;
  const pick = (want: boolean) => {
    if (ask) { state.asking = id; errors.delete(id); state.focusNext = `${id}-no`; draw(); return; }
    if (not?.()) { draw(); return; }
    void choose(slot, group ? id : want, id, () => save(want), () => done(want), line);
  };
  return <Pick id={id} label={label} hint={hint} on={now} group={group} onPick={pick}>{state.asking !== id && errors.has(id) && <div className="hint"><ErrorLine form={id} /></div>}</Pick>;
}

/** Something that folds out, and stays as it is when somebody comes back to it. */
export const Fold = ({ name, className, id, title, onOpen, children }: { name: string; className?: string; id?: string; title: ReactNode; onOpen?: () => void; children: ReactNode }) =>
  <details className={className} id={id} open={open.has(name)} onToggle={e => {
    // The browser folds it out by itself, and says so a moment later.
    if (e.currentTarget.open === open.has(name)) return;
    if (e.currentTarget.open) open.add(name); else open.delete(name);
    draw();
    if (e.currentTarget.open) onOpen?.();
  }}><summary>{title}</summary>{children}</details>;

/** Shows what somebody else has saved while a draft was open, and asks which one stays. */
export function Meanwhile<T>({ form, now, fields, send }: { form: string; now: T; fields: Watched<T>[]; send: () => void }) {
  const list = overtaken(now, fields) as Watched<T>[];
  if (!list.length) return null;
  const take = () => { for (const f of list) drafts.delete(f.id); errors.delete(form); state.focusNext = list[0]!.id; draw(); };
  const mine = () => { for (const f of list) began.set(f.id, f.of(now)); send(); };
  return <div className="notice meanwhile" role="group" aria-label="Changed by somebody else">
    <p role="status"><strong>Somebody else has changed this while you were typing. </strong>Yours is above, and not saved. The node has this now:</p>
    {list.map(f => <div key={f.id} className="stack">{fields.length > 1 && <p className="soft">{f.label}</p>}{f.of(now) ? <pre tabIndex={0} aria-label={`${f.label}, as the node has it now`}>{clean(f.of(now), 1e5, true)}</pre> : <p>Nothing</p>}</div>)}
    <div className="row"><Button onPress={take} id={`${form}-take`}>Take the new one</Button><Button onPress={mine} id={`${form}-mine`} className="danger" busy={busy.has(form)}>Replace it with mine</Button></div>
  </div>;
}

// ---- Questions ----

interface Asked { id: string; label: string; why: ReactNode; yes: string; doing: string; act: () => void }

/** Asks once more. `why` says what will happen. */
export function Question({ id, label, why, yes, doing, act }: Asked) {
  const stop = () => { state.asking = ""; errors.delete(id); state.focusNext = id; draw(); };
  return <div className="ask stack" role="group" aria-label={label} onKeyDown={e => { if (e.key === "Escape") stop(); }}>
    <p>{why}</p>
    <div className="row"><Button onPress={act} id={`${id}-yes`} className="danger" busy={busy.has(id)}>{busy.has(id) ? doing : yes}</Button><Button onPress={stop} id={`${id}-no`}>Cancel</Button></div>
    <ErrorLine form={id} />
  </div>;
}

/** A button that asks once more, and its question, which goes below the row of the button. So nothing in that row moves. */
export function careful(q: Asked & { about?: string; className?: string }): [press: ReactNode, asks: ReactNode] {
  const { id, label, about, className } = q, on = state.asking === id;
  const press = () => { if (on) state.asking = ""; else { state.asking = id; state.focusNext = `${id}-no`; } errors.delete(id); draw(); };
  return [<Button key={id} onPress={press} id={id} className={className} about={about} expanded={on}>{label}</Button>,
    on ? <Question key={`${id}-ask`} {...q} /> : errors.has(id) && <ErrorLine key={`${id}-error`} form={id} />];
}

// ---- Tables ----

export const Table = ({ label, head, className, children }: { label: string; head: ReactNode[]; className?: string; children: ReactNode }) =>
  <table role="table" aria-label={label} className={className}>
    <thead role="rowgroup"><tr role="row">{head.map((t, i) => typeof t === "object" ? t : <th key={i} scope="col" role="columnheader">{t || <span className="unseen">Actions</span>}</th>)}</tr></thead>
    <tbody role="rowgroup">{children}</tbody>
  </table>;
/** One without a label is the first of its row. */
export const Cell = ({ label, children }: { label?: string; children: ReactNode }) => <td role="cell" data-label={label}>{label ? <div>{children}</div> : children}</td>;
/** The question or error of a row in a table, in a row of its own below it. */
export const belowRow = (columns: number, ...parts: ReactNode[]) => parts.some(Boolean) && <tr className="below" role="row"><td colSpan={columns} role="cell">{parts}</td></tr>;

/** What is shown of a long list, until somebody wants to see all of it. The button goes then, and `next` has the focus. */
export const ShowAll = ({ id, label = "Show all", next = "", children }: { id: string; label?: string; next?: string; children: ReactNode }) =>
  <div className="row"><p className="soft">{children}</p><Button onPress={() => { open.add(id); state.focusNext = next; draw(); }} id={id}>{label}</Button></div>;

// ---- A value that becomes a field ----

/** A value that becomes a field where it stands. Enter saves it, and so does leaving the field. Escape puts it back. `now` asks the node
 * for the value of this moment. */
export function InPlace({ id, what, saved, shown, mono, none, now, save }: { id: string; what: string; saved: string; shown: string; mono?: boolean; none?: string; now: () => Promise<string>; save: (to: string) => unknown }) {
  const e = errors.get(id), here = cells.has(id), look = mono ? "place mono" : "place", name = sentence(what).slice(0, -1);
  const end = (back: boolean) => { cells.delete(id); drafts.delete(id); errors.delete(id); if (back) state.focusNext = `${id}-show`; draw(); };
  const send = (byKey: boolean) => {
    const want = typed(id, saved).trim();
    if (busy.has(id)) return;
    if (want === saved) { end(byKey); return; }
    // Who left the field is somewhere else by now, and stays there.
    void run(id, async () => {
      const at = await now();
      if (began.has(id) && ![began.get(id), want].includes(at)) throw Object.assign(new Error(`Somebody else has changed it to “${clean(at) || "nothing"}”. Yours is not saved.`), { field: `${id}-take` });
      if (at !== want) await save(want);
      cells.delete(id);
    }, "Saved.", [id], byKey ? `${id}-show` : null);
  };
  useLayoutEffect(() => { if (here) { leaving.set(id, () => send(false)); labels.set(id, name); } });
  if (!here) return <button id={`${id}-show`} type="button" className={look} aria-label={`${shown || none}, change ${what}`} onClick={() => { cells.add(id); errors.delete(id); state.focusNext = id; draw(); }}>
    {shown ? <bdi>{shown}</bdi> : <span className="soft">{none}</span>}</button>;
  const newer = overtaken(saved, [{ id, of: x => x }]).length > 0;
  return <div className="stack" id={`${id}-place`}>
    <label htmlFor={id} className="unseen">{name}</label>
    <input id={id} type="text" className={look} value={typed(id, saved)} autoComplete="off" spellCheck={false} autoCapitalize="off" aria-busy={busy.has(id) || undefined}
      aria-describedby={e && `${id}-error`} aria-invalid={e ? true : undefined} onChange={x => keep(id, saved, x.target.value, id)}
      onKeyDown={k => { if (k.key === "Enter" && !k.nativeEvent.isComposing) { k.preventDefault(); send(true); } else if (k.key === "Escape") { k.preventDefault(); end(true); } }}
      // Another window or our own drawing can take the focus too.
      onBlur={k => { if (!moving.focus && document.hasFocus() && cells.has(id) && !document.getElementById(`${id}-place`)?.contains(k.relatedTarget)) send(false); }} />
    {newer && !e && <p className="hint" role="status">Somebody else has changed it to “<bdi>{clean(saved) || "nothing"}</bdi>”. Yours is not saved.</p>}
    <ErrorLine form={id} />
    {newer && <div className="row"><Button onPress={() => end(true)} id={`${id}-take`} className="small">Take the new one</Button><Button onPress={() => { began.set(id, saved); send(true); }} id={`${id}-mine`} className="small">Replace it</Button></div>}
  </div>;
}
