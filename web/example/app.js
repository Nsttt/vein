// A small UI for the networks of a Vein controller: it lists them, approves machines and revokes their access. It is here to be
// copied and changed. https://vein.nstlopez.com/docs/reference/api/ has every field and path, https://vein.nstlopez.com/docs/network/own-page/ says how the console serves this.
"use strict";

const app = document.getElementById("app"), message = document.getElementById("message");

/** Calls the API. The browser sends the cookie of the login along by itself. */
async function api(method, path, body) {
  const answer = await fetch(`/api${path}`, { method, body: body && JSON.stringify(body) });
  if (answer.status === 401) {
    // The login is over. The console asks again and comes back to the same place.
    location.href = `/console/login?to=${encodeURIComponent(location.pathname + location.search + location.hash)}`;
    await new Promise(() => {});
  }
  const data = await answer.json();
  if (!answer.ok) throw new Error(data.error);
  return data;
}

/** Makes an element. Names come from other machines, so they go in as text and never as HTML. */
function make(tag, props, ...children) {
  const element = Object.assign(document.createElement(tag), props);
  element.append(...children);
  return element;
}

/** A button that changes something, and then shows what is there now. */
function action(label, about, run) {
  const button = make("button", { type: "button", ariaLabel: `${label} ${about}` }, label);
  button.onclick = async event => {
    // The list has changed after the first click, so the second click of a double click would hit another button.
    if (event.detail > 1) return;
    button.disabled = true;
    message.textContent = ""; failed = false;
    try { await run(); } catch (error) { message.textContent = error.message; }
    button.disabled = false;
    await show();
  };
  return button;
}

async function listNetworks() {
  const networks = await api("GET", "/controller/network");
  return [
    make("h1", {}, "Networks"),
    make("ul", {}, ...networks.map(net => make("li", {},
      make("a", { href: `#${net.id}` }, net.name),
      make("span", {}, `${net.authorizedMembers} members, ${net.waitingMembers} pending`)))),
  ];
}

async function listMembers(id) {
  const path = `/controller/network/${id}`;
  const [net, members] = await Promise.all([api("GET", path), api("GET", `${path}/member`)]);
  const change = (member, body) => () => api("POST", `${path}/member/${member.address}`, body);
  const row = member => {
    const name = member.name || member.address;
    return make("li", {},
      make("span", {}, name, make("small", {}, member.name && member.address, " ", member.ipAssignments.join(), member.online ? " online" : "")),
      member.authorized
        ? action("Revoke access", `for ${name}`, change(member, { authorized: false }))
        : action("Approve", name, change(member, { authorized: true })));
  };
  const list = (title, some) => some.length ? [make("h2", {}, title), make("ul", {}, ...some.map(row))] : [];
  return [
    make("h1", {}, net.name),
    make("p", {}, "To join, run ", make("code", {}, `vein join ${net.id}`)),
    ...list("Pending or revoked", members.filter(m => !m.authorized && !m.denied)),
    ...list("Members", members.filter(m => m.authorized)),
  ];
}

let shown = "", failed = false;
/** Draws what the address asks for: `#ID` is one network, and nothing is all of them. */
async function show() {
  const id = location.hash.slice(1);
  try {
    const parts = await (id ? listMembers(id) : listNetworks());
    if (id !== location.hash.slice(1)) return;
    // Only the message from here goes away. That of a button stays until the next one.
    if (failed) { message.textContent = ""; failed = false; }
    // Drawing takes the focus out of the list, so do it only when something is new.
    const text = parts.map(part => part.outerHTML).join();
    if (text !== shown) { app.replaceChildren(...parts); shown = text; }
  } catch (error) { message.textContent = error.message; failed = true; }
}

addEventListener("hashchange", () => { message.textContent = ""; show(); });
setInterval(() => { if (!document.hidden) show(); }, 5000);
show();
fetch("/console/session").then(answer => answer.json()).then(me => { document.getElementById("who").textContent = me.user || ""; }, () => { /* The page does without the name. */ });
