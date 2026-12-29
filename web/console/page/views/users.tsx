import { Link } from "@tanstack/react-router";
import { Fragment, type ReactNode } from "react";
import type { Role, User } from "../api";
import { askConsole, run, wrong } from "../ask";
import { belowRow, Button, careful, Cell, Code, ErrorLine, Field, Form, LabelOf, Named, Pick, State, Submit, Table } from "../parts";
import { busy, drafts, draw, errors, open, state, typed } from "../state";
import { clean, dayOf, endOf, inWords, names } from "../text";
import { LogPart } from "./log";

export function userPath(name: string) {
  // A browser takes a path of dots for another path.
  if (!/^[a-z0-9._-]{1,32}$/.test(name) || /^\.+$/.test(name))
    throw wrong("User names have up to 32 characters: a-z, 0-9, dots, dashes and underscores.", "user-name");
  return `user/${name}`;
}

const LETTERS = "abcdefghjkmnpqrstvwxyz23456789";

/** 80 bits, in letters that nobody takes for another. */
function suggestion() {
  const all = [];
  while (all.length < 17) for (const x of crypto.getRandomValues(new Uint8Array(32))) if (x < 240 && all.length < 17) all.push(LETTERS[x % 30]);
  return all.join("").replace(/^(.{6})(.{6})(.*)$/, "$1-$2-$3");
}

/** Says to password managers whose password a form is about. People see it above the form. */
export const Whose = ({ name }: { name: string }) => <input type="text" name="username" autoComplete="username" value={name} readOnly hidden />;

/** A new password, which can be shown, because somebody may have to pass it on. */
function NewPassword({ form, id, label, hint }: { form: string; id: string; label: string; hint: string }) {
  const seen = open.has(`${id}-seen`);
  return (
    <div className="stack secret">
      <Field form={form} id={id} label={label} secret={!seen} mono={seen} fill="new-password" hint={hint} />
      <div className="row">
        <Pick id={`${id}-seen`} label="Show password" on={seen} onPick={on => { if (on) open.add(`${id}-seen`); else open.delete(`${id}-seen`); draw(); }} />
        <Button
          onPress={() => {
            drafts.set(id, suggestion());
            open.add(`${id}-seen`);
            draw();
          }}
          id={`${id}-make`}
          className="small">
          Generate
        </Button>
      </div>
    </div>
  );
}

type Rights = Pick<User, "role" | "networks" | "until">;

/** What was chosen, or what is saved. */
const roleOf = (k: string, u: Rights) => (drafts.get(`${k}-role`) as Role | undefined) || u.role;
const netsOf = (k: string, u: Rights) => (drafts.get(`${k}-nets`) as string[] | undefined) || u.networks || [];

/** The role of a user, the networks that go with it, and an expiry date. `k` begins the names of the fields, and `u` is what is saved. */
function RightsFields({ form, k, u }: { form: string; k: string; u: Rights }) {
  const role = roleOf(k, u),
    mine = netsOf(k, u),
    set = (name: string, value: string | string[]) => {
      drafts.set(`${k}-${name}`, value);
      draw();
    };
  const pick = (value: Role, hint: string) => (
    <Pick id={`${k}-role-${value}`} group={`${k}-role`} label={ROLE[value]} hint={hint} on={role === value} onPick={() => set("role", value)} />
  );
  const all = [
    ...state.hosted.map(n => ({ id: n.id, label: <LabelOf n={n} /> })),
    ...mine.filter(x => !state.hosted.some(n => n.id === x)).map(id => ({ id, label: <><Code>{id}</Code> (not available)</> })),
  ];
  return (
    <>
      <fieldset className="ticks">
        <legend>Role</legend>
        {pick("viewer", "Can view all networks.")}
        {pick("networks", "Can manage selected networks.")}
        {pick("admin", "Full access, including users.")}
      </fieldset>
      {role === "networks" && (
        <fieldset className="ticks">
          <legend>Networks</legend>
          {all.map(n => (
            <Pick key={n.id} id={`${k}-net-${n.id}`} label={n.label} on={mine.includes(n.id)} onPick={on => set("nets", on ? [...mine, n.id] : mine.filter(x => x !== n.id))} />
          ))}
          {!all.length && <p className="soft">{state.problem ? "Unavailable until the node responds." : "No networks yet"}</p>}
        </fieldset>
      )}
      <Field
        form={form}
        id={`${k}-until`}
        label="Expires (optional)"
        day
        saved={dayOf(u.until)}
        hint="Sign-in stops after this date."
      />
    </>
  );
}

/** What of it is to be sent. */
function rightsOf(k: string, u: Rights) {
  const role = roleOf(k, u),
    mine = netsOf(k, u),
    day = typed(`${k}-until`, dayOf(u.until));
  if (role === "networks" && !mine.length) throw wrong("Select at least one network.", "");
  if (day && !/^\d{4}-\d\d-\d\d$/.test(day)) throw wrong("Invalid date.", `${k}-until`);
  return { role, ...(role === "networks" && { networks: mine }), ...(day !== dayOf(u.until) && { until: day ? endOf(day) : 0 }) };
}

const rightsDrafts = (k: string) => [`${k}-role`, `${k}-nets`, `${k}-until`];

const ROLE: Record<Role, string> = { admin: "Admin", networks: "Network admin", viewer: "Viewer" };

function UserRow({ u, last }: { u: User; last: boolean }) {
  const id = `user-${u.name}`,
    pass = `pass-${u.name}`,
    gone = `gone-${u.name}`,
    me = u.name === state.session!.user,
    shown = clean(u.name);
  const role = u.role === "admin" ? "viewer" : "admin",
    set = (body: object) => askConsole("POST", userPath(u.name), body),
    turn = `role-${u.name}`;
  const change = () => run(turn, () => set({ role }), `${shown} is now ${role === "admin" ? "an admin" : "a viewer"}`, [], turn);
  const [turnButton, turnAsks] = last
    ? []
    : role === "admin"
      ? careful({
          id: turn,
          label: "Make admin",
          why: `Make ${shown} an admin? They can manage all networks and users, including you.`,
          yes: "Make admin",
          doing: "Saving…",
          act: change,
          about: `of ${shown}`,
        })
      : me
        ? careful({
            id: turn,
            label: "Make viewer",
            why: "Make yourself a viewer? You can no longer make changes, and only another admin can undo this.",
            yes: "Make viewer",
            doing: "Saving…",
            act: change,
            about: `of ${shown}`,
          })
        : [
            <Button key="turn" onPress={change} id={turn} about={`of ${shown}`} busy={busy.has(turn)}>
              Make viewer
            </Button>,
            errors.has(turn) && <ErrorLine key="error" form={turn} />,
          ];
  const [goneButton, goneAsks] = last
    ? []
    : careful({
        id: gone,
        label: "Remove",
        why: me
          ? "Remove yourself? You are signed out, and only another admin can add you again."
          : `Remove ${shown}? They are signed out and can no longer sign in. Networks are not affected.`,
        yes: "Remove user",
        doing: "Removing…",
        act: () => run(gone, () => askConsole("DELETE", userPath(u.name)), `Removed ${shown}`, [], "users"),
        about: shown,
      });
  const below = belowRow(3, turnAsks, goneAsks),
    rights = `rights-${u.name}`,
    over = u.until && u.until <= Date.now();
  const its = (u.networks || []).map(x => state.hosted.find(n => n.id === x)).filter(n => n !== undefined);
  const edit = (kids: ReactNode) => (
    <tr className="edit" role="row">
      <td colSpan={3} role="cell">
        {kids}
      </td>
    </tr>
  );
  const row = (
    <tr role="row" className={below || open.has(id) || open.has(rights) ? "shown" : undefined}>
      <Cell>
        <span className="row">
          <Named>{u.name}</Named>
          {me && <span className="soft">(you)</span>}
        </span>
      </Cell>
      <Cell label="Role">
        <div className="stack">
          <span>{ROLE[u.role] || clean(u.role)}</span>
          {its.length > 0 && (
            <span className="soft">
              {its.map((n, i) => (
                <Fragment key={n.id}>
                  {i > 0 && ", "}
                  <LabelOf n={n} />
                </Fragment>
              ))}
            </span>
          )}
          {u.until && (over ? <State kind="bad">{`Expired on ${inWords(u.until)}`}</State> : <span className="soft">{`Expires ${inWords(u.until)}`}</span>)}
        </div>
      </Cell>
      <td className="act" role="cell">
        <div className="row">
          {me ? (
            <Link to="/account">Change password</Link>
          ) : (
            <Button
              onPress={() => {
                if (open.has(id)) open.delete(id);
                else {
                  open.add(id);
                  state.focusNext = pass;
                }
                draw();
              }}
              id={id}
              about={`of ${shown}`}
              expanded={open.has(id)}>
              Reset password
            </Button>
          )}
          {!me && !last && (
            <Button
              onPress={() => {
                if (open.has(rights)) {
                  open.delete(rights);
                  for (const x of rightsDrafts(rights)) drafts.delete(x);
                } else {
                  open.add(rights);
                  state.focusNext = `${rights}-role-${u.role}`;
                }
                errors.delete(rights);
                draw();
              }}
              id={rights}
              about={`of ${shown}`}
              expanded={open.has(rights)}>
              Edit access
            </Button>
          )}
          {turnButton}
          {goneButton}
        </div>
        {last && <p className="hint">The only admin without an expiry date. Add another one before you change this one.</p>}
      </td>
    </tr>
  );
  return (
    <>
      {row}
      {below}
      {open.has(rights) &&
        !me &&
        edit(
          <Form
            id={rights}
            onSend={() =>
              run(
                rights,
                async () => {
                  await set(rightsOf(rights, u));
                  open.delete(rights);
                },
                "Saved",
                rightsDrafts(rights),
                rights,
              )
            }>
            <RightsFields form={rights} k={rights} u={u} />
            <Submit form={rights} busy="Saving…" ready={rightsDrafts(rights).some(x => drafts.has(x))}>
              Save
            </Submit>
          </Form>,
        )}
      {open.has(id) &&
        edit(
          <Form
            id={id}
            onSend={() =>
              run(
                id,
                async () => {
                  if (!typed(pass)) throw wrong("Enter a new password.", pass);
                  await set({ password: typed(pass) });
                  open.delete(id);
                  open.delete(`${pass}-seen`);
                },
                `Password changed. ${shown} must sign in again.`,
                [pass],
                id,
              )
            }>
            <Whose name={u.name} />
            <NewPassword form={id} id={pass} label={`New password for ${shown}`} hint="Signs them out everywhere." />
            <Submit form={id} busy="Saving…" ready={drafts.has(pass)}>
              Reset password
            </Submit>
          </Form>,
        )}
    </>
  );
}

export function UsersView() {
  const head = (
    <div className="head">
      <h1 id="title" tabIndex={-1}>
        Users
      </h1>
      <p className="soft">
        People who can sign in to this console.
      </p>
    </div>
  );
  if (!state.users)
    return (
      <>
        {head}
        <p className="soft">Loading users…</p>
      </>
    );
  const lasting = (u: User) => u.role === "admin" && !u.until,
    admins = state.users.filter(lasting).length;
  return (
    <>
      {head}
      <section>
        <h2 id="users" tabIndex={-1} className="unseen">
          All users
        </h2>
        <Table label="Users" head={["Name", "Role", ""]} className="accounts">
          {[...state.users]
            .sort((a, b) => names.compare(a.name, b.name))
            .map(u => <UserRow key={u.name} u={u} last={lasting(u) && admins === 1} />)}
        </Table>
      </section>
      <section>
        <h2>Add user</h2>
        <Form
          id="user"
          onSend={() =>
            run(
              "user",
              async () => {
                const name = typed("user-name").trim(),
                  password = typed("user-password");
                if (!name) throw wrong("Enter a name.", "user-name");
                // The console would give that user a new password.
                if (state.users?.some(u => u.name === name)) throw wrong("This name is already in use.", "user-name");
                if (!password) throw wrong("Enter a password.", "user-password");
                await askConsole("POST", userPath(name), { password, ...rightsOf("user", { role: "viewer" }) });
                open.delete("user-password-seen");
              },
              "User added. The password is not shown again.",
              ["user-name", "user-password", ...rightsDrafts("user")],
              "user-name",
            )
          }>
          <div className="fields">
            <Field form="user" id="user-name" label="Name" fill="username" />
            <NewPassword form="user" id="user-password" label="Password" hint="They can change it after signing in." />
          </div>
          <RightsFields form="user" k="user" u={{ role: "viewer" }} />
          <Submit form="user" busy="Adding…" ready={drafts.has("user-name")}>
            Add user
          </Submit>
        </Form>
      </section>
      <LogPart id="users" about="Changes to users." />
    </>
  );
}
