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
    throw wrong("The name of a user has up to 32 small letters, digits, dots, dashes and underscores.", "user-name");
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
        <Pick id={`${id}-seen`} label="Show the password" on={seen} onPick={on => { if (on) open.add(`${id}-seen`); else open.delete(`${id}-seen`); draw(); }} />
        <Button
          onPress={() => {
            drafts.set(id, suggestion());
            open.add(`${id}-seen`);
            draw();
          }}
          id={`${id}-make`}
          className="small">
          Suggest a password
        </Button>
      </div>
    </div>
  );
}

type Rights = Pick<User, "role" | "networks" | "until">;

/** What was chosen, or what is saved. */
const roleOf = (k: string, u: Rights) => (drafts.get(`${k}-role`) as Role | undefined) || u.role;
const netsOf = (k: string, u: Rights) => (drafts.get(`${k}-nets`) as string[] | undefined) || u.networks || [];

/** The role of a user, the networks that go with it, and an end date. `k` begins the names of the fields, and `u` is what is saved. */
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
    ...mine.filter(x => !state.hosted.some(n => n.id === x)).map(id => ({ id, label: <><Code>{id}</Code>, which is not here now</> })),
  ];
  return (
    <>
      <fieldset className="ticks">
        <legend>Role</legend>
        {pick("viewer", "Sees all networks and members.")}
        {pick("networks", "Changes the networks that you choose, and does not see the others.")}
        {pick("admin", "Can also change all of them, and the users.")}
      </fieldset>
      {role === "networks" && (
        <fieldset className="ticks">
          <legend>Networks</legend>
          {all.map(n => (
            <Pick key={n.id} id={`${k}-net-${n.id}`} label={n.label} on={mine.includes(n.id)} onPick={on => set("nets", on ? [...mine, n.id] : mine.filter(x => x !== n.id))} />
          ))}
          {!all.length && <p className="soft">{state.problem ? "The networks appear here when the node answers again." : "There is no network yet."}</p>}
        </fieldset>
      )}
      <Field
        form={form}
        id={`${k}-until`}
        label="Last day"
        day
        saved={dayOf(u.until)}
        hint="They can sign in until the end of this day. Leave it empty for no end."
      />
    </>
  );
}

/** What of it is to be sent. */
function rightsOf(k: string, u: Rights) {
  const role = roleOf(k, u),
    mine = netsOf(k, u),
    day = typed(`${k}-until`, dayOf(u.until));
  if (role === "networks" && !mine.length) throw wrong("Choose the networks that this user may change.", "");
  if (day && !/^\d{4}-\d\d-\d\d$/.test(day)) throw wrong("This is not a date.", `${k}-until`);
  return { role, ...(role === "networks" && { networks: mine }), ...(day !== dayOf(u.until) && { until: day ? endOf(day) : 0 }) };
}

const rightsDrafts = (k: string) => [`${k}-role`, `${k}-nets`, `${k}-until`];

const ROLE: Record<Role, string> = { admin: "Admin", networks: "Admin of single networks", viewer: "Viewer" };

function UserRow({ u, last }: { u: User; last: boolean }) {
  const id = `user-${u.name}`,
    pass = `pass-${u.name}`,
    gone = `gone-${u.name}`,
    me = u.name === state.session!.user,
    shown = clean(u.name);
  const role = u.role === "admin" ? "viewer" : "admin",
    set = (body: object) => askConsole("POST", userPath(u.name), body),
    turn = `role-${u.name}`;
  const change = () => run(turn, () => set({ role }), `${shown} is ${role === "admin" ? "an admin" : "a viewer"} now.`, [], turn);
  const [turnButton, turnAsks] = last
    ? []
    : role === "admin"
      ? careful({
          id: turn,
          label: "Make admin",
          why: `${shown} can then change every network, and add and remove users, including you.`,
          yes: "Make an admin",
          doing: "Changing it…",
          act: change,
          about: `of ${shown}`,
        })
      : me
        ? careful({
            id: turn,
            label: "Make viewer",
            why: "This is you. You can change nothing after that, and only another admin can undo it.",
            yes: "Make me a viewer",
            doing: "Changing it…",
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
          ? "This is you. You are signed out at once, and only another admin can let you back."
          : `${shown} is signed out at once and cannot sign in any more. The networks stay as they are.`,
        yes: "Remove the user",
        doing: "Removing…",
        act: () => run(gone, () => askConsole("DELETE", userPath(u.name)), `${shown} is removed.`, [], "users"),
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
          {me && <span className="soft">You</span>}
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
          {u.until && (over ? <State kind="bad">{`Ended on ${inWords(u.until)}`}</State> : <span className="soft">{`Until ${inWords(u.until)}`}</span>)}
        </div>
      </Cell>
      <td className="act" role="cell">
        <div className="row">
          {me ? (
            <Link to="/account">Change your password</Link>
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
              about={`for ${shown}`}
              expanded={open.has(id)}>
              New password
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
              Rights
            </Button>
          )}
          {turnButton}
          {goneButton}
        </div>
        {last && <p className="hint">The only admin. Make another one before you remove this one or make it a viewer.</p>}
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
                `The rights of ${shown} are saved.`,
                rightsDrafts(rights),
                rights,
              )
            }>
            <RightsFields form={rights} k={rights} u={u} />
            <Submit form={rights} busy="Saving…" ready={rightsDrafts(rights).some(x => drafts.has(x))}>
              Save rights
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
                  if (!typed(pass)) throw wrong("Type a new password.", pass);
                  await set({ password: typed(pass) });
                  open.delete(id);
                  open.delete(`${pass}-seen`);
                },
                `${shown} has a new password, and has to sign in with it.`,
                [pass],
                id,
              )
            }>
            <Whose name={u.name} />
            <NewPassword form={id} id={pass} label={`New password for ${shown}`} hint="Every session of this user ends." />
            <Submit form={id} busy="Setting it…" ready={drafts.has(pass)}>
              Set the password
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
        Who may sign in here. An admin can do everything. A viewer sees everything, and can change nothing but their own password. An admin of single networks
        sees and changes only those.
      </p>
    </div>
  );
  if (!state.users)
    return (
      <>
        {head}
        <p className="soft">Asking for the users…</p>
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
        <h2>Add a user</h2>
        <Form
          id="user"
          onSend={() =>
            run(
              "user",
              async () => {
                const name = typed("user-name").trim(),
                  password = typed("user-password");
                if (!name) throw wrong("Give the user a name.", "user-name");
                // The console would give that user a new password.
                if (state.users?.some(u => u.name === name)) throw wrong("There is a user with this name already.", "user-name");
                if (!password) throw wrong("Type a password for the user.", "user-password");
                await askConsole("POST", userPath(name), { password, ...rightsOf("user", { role: "viewer" }) });
                open.delete("user-password-seen");
                return name;
              },
              name => `${clean(name)} can sign in now. Pass on the password in a safe way.`,
              ["user-name", "user-password", ...rightsDrafts("user")],
              "user-name",
            )
          }>
          <div className="fields">
            <Field form="user" id="user-name" label="Name" fill="username" />
            <NewPassword form="user" id="user-password" label="Password" hint="They can change it when they are signed in." />
          </div>
          <RightsFields form="user" k="user" u={{ role: "viewer" }} />
          <Submit form="user" busy="Adding…" ready={drafts.has("user-name")}>
            Add the user
          </Submit>
        </Form>
      </section>
      <LogPart id="users" title="Changes" about="Who added, removed or changed a user, and when." />
    </>
  );
}
