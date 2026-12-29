import { useEffect, useRef } from "react";
import { signIn } from "../ask";
import { Brand, Field, Form, Submit } from "../parts";
import { draw, state } from "../state";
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
        Sign in
      </h1>
      {state.loginSays ? (
        <p className="notice" role="status">
          {state.loginSays}
        </p>
      ) : (
        state.session && (
          <p className="notice" role="status">
            Session expired. Sign in to keep your unsaved changes.
          </p>
        )
      )}
      <Form id="login" onSend={signIn}>
        <Field form="login" id="login-user" label="Name" saved={state.session?.user} fill="username" wide />
        <Field form="login" id="login-password" label="Password" secret fill="current-password" wide />
        {left > 0 ? (
          <button type="submit" aria-disabled="true">{`Try again in ${left < 100 ? `${left} s` : `${Math.ceil(left / 60)} min`}`}</button>
        ) : (
          <Submit form="login" busy="Signing in…">
            Sign in
          </Submit>
        )}
      </Form>
      <p className="hint">
        {"Forgot your password? Ask an admin, or run "}
        <code>docker compose exec console vein console user password NAME</code>
        {" on the server."}
      </p>
    </div>
  );
}
