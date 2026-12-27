/** One setting of a network: its name, how it is now, and a button that opens its form below that. */
import { Link } from "@tanstack/react-router";
import { type ReactNode, useLayoutEffect } from "react";
import type { Network } from "../../api";
import { Button } from "../../parts";
import { drafts, draw, errors, labels, open, say, state } from "../../state";

export type Setting = "name" | "who" | "rules" | "groups" | "hide" | "routes" | "names" | "range" | "broadcasts" | "connections" | "limit" | "lost" | "log";

/** What stands in `open` for a row whose form is open. */
export const rowOf = (what: Setting, n: Network) => (what === "log" ? `log-${n.id}` : `set-${what}-${n.id}`);

interface RowOptions {
  n: Network;
  what: Setting;
  name: string;
  /** How it is now. It may leave out what the open form shows anyway. */
  now: (shown: boolean) => ReactNode;
  /** What the button says, or nothing for who may only look. */
  change?: string | false;
  /** What the button is about, if its words do not say it. */
  about?: string;
  /** The fields of the form. With something unsaved in one of them the row is open. */
  fields?: string[];
  /** Its forms, buttons and boxes. With a question or an error of one of them the row is open too. */
  forms?: string[];
  /** Something else that has to be seen. */
  held?: boolean;
  onOpen?: () => void;
  children?: ReactNode;
}

export function Row({ n, what, name, now, change, about, fields = [], forms = [], held, onOpen, children }: RowOptions) {
  const key = rowOf(what, n),
    unsaved = fields.find(f => drafts.has(f)),
    holds = Boolean(change) && (held || unsaved !== undefined || forms.some(f => errors.has(f) || state.asking === f)),
    shown = Boolean(change) && (open.has(key) || holds);
  // It stays open when that is over, or the form would go from under somebody who has just saved it.
  useLayoutEffect(() => {
    if (holds) open.add(key);
  });
  const press = () => {
    if (!shown) open.add(key);
    else if (unsaved !== undefined) {
      state.focusNext = unsaved;
      say(`“${labels.get(unsaved) || name}” is not saved yet, so this stays open. Save it, or undo the change.`);
    } else {
      open.delete(key);
      for (const f of forms) {
        errors.delete(f);
        if (state.asking === f) state.asking = "";
      }
    }
    draw();
    if (!shown) onOpen?.();
  };
  return (
    <Line id={what} name={name} now={now(shown)} press={change && <Button onPress={press} id={`${key}-change`} className="small" about={shown ? name.toLowerCase() : about} expanded={shown}>{shown ? "Close" : change}</Button>}>
      {shown && children}
    </Line>
  );
}

/** How a row looks. The name can take the focus, for when what had it is gone. */
export const Line = ({ id, name, now, press, children }: { id: string; name: string; now?: ReactNode; press?: ReactNode; children?: ReactNode }) => (
  <li>
    <h2 id={id} tabIndex={-1}>
      {name}
    </h2>
    <div className="stack">{now}</div>
    {press}
    {children && <div className="form">{children}</div>}
  </li>
);

/** Leads from the page of the members to a setting, and opens it. */
export const ToSetting = ({ n, what, children }: { n: Network; what: Setting; children: string }) => (
  <Link to="/hosted/$id/settings" params={{ id: n.id }} onClick={() => open.add(rowOf(what, n))}>
    {children}
  </Link>
);
