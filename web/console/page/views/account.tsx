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
          Your account
        </h1>
        <p className="soft">
          {"You are signed in as "}
          <strong>
            <Named>{state.session!.user}</Named>
          </strong>
          {isAdmin()
            ? ", an admin."
            : ofSome()
              ? ", an admin of single networks. Another admin chooses which ones."
              : ", a viewer. You see everything, but only an admin can change it."}
          {state.session!.until && ` You can sign in until ${inWords(state.session!.until)}.`}
        </p>
      </div>
      <section>
        <h2>Change your password</h2>
        <Form
          id="own"
          onSend={() =>
            run(
              "own",
              async () => {
                const now = typed("own-now"),
                  next = typed("own-next");
                if (!now) throw wrong("Type your current password.", "own-now");
                if (!next) throw wrong("Type a new password.", "own-next");
                if (next !== typed("own-again")) throw wrong("The two new passwords are not the same.", "own-again");
                await askConsole("POST", userPath(state.session!.user), { password: next, current: now });
              },
              "Your password has been changed.",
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
            hint="Other browsers where you are signed in have to sign in again."
          />
          <Field form="own" id="own-again" label="Repeat the new password" secret fill="new-password" />
          <Submit form="own" busy="Changing it…" ready={drafts.has("own-next")}>
            Change the password
          </Submit>
        </Form>
      </section>
    </>
  );
}
