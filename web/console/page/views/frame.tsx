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
    { id: "hosted", label: "Networks", count: waiting ? <span className="count new">{`${waiting} waiting`}</span> : count(state.hosted.length) },
    full() && { id: "networks", label: "Joined networks", count: count(state.networks.length) },
    !ofSome() && { id: "peers", label: "Peers", count: count(state.peers.filter(p => p.online).length) },
    full() && { id: "arteries", label: "Arteries", count: count(state.arteries.length) },
    !ofSome() && { id: "machine", label: HERE },
    isAdmin() && { id: "users", label: "Users", alone: true },
    { id: "account", label: "Your account", alone: true },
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
  return <nav ref={nav} aria-label="Parts of this page"><ul>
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
        why: `You have typed something that is not saved. It is lost when you sign out: ${[...new Set([...unsaved().map(fullLabel), ...(state.demoted || []).map(d => d.what)])].join("; ")}.`,
      })
    : [<Button key="sign-out" onPress={signOut} id="sign-out" className="small">Sign out</Button>];
  return (
    <div className="frame">
      <header className="side">
        <div>
          <div className="me">
            <Brand />
            {state.status ? <Online /> : <State kind="off">No answer yet</State>}
            {state.status && <span className="own"><span className="unseen">{"Address of the controller "}</span><code className="soft">{state.status.address}</code></span>}
          </div>
          <Places all={all} at={at} />
          <div className="user"><span><span className="soft">{"Signed in as "}</span><Named>{state.session!.user}</Named></span>{out}</div>
          {outAsks}
        </div>
      </header>
      <main id="content" tabIndex={-1}>
        <Troubles />
        <Demotion />
        {state.status || at.alone ? named ? children : first
          : <><h1 id="title" tabIndex={-1}>{at.label}</h1><p className="soft">{state.problem ? "There is nothing to show until it answers." : "Asking the node…"}</p></>}
      </main>
    </div>
  );
}

function Troubles() {
  if (state.problem === "gone")
    return (
      <div className="notice bad" role="alert">
        <p>
          <strong>{"The console does not answer. "}</strong>What you see is out of date. This page continues by itself when it is back.
        </p>
      </div>
    );
  // It may name the address where it looked for the node.
  const says = /does not answer/.test(state.lostSays) ? sentence(clean(state.lostSays)) : "The node does not answer.";
  if (state.problem === "lost" && state.lostSays && !/does not answer/.test(state.lostSays))
    return (
      <div className="notice bad" role="alert">
        <p>
          <strong>{"Nothing comes from the node. "}</strong>
          {sentence(clean(state.lostSays))}
        </p>
      </div>
    );
  if (state.problem === "lost")
    return (
      <div className="notice bad" role="alert">
        <p>
          <strong>{says} </strong>
          {state.status ? "What you see is out of date. " : ""}
          {"Where the container runs, "}
          <code>docker compose logs node</code>
          {" says why. If the node is not in the container, start it with "}
          <code>sudo vein service start</code>
          {", and "}
          <code>node</code>
          {" in console.conf has to name its address and port. This page continues by itself when it is back."}
        </p>
      </div>
    );
  // The page of its members says this itself, with a button.
  const here = !onSettings() && state.hosted.find(n => n.id === shownNetwork() && isHolding(n)),
    list = state.status ? status().problems.filter(t => !here || !t.includes(`(${here.id}) has asked for approval by itself`)) : [];
  return (
    list.length > 0 && (
      <div className="notice">
        <ul>
          {list.map(t => (
            <li>{clean(t)}</li>
          ))}
        </ul>
        {full() && !status().hearts && !status().isHeart && viewName() !== "arteries" && <Link to="/arteries">Go to arteries</Link>}
      </div>
    )
  );
}

/** For somebody who may do less than before: that it is so, and what they were typing. */
const Demotion = () =>
  state.demoted && (
    <div className="notice" role="group" aria-label="Your role has changed">
      <p role="status">
        <strong>{ofSome() ? "You manage single networks now. " : "You are a viewer now. "}</strong>
        {ofSome() ? "An admin has changed your role, so you see only those." : "An admin has changed your role, so you cannot save anything here."}
        {state.demoted.length > 0 && " This is what you were typing. It is not saved, so copy what you need:"}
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
