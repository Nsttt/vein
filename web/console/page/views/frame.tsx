/** The page around the views: where somebody can go, who they are, and what is wrong for all of it. */
import { Link } from "@tanstack/react-router";
import { type ReactNode, useEffect, useRef } from "react";
import { fullLabel, signOut } from "../ask";
import { Brand, Button, careful, Copy, Named, State } from "../parts";
import { onSettings, shownNetwork, viewName } from "../place";
import { draw, full, isAdmin, losing, ofSome, state, status, unsaved } from "../state";
import { clean, HERE, sentence } from "../text";
import { Online } from "./machine";
import { asksFirst, isHolding } from "./network/settings";

export const waitingNow = () => state.hosted.reduce((n, x) => n + (asksFirst(x) ? x.waitingMembers : 0), 0);

type View = "hosted" | "networks" | "peers" | "arteries" | "machine" | "users" | "account";
interface Place { id: View; label: string; count?: ReactNode; /** It has something to show without the node. */ alone?: boolean }

/** The views that this token and this user have, the first of them for the start. */
function places(): Place[] {
  const count = (n: number) => n > 0 && <span className="count">{n}</span>, waiting = waitingNow();
  const all: (Place | false)[] = [
    { id: "hosted", label: "Networks", count: waiting ? <span className="count new">{`${waiting} pending`}</span> : count(state.hosted.length) },
    full() && { id: "networks", label: "Joined networks", count: count(state.networks.length) },
    !ofSome() && { id: "peers", label: "Peers", count: count(state.peers.filter(p => p.online).length) },
    full() && { id: "arteries", label: "Arteries", count: count(state.arteries.length) },
    !ofSome() && { id: "machine", label: HERE },
    isAdmin() && { id: "users", label: "Users", alone: true },
    { id: "account", label: "Account", alone: true },
  ];
  return all.filter(p => p !== false);
}

/** On a phone the list of places is wider than the screen, so this brings the current one into sight. */
function showPlace(nav: HTMLElement) {
  const at = nav.querySelector("[aria-current]");
  if (!at) return;
  const whole = nav.getBoundingClientRect(), box = at.getBoundingClientRect(), edge = 16;
  if (box.left < whole.left + edge || box.right > whole.right - edge) nav.scrollLeft += box.left - whole.left - edge;
}

function Places({ all, at }: { all: Place[]; at: Place }) {
  const nav = useRef<HTMLElement>(null);
  useEffect(() => {
    const show = () => showPlace(nav.current!);
    show();
    addEventListener("resize", show);
    return () => removeEventListener("resize", show);
  }, [at.id]);
  return <nav ref={nav} aria-label="Main"><ul>
    {all.map(p => <li key={p.id}><Link to={`/${p.id}`} activeProps={{}} aria-current={p === at ? "page" : undefined}>{p.label}{p.count}</Link></li>)}
  </ul></nav>;
}

/** `view` is what the address names. Somebody who may not see that gets the first view that they have. */
export function Frame({ view, first, children }: { view: string; first: ReactNode; children: ReactNode }) {
  const all = places(), named = all.find(p => p.id === view), at = named || all[0]!;
  // Without a draft there is nothing to ask about.
  const [out, outAsks] = losing()
    ? careful({
        id: "sign-out", label: "Sign out", className: "small", yes: "Sign out anyway", doing: "Signing out…", act: signOut,
        why: `Unsaved changes will be lost: ${[...new Set([...unsaved().map(fullLabel), ...(state.demoted || []).map(d => d.what)])].join("; ")}.`,
      })
    : [<Button key="sign-out" onPress={signOut} id="sign-out" className="small">Sign out</Button>];
  return (
    <div className="frame">
      <header className="side">
        <div>
          <div className="me">
            <Brand />
            {state.status ? <Online /> : <State kind="off">Connecting…</State>}
            {state.status && <span className="own"><span className="unseen">{"Controller address "}</span><code className="soft">{state.status.address}</code></span>}
          </div>
          <Places all={all} at={at} />
          <div className="user"><span><span className="unseen">{"Signed in as "}</span><Named>{state.session!.user}</Named></span>{out}</div>
          {outAsks}
        </div>
      </header>
      <main id="content" tabIndex={-1}>
        <Troubles />
        <Demotion />
        {state.status || at.alone ? named ? children : first
          : <><h1 id="title" tabIndex={-1}>{at.label}</h1><p className="soft">{state.problem ? "Nothing to show until the node responds." : "Loading…"}</p></>}
      </main>
    </div>
  );
}

function Troubles() {
  if (state.problem === "gone")
    return (
      <div className="notice bad" role="alert">
        <p>
          <strong>{"Console not responding. "}</strong>Data may be out of date. Reconnecting…
        </p>
      </div>
    );
  // It may name the address where it looked for the node.
  const silent = /not responding/.test(state.lostSays);
  if (state.problem === "lost" && state.lostSays && !silent)
    return (
      <div className="notice bad" role="alert">
        <p>
          <strong>{"No data from the node. "}</strong>
          {sentence(clean(state.lostSays))}
        </p>
      </div>
    );
  if (state.problem === "lost")
    return (
      <div className="notice bad" role="alert">
        <p>
          <strong>{silent ? sentence(clean(state.lostSays)) : "Node not responding."} </strong>
          {state.status ? "Data may be out of date. " : ""}Reconnecting…
        </p>
        <p>
          {"With the container, check "}
          <code>docker compose logs node</code>
          {". Without it, run "}
          <code>sudo vein service start</code>
          {" and check "}
          <code>node</code>
          {" in console.conf."}
        </p>
      </div>
    );
  // The page of its members says this itself, with a button.
  const here = !onSettings() && state.hosted.find(n => n.id === shownNetwork() && isHolding(n)),
    list = state.status ? status().problems.filter(t => !here || !t.includes(`(${here.id}) filled up quickly and has required approval`)) : [];
  return (
    list.length > 0 && (
      <div className="notice">
        <ul>
          {list.map(t => (
            <li>{clean(t)}</li>
          ))}
        </ul>
        {full() && !status().hearts && !status().isHeart && viewName() !== "arteries" && <Link to="/arteries">Open arteries</Link>}
      </div>
    )
  );
}

/** For somebody who may do less than before: that it is so, and what they were typing. */
const Demotion = () =>
  state.demoted && (
    <div className="notice" role="group" aria-label="Role changed">
      <p role="status">
        <strong>{ofSome() ? "Role changed to network admin. " : "Role changed to viewer. "}</strong>
        {ofSome() ? "You can only access the networks assigned to you." : "You can no longer make changes."}
        {state.demoted.length > 0 && " Copy your unsaved changes:"}
      </p>
      {state.demoted.map((d, i) => (
        <div key={`${i}`} className="stack">
          <div className="row">
            <p className="soft">{d.what}</p>
            <Copy text={d.text} what={`text of ${d.what}`} id={`copy-demoted-${i}`} />
          </div>
          <pre tabIndex={0} aria-label={d.what}>
            {d.text}
          </pre>
        </div>
      ))}
      <div className="row">
        <Button
          onPress={() => {
            state.demoted = null;
            state.focusNext = "title";
            draw();
          }}
          id="demoted-close"
          about="this notice">
          Close
        </Button>
      </div>
    </div>
  );
