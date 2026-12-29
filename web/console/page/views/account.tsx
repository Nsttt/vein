import { askConsole, run, wrong } from "../ask";
import { Field, Form, Named, Submit } from "../parts";
import { drafts, isAdmin, ofSome, state, typed } from "../state";
import { inWords } from "../text";
import { userPath, Whose } from "./users";

export function AccountView() {
  return (
    <>
      <div className="head">
        <h1 id="title" tabIndex={-1}>
          Account
        </h1>
        <p className="soft">
          <strong>
            <Named>{state.session!.user}</Named>
          </strong>
          {` · ${isAdmin() ? "Admin" : ofSome() ? "Network admin" : "Viewer"}`}
          {state.session!.until && ` · Expires ${inWords(state.session!.until)}`}
        </p>
      </div>
      <section>
        <h2>Password</h2>
        <Form
          id="own"
          onSend={() =>
            run(
              "own",
              async () => {
                const now = typed("own-now"),
                  next = typed("own-next");
                if (!now) throw wrong("Enter your current password.", "own-now");
                if (!next) throw wrong("Enter a new password.", "own-next");
                if (next !== typed("own-again")) throw wrong("Passwords do not match.", "own-again");
                await askConsole("POST", userPath(state.session!.user), { password: next, current: now });
              },
              "Password changed",
              ["own-now", "own-next", "own-again"],
              "title",
            )
          }>
          <Whose name={state.session!.user} />
          <Field form="own" id="own-now" label="Current password" secret fill="current-password" />
          <Field
            form="own"
            id="own-next"
            label="New password"
            secret
            fill="new-password"
            hint="Signs out your other sessions."
          />
          <Field form="own" id="own-again" label="Repeat new password" secret fill="new-password" />
          <Submit form="own" busy="Changing…" ready={drafts.has("own-next")}>
            Change password
          </Submit>
        </Form>
      </section>
    </>
  );
}
