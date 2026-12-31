// What people press on the home page, apart from the tree and the drawing of what fails. Without this script there are no tabs, and what belongs to them stands one below the other.

/** Tabs: a row of buttons, and what belongs to each. The arrow keys go from one to the next, as people who use a keyboard expect. */
export function startTabs(box: HTMLElement, first = 0) {
  const tabs = [...box.querySelectorAll<HTMLButtonElement>("[role=tab]")], panels = tabs.map(t => document.getElementById(t.getAttribute("aria-controls")!)!);
  const show = (n: number) => tabs.forEach((t, i) => { t.ariaSelected = `${i === n}`; t.tabIndex = i === n ? 0 : -1; panels[i].hidden = i !== n; });
  tabs.forEach((t, i) => {
    t.onclick = () => show(i);
    t.onkeydown = e => {
      const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
      if (to === undefined) return;
      e.preventDefault();
      const n = (to + tabs.length) % tabs.length;
      show(n); tabs[n].focus();
    };
  });
  tabs[0].parentElement!.hidden = false;
  show(first);
}

/** The handle between what your machines see and what everybody else sees. A slider lies over all of it, so keys and fingers work too. */
export function startLens(lens: HTMLElement) {
  const slider = lens.querySelector("input")!;
  slider.oninput = () => lens.style.setProperty("--at", `${slider.value}%`);
}

/** An example of an agent at work: it stops at its question, and goes on with the answer. */
export function startAgents(part: HTMLElement) {
  for (const talk of part.querySelectorAll<HTMLElement>("[data-talk]")) {
    const asks = talk.querySelector<HTMLElement>("[data-asks]");
    for (const b of talk.querySelectorAll<HTMLButtonElement>("[data-answer]")) b.onclick = () => {
      asks!.hidden = true;
      const next = talk.querySelector<HTMLElement>(`[data-after="${b.dataset.answer}"]`)!;
      next.hidden = false; next.focus();
    };
    const again = () => { asks!.hidden = false; talk.querySelectorAll<HTMLElement>("[data-after]").forEach(a => { a.hidden = true; }); asks!.querySelector("button")!.focus(); };
    talk.querySelectorAll<HTMLButtonElement>("[data-again]").forEach(b => { b.onclick = again; });
  }
  part.querySelectorAll<HTMLButtonElement>("[data-prompt]").forEach(b => {
    const words = b.textContent!;
    b.onclick = async () => {
      try { await navigator.clipboard.writeText(b.dataset.prompt!); b.textContent = "Copied"; } catch { location.href = "/agents/"; return; }
      setTimeout(() => { b.textContent = words; }, 1800);
    };
  });
}

/** The first machine that waits in the picture of the console. The picture stays as it is, and what somebody presses lies on top of it. */
export function startApprove(view: HTMLElement) {
  const button = view.querySelector("button")!, done = view.querySelector<HTMLElement>("[role=status]")!;
  button.hidden = false;
  button.onclick = () => { button.hidden = true; done.classList.add("shown"); done.textContent = "Approved"; };
}

/** The tab for the system of whoever looks. */
export function mySystem(ids: string[]) {
  const on = navigator.userAgent, id = /Windows/.test(on) ? "windows" : /Linux|X11/.test(on) && !/Android/.test(on) ? "linux" : "mac";
  return Math.max(0, ids.indexOf(id));
}
