import { useEffect, useRef } from "react";
import { signIn } from "../ask";
import { Brand, Field, Form, Submit } from "../parts";
import { draw, state } from "../state";
import { plural } from "../text";
import { growVeins } from "../veins";

function Veins() {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => growVeins(canvas.current!), []);
  return <canvas ref={canvas} aria-hidden="true" />;
}

export function LoginView() {
  const left = Math.ceil((state.waitUntil - performance.now()) / 1000);
  // Counts down.
  useEffect(() => {
    if (left <= 0) return;
    const timer = setTimeout(draw, 1000);
    return () => clearTimeout(timer);
  });
  return (
    <div className="door login">
      <Veins />
      <Brand />
      <h1 id="title" tabIndex={-1}>
        Sign in to the console
      </h1>
      {state.loginSays ? (
        <p className="notice" role="status">
          {state.loginSays}
        </p>
      ) : (
        state.session && (
          <p className="notice" role="status">
            Your login has ended. What you were typing is still there when you sign in again.
          </p>
        )
      )}
      <Form id="login" onSend={signIn}>
        <Field form="login" id="login-user" label="Name" saved={state.session?.user} fill="username" wide />
        <Field form="login" id="login-password" label="Password" secret fill="current-password" wide />
        {left > 0 ? (
          <button type="submit" aria-disabled="true">{`Wait ${left < 100 ? plural(left, "second", "seconds") : plural(Math.ceil(left / 60), "minute", "minutes")}`}</button>
        ) : (
          <Submit form="login" busy="Signing in…">
            Sign in
          </Submit>
        )}
      </Form>
      <p className="hint">
        {"An admin of this console can add you as a user or give you a new password. Where the container runs, "}
        <code>docker compose exec console vein console user password NAME</code>
        {" sets a new one."}
      </p>
    </div>
  );
}
