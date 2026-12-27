import { createRootRoute, HeadContent, Outlet, Scripts, useRouterState } from "@tanstack/react-router";
import { useEffect, useLayoutEffect, type ReactNode } from "react";
import { poll } from "../ask";
import { guardClicks } from "../clicks";
import css from "../page.css?url";
import { Brand, moving } from "../parts";
import { cells, losing, state, useDrawn, useNote } from "../state";
import { Frame, waitingNow } from "../views/frame";
import { HostedView } from "../views/hosted";
import { LoginView } from "../views/login";

export const Route = createRootRoute({
  head: () => ({
    meta: [{ charSet: "utf-8" }, { name: "viewport", content: "width=device-width, initial-scale=1" }, { name: "color-scheme", content: "light dark" }],
    links: [{ rel: "icon", href: "/console/icon.svg", type: "image/svg+xml" }, { rel: "stylesheet", href: css }],
  }),
  shellComponent: Shell,
  component: Page,
  notFoundComponent: HostedView,
});

/** The document. The build makes a file of it, which the console sends for every address of the page. */
function Shell({ children }: { children: ReactNode }) {
  return (
    <html lang="en" data-mode="console">
      <head><HeadContent /></head>
      <body>{children}<Scripts /></body>
    </html>
  );
}

const stay = (e: Event) => e.preventDefault();

/** What comes after each drawing, before anybody sees it. */
function afterDrawing() {
  if (state.focusNext) {
    const target = document.getElementById(state.focusNext);
    state.focusNext = "";
    moving.focus = true;
    target?.focus();
    if (target instanceof HTMLInputElement && (cells.has(target.id) || target.type === "password")) target.select();
    moving.focus = false;
  }
  // The browser asks before it leaves the page with text that is not saved. Without any, it may keep the page for later.
  if (losing()) addEventListener("beforeunload", stay); else removeEventListener("beforeunload", stay);
}

function Page() {
  useDrawn();
  const view = useRouterState({ select: s => s.matches.at(-1)?.routeId.split("/")[1] || "hosted" });
  useLayoutEffect(afterDrawing);
  useEffect(() => {
    const stop = guardClicks(document.getElementById("app")!);
    // Whoever comes back to the tab does not wait for the next round.
    const back = () => { if (!document.hidden) void poll(); };
    document.addEventListener("visibilitychange", back);
    void poll();
    return () => { stop(); document.removeEventListener("visibilitychange", back); };
  }, []);
  const waiting = waitingNow(), inside = state.session && state.problem !== "login";
  return (
    <>
      <title>{waiting && inside ? `(${waiting}) Vein` : "Vein"}</title>
      {/* Its target is a place in the page, and not a view with an address. */}
      <a className="skip" href="#content" onClick={e => { e.preventDefault(); document.getElementById("content")?.focus(); }}>Skip to the content</a>
      <div id="app">
        <noscript><p className="blank">This page needs JavaScript.</p></noscript>
        {state.problem === "login" ? <LoginView /> : state.session ? <Frame view={view} first={<HostedView />}><Outlet /></Frame> : <Door />}
      </div>
      <Note />
    </>
  );
}

const Note = () => <p id="note" role="status">{useNote()}</p>;

/** Until the console has said who is there. */
const Door = () => (
  <div className="door">
    <Brand />
    <p role="status">{state.problem ? `The ${state.problem === "gone" ? "console" : "node"} does not answer. This page continues by itself when it is back.` : "Asking the console…"}</p>
  </div>
);
