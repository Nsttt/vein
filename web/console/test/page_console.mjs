// What web/console/test/page_test.mjs checks of the page in all its corners. The console is played by mock_console.mjs, so
// this is about the page alone. The console itself has tests of its own.
import { join } from "node:path";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import assert from "node:assert/strict";
import { AsyncLocalStorage } from "node:async_hooks";
import { ipNumber, ipText, startMock } from "./mock_console.mjs";

const PASSWORD = "open sesame";
const TAB = ["Tab", 9], ENTER = ["Enter", 13], ESCAPE = ["Escape", 27];

/** What the tests below share, and `done`, for when they are over. */
function kitFor({ b, tab, test: run, ...given }) {
  // Many tests run at once, so each knows which tabs are its own.
  const tabs = [], own = new AsyncLocalStorage();
  const visit = async (m, path) => { const t = await tab(b, `${m.url}${path}`); tabs.push(t); own.getStore()?.push(t); return t; };
  /** What a test opened goes when it ends. Its complaints stay in `tabs`. */
  const test = (what, f) => own.run([], async () => { await run(what, f); for (const x of own.getStore()) await x.close(); });
  const signIn = async (t, user, password = PASSWORD) => { await t.type("Name", user); await t.type("Password", password); await t.key(...ENTER); };
  const isUser = (t, name) => given.until(`${name} is signed in`, () => t.eval(`document.querySelector(".user")?.textContent.includes("Signed in as ${name}")`));
  const field = id => `document.getElementById(${JSON.stringify(id)})`;
  const done = () => { for (const x of tabs) assert.deepEqual(x.complaints, [], "the browser complains about nothing"); };
  return { ...given, test, visit, signIn, isUser, field, done };
}

/** Side by side, since each has a console of its own. Only the steps of the story need each other. */
export async function consoleTests(given) {
  const kit = kitFor(given);
  await Promise.all([story(kit), ...corners(kit)]);
  kit.done();
}

/** One console from the first login on. Each step finds what the one before it left. */
async function story({ look, test, until, sleep, AUDIT, visit, signIn, isUser, field }) {
  const mock = await startMock({ quick: true }), { state } = mock;
  const office = () => state.networks.find(n => n.name === "office");
  const member = name => office().members.find(m => m.name === name);
  const names = t => t.eval("[...document.querySelectorAll('.people .m-name')].map(e => e.innerText.split('\\n')[0].trim())");

  const t = await visit(mock, "/console/");
  await test("console: it asks who you are, and says what is wrong", async () => {
    await t.sees("Sign in");
    await look(t, "console-login");
    assert.deepEqual(state.asked, [], "nothing is asked of the node before that");
    await t.click("Sign in");
    await t.sees("Enter your name.");
    await signIn(t, "admin", "wrong");
    await t.sees("Incorrect name or password.");
    assert.equal(await t.eval("document.activeElement.id"), "login-password");
    await look(t, "console-login-wrong");
    state.wait = 2;
    for (let i = 0; i < 4; i++) { await t.key(...ENTER); await t.sees("Sign in"); await until("the answer", () => (state.tries.get("admin")?.wrong || 0) > i + 1); await sleep(50); }
    await t.key(...ENTER);
    await t.sees("Too many attempts.");
    await t.sees("Try again in 2 s");
    await look(t, "console-login-wait");
    await t.lacks("Try again in");
    await signIn(t, "admin");
    await t.sees("Networks managed by this controller.");
    assert.equal(await t.path(), "/console/hosted");
  });

  await test("console: after a login it goes back only to a place on this site", async () => {
    const places = { "/": "/console/hosted", "/console/users": "/console/users", "/console/#machine": "/console/machine", "//example.com/": "/console/hosted", "/\\example.com": "/console/hosted", "https://example.com/": "/console/hosted", "/%09/example.com": "/console/hosted", "/a/..//example.com/": "", "javascript:alert(1)": "/console/hosted", "/\t/example.com": "/console/hosted", "/console/peers?x=1#account": "/console/peers?x=1#account" };
    for (const [to, there] of Object.entries(places)) {
      const v = await visit(mock, `/console/login?to=${encodeURIComponent(to)}`);
      await v.sees("Sign in");
      await signIn(v, "viewer");
      await until(`to ${to}`, async () => { const at = await v.eval("location.href").catch(() => ""); return at.startsWith(mock.url) && !at.includes("/login"); });
      if (there) { await isUser(v, "viewer"); await until(`${to} leads to ${there}`, async () => await v.path() === there); }
      assert(v.requests.every(r => r.url.startsWith(mock.url)), `${to} leads nowhere else`);
    }
  });

  await test("console: a token for the controller only sees that, and never asks for more", async () => {
    await t.sees("office");
    const nav = await t.eval("[...document.querySelectorAll('nav a')].map(a => a.firstChild.textContent)");
    assert.deepEqual(nav, ["Networks", "Peers", "Controller", "Users", "Account"]);
    assert(state.asked.length > 0 && state.asked.every(a => /^GET \/(status|peer|controller(\/network.*|\/backup)?)$/.test(a)), state.asked.join());
    await t.to(`/console/arteries`);
    await t.sees("Networks managed by this controller.");
    assert(state.asked.every(a => !/ \/(network|artery)/.test(a)));
    await t.go(`${mock.url}/console/`);
    await t.sees("Main office.");
    await look(t, "console-networks");
    for (const [name, says] of [["Peers", "Machines connected to this controller."], ["Controller", "KEY@HOST:PORT"]]) { await t.click(name); await t.sees(says); await look(t, `console-${name.toLowerCase().replace(" ", "-")}`); }
    await t.click("Networks");
  });

  await test("console: a new network gets a range that no other has, and a clash is said", async () => {
    await t.sees("Create network");
    const range = await t.eval(`${field("new-range")}.value`);
    assert.match(range, /^10\.\d+\.\d+\.0\/24$/);
    await t.type("Name", "workshop");
    await t.type("IPv4 range", "10.77.2.0/24");
    await t.sees("Overlaps with “office”.");
    await t.type("Description (optional)", "Saws and printers");
    await look(t, "console-new");
    await t.type("IPv4 range", "10.77.300.0/24");
    await t.click("Create network");
    await t.sees("Write the subnet as 10.1.2.0/24");
    await t.type("IPv4 range", "10.77.2.0/24");
    await t.key(...ENTER);
    await t.sees("The IPv4 range overlaps with “office”.");
    await t.sees("paste this invite");
    const n = state.networks.at(-1);
    assert.deepEqual([n.name, n.description, n.subnet, n.private], ["workshop", "Saws and printers", "10.77.2.0/24", true]);
    await t.click("All networks");
    await t.sees("Overlaps with another network");
    assert.notEqual(await t.eval(`${field("new-range")}.value`), "");
  });

  await test("console: a network shows its details, the pending machines, and its members", async () => {
    await t.click("office");
    await t.sees("2 pending");
    await t.sees("laptop of Ada");
    for (const word of ["Direct", "Relayed", "Online", "Offline", "Bridge", "In the cellar, second shelf"]) await t.sees(word);
    // What machines say about themselves is marked as that, and is text.
    for (const claim of ["anna-laptop · macOS · Vein 0.1.0 (self-reported)", "<img src=x onerror=alert(2)>", " · <b>y</b> · Vein 0.1.0 (self-reported)", "hall-tablet (self-reported)", "\ufffdgnp.exe (self-reported)"]) await t.sees(claim);
    await t.lacks("nas (self-reported)");
    // Where a machine is reached has a column of its own only where the names have enough room.
    await t.send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    await t.sees("198.51.100.1:40000");
    await t.send("Emulation.setDeviceMetricsOverride", { width: 1200, height: 900, deviceScaleFactor: 1, mobile: false });
    assert.match(await t.text(), /Offline · (\d+ (min|h)|1 day|\d+ days)/);
    assert.equal(await t.eval("[...document.images].filter(i => !i.src.endsWith('/mark.svg')).length"), 0, "a name is text");
    await look(t, "console-network");
    for (const width of [560, 700, 840, 1000]) {
      await t.send("Emulation.setDeviceMetricsOverride", { width, height: 900, deviceScaleFactor: 1, mobile: false });
      await sleep(100);
      assert.deepEqual(await t.eval(AUDIT), [], `${width} wide`);
    }
    await t.send("Emulation.setDeviceMetricsOverride", { width: 1200, height: 900, deviceScaleFactor: 1, mobile: false });
  });

  await test("console: approve, deny, and take that back", async () => {
    const [first, second] = office().members.filter(m => !m.authorized && !m.denied && !m.ip);
    // The name that it says is filled in, and somebody who gave it another one a moment ago is not overruled.
    await t.click(`Approve ${second.address}`);
    await t.sees("1 pending");
    assert.deepEqual([second.authorized, second.name], [true, second.claimedName]);
    assert.match(await t.eval("document.getElementById('note').innerText"), /^Approved <img src=x onerror=alert\(2\)>x+ · 10\.77\.\d+\.\d+$/);
    Object.assign(second, { authorized: false, ip: 0, name: "" }); state.networks[0].revision++;
    await t.sees("2 pending");
    second.name = "the one of Bo";
    await t.click(`Approve ${second.address}`);
    await t.sees("1 pending");
    assert.deepEqual([second.authorized, second.name], [true, "the one of Bo"]);
    Object.assign(second, { authorized: false, ip: 0, name: "" }); state.networks[0].revision++;
    await t.sees("2 pending");
    await t.click(`Approve ${first.address}`);
    await t.sees("1 pending");
    assert.deepEqual([first.authorized, first.name], [true, "anna-laptop"]);
    await t.click(`Deny ${second.address}`);
    await t.sees("No pending machines");
    assert.equal(second.denied, true);
    await t.lacks("Move to pending");
    await t.click("Revoked (3)");
    await t.sees("stolen laptop");
    await look(t, "console-away");
    await t.click(`Move to pending ${second.address}`);
    await t.sees("1 pending");
    await t.click("Restore access for stolen laptop");
    await until("it is back", () => member("stolen laptop").authorized);
    await t.click(`Deny ${second.address}`);
    await until("it is denied again", () => second.denied);
    await t.click(`Approve ${second.address}`);
    await until("it is in", () => second.authorized && !second.denied);
    assert.equal(second.name, second.claimedName);
    await t.click("Revoked (1)");
  });

  await test("console: a name is changed where it stands, by Enter or by leaving it", async () => {
    const nas = member("nas"), print = member("print server");
    await t.click("nas, edit name");
    assert.deepEqual(await t.eval("(e => [e.id, e.value, e.selectionStart, e.selectionEnd])(document.activeElement)"), [`name-${office().id}-${nas.address}`, "nas", 0, 3]);
    await t.send("Input.insertText", { text: "storage" });
    await t.key(...ENTER);
    await until("it is saved", () => nas.name === "storage");
    await until("the focus is on the name again", async () => await t.eval("document.activeElement.id") === `name-${office().id}-${nas.address}-show`);
    await t.click("print server, edit name");
    await t.send("Input.insertText", { text: "printer" });
    await t.key(...TAB);
    await until("leaving saves it", () => print.name === "printer");
    await t.click("printer, edit name");
    await t.send("Input.insertText", { text: "nonsense" });
    await t.key(...ESCAPE);
    await t.lacks("nonsense");
    assert.equal(await t.eval("document.activeElement.id"), `name-${office().id}-${print.address}-show`);
    assert.equal(print.name, "printer");
    // An error stays with its row, also when the person has gone on to another one.
    await t.click("printer, edit name");
    await t.send("Input.insertText", { text: "x".repeat(64) });
    await t.click("storage, edit name");
    await t.sees("A name has 1 to 63 bytes");
    assert.equal(await t.eval("document.activeElement.id"), `name-${office().id}-${nas.address}`);
    assert.equal(await t.eval(`${field(`name-${office().id}-${print.address}`)}.value.length`), 64);
    await look(t, "console-in-place");
    await t.key(...ESCAPE);
    await t.eval(`${field(`name-${office().id}-${print.address}`)}.focus()`);
    await t.key(...ESCAPE);
    await t.lacks("A name has 1 to 63 bytes");
  });

  await test("console: the address too, and the rest in a row that opens", async () => {
    const m = member("storage");
    await t.click("10.77.0.1, edit IPv4 address of storage");
    await t.send("Input.insertText", { text: "10.77.0.2" });
    await t.key(...ENTER);
    await t.sees("That address is outside the subnet, reserved or taken.");
    await t.send("Input.insertText", { text: "10.77.3.9" });
    await t.eval("document.activeElement.select()");
    await t.send("Input.insertText", { text: "10.77.3.9" });
    await t.key(...ENTER);
    await until("it has the address", () => m.ip === office().range.at + 3 * 256 + 9);
    await t.unfold("storage");
    await t.type("Note (optional)", "Moved to the attic");
    await t.click("Save note");
    await until("the note", () => m.description === "Moved to the attic");
    await t.click("Bridge");
    await until("the bridge", () => m.activeBridge);
    await look(t, "console-more");
    // An open row takes no width from the others, also where a column is hidden.
    for (const width of [800, 1200, 1440]) {
      await t.send("Emulation.setDeviceMetricsOverride", { width, height: 900, deviceScaleFactor: 1, mobile: false });
      assert.equal(await t.eval("(() => { const end = e => e.getBoundingClientRect().right; return Math.round(end(document.querySelector('.people')) - end(document.querySelector('.people .act'))); })()"), 0, `the rows are as wide as the table at ${width}`);
    }
    await t.send("Emulation.setDeviceMetricsOverride", { width: 1200, height: 900, deviceScaleFactor: 1, mobile: false });
    await t.unfold("storage");
  });

  await test("console: sort and find, and the order is kept", async () => {
    const sorted = [...await names(t)];
    assert.deepEqual(sorted.slice(0, -1), sorted.slice(0, -1).sort(new Intl.Collator(undefined, { numeric: true, sensitivity: "base" }).compare).filter(n => n !== "No name").concat(sorted.slice(0, -1).filter(n => n === "No name")));
    await t.click("Name");
    assert.equal(await t.eval("document.querySelector('[aria-sort]').ariaSort"), "descending");
    await t.click("Status");
    const seen = await t.eval("[...document.querySelectorAll('.people .m-how')].map(e => e.innerText.includes('Offline'))");
    assert.deepEqual(seen, [...seen].sort(), "those that are gone come last");
    await t.go("about:blank");
    await t.go(`${mock.url}/console/hosted/${office().id}`);
    await t.sees("laptop of Ada");
    assert.equal(await t.eval("document.querySelector('[aria-sort]').innerText"), "Status");
    await t.type("Search members", "ATTIC");
    await t.sees("2 of 15");
    assert.deepEqual((await names(t)).sort(), ["router attic", "storage"]);
    await t.type("Search members", "nobody");
    await t.sees("No matching members");
    await t.type("Search members", "");
    await t.eval(`typeInto(${field(`find-${office().id}`)}, "")`);
    await t.click("Address");
    await t.click("Name");
  });

  await test("console: how to add a machine, for each system", async () => {
    const id = office().id, artery = state.arteries[0];
    await t.click("Add machine");
    const invite = `vein1/${id}/${artery.id}/${artery.seeds[0]}/`;
    await t.sees(invite);
    await t.lacks("sudo vein join");
    await t.click("Command line");
    await t.sees(`sudo vein join ${invite}`);
    await t.eval("navigator.clipboard.writeText = async text => { window.copied = text; }");
    await t.eval(`document.getElementById("copy-invite").click()`);
    assert.equal(await t.eval("window.copied"), invite);
    // Over plain HTTP from another machine there is no clipboard for scripts.
    await t.eval("Object.defineProperty(navigator, 'clipboard', { value: undefined }); document.execCommand = what => { window.copied = what + ' ' + document.activeElement.value; return true; }");
    await t.eval("document.getElementById('copy-join').click()");
    assert.equal(await t.eval("window.copied"), `copy sudo vein join ${invite}`);
    assert.equal(await t.eval("document.querySelectorAll('body > textarea').length"), 0);
    await t.click("Windows");
    await t.sees("install.ps1");
    assert(!(await t.eval("document.querySelector('.steps').innerText")).includes("sudo"));
    await look(t, "console-add");
    await t.click("Linux");
    const early = state.word(16);
    await t.type("Machine address", id);
    // The form for a pre-approved invite has a field of the same name.
    await t.eval(`typeInto(${field(`early-name-${id}`)}, "new server")`);
    await t.click("Approve", ".add");
    await t.sees("This is a network ID.");
    await t.type("Machine address", ` ${early.toUpperCase()} `);
    await t.key(...ENTER);
    await t.sees("Not joined yet");
    assert.equal(office().members.find(m => m.address === early).name, "new server");
    // The steps are pasted into a shell as root.
    const good = state.arteries;
    for (const arteries of [[{ id: good[0].id, seeds: ["$(reboot)@192.0.2.1:1"] }], [{ id: good[0].id, seeds: [`${state.key}@192.0.2.1:9797;reboot`] }], [{ id: "x; reboot", seeds: good[0].seeds }], []]) {
      state.arteries = arteries;
      await t.go("about:blank");
      await t.go(`${mock.url}/console/hosted/${id}`);
      await t.click("Add machine");
      await t.sees("No invite available.");
      assert(!(await t.text()).includes("reboot"));
    }
    await t.click("Set up a heart");
    await t.sees("VEIN_HEART=PUBLIC-ADDRESS:9797");
    await look(t, "console-no-artery");
    // Without an artery the invite names the aorta, if there is one. A broken one is not shown either.
    for (const [aorta, shown] of [["x; reboot", false], [good[0].id, true]]) {
      state.aorta = aorta;
      await t.go("about:blank");
      await t.go(`${mock.url}/console/hosted/${id}`);
      await t.click("Add machine");
      await t.sees(shown ? `vein1/${id}/aorta/${aorta}/` : "No invite available.");
      if (shown) { await t.click("Command line"); await t.sees(`sudo vein join vein1/${id}/aorta/${aorta}/`); }
      assert(!(await t.text()).includes("reboot"));
    }
    state.aorta = "";
    state.arteries = good;
  });

  await test("console: the settings of a network", async () => {
    const n = office();
    await t.settings("Name", "Broadcast and MTU");
    await t.type("Description (optional)", "Ask Grace");
    await t.click("Save");
    await until("the description", () => n.description === "Ask Grace");
    await t.type("MTU", "a lot");
    await t.key(...ENTER);
    await t.sees("Enter a number of bytes");
    await t.type("MTU", "900");
    await t.key(...ENTER);
    await t.sees("The MTU is from 1280 to 1900.");
    await t.type("MTU", "1380");
    await t.key(...ENTER);
    await until("they are saved", () => n.mtu === 1380 && n.description === "Ask Grace" && n.name === "office");
    await t.click("Forward broadcasts to all members");
    await until("they are saved", () => !n.enableBroadcast);
    await t.settings("Routes", "DNS", "Rules");
    await t.type("Destination", "192.168.50.0/24");
    await t.type("Gateway", "10.77.0.2");
    await t.click("Add route");
    await until("the route", () => n.routes.length === 1);
    state.slow = 300;
    await t.type("Destination", "192.168.60.0/24");
    await t.type("Gateway", "10.77.0.2");
    await t.click("Add route");
    await t.type("Domain", "office.example");
    await until("the second route", async () => (await t.text()).includes("192.168.60.0/24"));
    await sleep(100);
    assert.equal(await t.eval("document.activeElement.id"), `domain-${n.id}`, "what was sent before does not take the focus from who has gone on");
    state.slow = 0;
    await t.type("DNS servers (optional)", "10.77.0.2");
    await t.key(...ENTER);
    await until("the names", () => n.dns.domain === "office.example");
    await t.type("Rules, one per line", "drop tcp dport 23\nnonsense");
    await t.click("Save rules");
    await t.sees("Line 2:");
    await t.type("Rules, one per line", "drop tcp dport 23");
    await t.click("Save rules");
    await until("the rules", () => n.rules.length === 1);
  });

  await test("console: another range is shown first, and then it is that", async () => {
    const n = mock.addNetwork("shed", "10.55.0.0/24", { routes: [{ target: "192.168.9.0/24", via: "10.55.0.7" }], rules: ["drop tcp to 10.55.0.7/32 dport 23"], dns: { domain: "shed.example", servers: ["10.55.0.7"] } });
    const saw = mock.addMember(n, { name: "saw", authorized: true, ip: n.range.at + 7 }), drill = mock.addMember(n, { expected: true, authorized: true, ip: n.range.at + 40 }), v = await visit(mock, `/console/hosted/${n.id}/settings`);
    await signIn(v, "admin");
    await v.settings("IPv4 range");
    await v.sees("You can preview the changes first.");
    for (const [typed, says] of [["10.56.0.0", "Enter a range, such as 10.1.2.0/24."], ["10.56.0.0/31", "with a prefix from /8 to /30"]]) {
      await v.type("IPv4 range", typed);
      await v.key(...ENTER);
      await v.sees(says);
    }
    await v.type("IPv4 range", "10.56.0.0/30");
    await v.click("Preview changes");
    await v.sees("Cannot change range");
    await v.sees("has 10.55.0.40, and the last part of that does not fit into 10.56.0.0/30");
    const mayMove = () => v.eval(`document.getElementById("range-go-${n.id}") !== null`);
    assert.equal(await mayMove(), false);
    await look(v, "console-range-refused");
    // What was looked at is gone as soon as the range is another one.
    await v.type("IPv4 range", "10.90.4.0/24");
    await v.lacks("Cannot change range");
    await v.click("Preview changes");
    await v.sees("Changes for 10.90.4.0/24");
    await v.sees("Overlaps with “cameras”");
    await v.type("IPv4 range", "10.56.0.0/24");
    await v.key(...ENTER);
    await v.sees("Changes for 10.56.0.0/24");
    const rows = () => v.eval("[...document.querySelectorAll('.look tbody tr')].map(r => [...r.cells].map(c => c.innerText.trim().replace(/\\s+/g, ' ')).join('|'))");
    assert.deepEqual(await rows(), ["saw|10.55.0.7|10.56.0.7", `${drill.address} Not joined yet|10.55.0.40|10.56.0.40`, "Route|192.168.9.0/24 via 10.55.0.7|192.168.9.0/24 via 10.56.0.7", "DNS server|10.55.0.7|10.56.0.7", "Rule|drop tcp to 10.55.0.7/32 dport 23|drop tcp to 10.56.0.7/32 dport 23"]);
    assert.equal(await v.eval("document.activeElement.id"), `range-look-${n.id}`);
    assert.equal(n.subnet, "10.55.0.0/24");
    await v.sees("Online members get their new IPv4 address within seconds");
    await look(v, "console-range");
    // Somebody else was faster.
    drill.ip++; n.revision++;
    await v.sees("The network has changed since this preview.");
    assert.equal(await mayMove(), false);
    await v.click("Preview again");
    await v.sees("10.56.0.41");
    // And once more, before the page could hear of it.
    state.slow = 1500;
    drill.ip++; n.revision++;
    await v.click("Change range");
    await v.sees("The network has changed since that plan was made");
    state.slow = 0;
    assert.equal(n.subnet, "10.55.0.0/24");
    await v.click("Preview again");
    await v.sees("10.56.0.42");
    await v.click("Change range");
    await until("it has moved", () => n.subnet === "10.56.0.0/24");
    assert.deepEqual([n.subnet, saw.ip - n.range.at, drill.ip - n.range.at, n.routes[0].via, n.dns.servers[0], n.rules[0]], ["10.56.0.0/24", 7, 42, "10.56.0.7", "10.56.0.7", "drop tcp to 10.56.0.7/32 dport 23"]);
    await v.lacks("Changes for 10.56.0.0/24");
    state.networks.splice(state.networks.indexOf(n), 1);
  });

  await test("console: a login that ends takes nothing of what was typed", async () => {
    const n = office();
    await t.settings("Name");
    await t.type("Description (optional)", "half a tho");
    await t.people();
    await t.click("printer, edit name");
    await t.send("Input.insertText", { text: "half a na" });
    state.sessions.clear();
    await t.sees("Session expired.");
    assert.equal(await t.eval("document.querySelectorAll('.people, nav').length"), 0);
    assert.equal(await t.eval(`${field("login-user")}.value`), "admin");
    await look(t, "console-login-again");
    await t.type("Password", PASSWORD);
    await t.key(...ENTER);
    await t.sees("Members");
    const print = member("printer");
    assert.equal(await t.eval(`${field(`name-${office().id}-${print.address}`)}.value`), "half a na");
    // And when it ends just before something is sent.
    await t.eval(`${field(`name-${office().id}-${print.address}`)}.focus()`);
    state.sessions.clear();
    await t.key(...ENTER);
    await t.sees("Session expired.");
    assert.equal(print.name, "printer");
    await t.type("Password", PASSWORD);
    await t.key(...ENTER);
    await t.sees("Session expired, so nothing was changed.");
    await t.eval(`${field(`name-${office().id}-${print.address}`)}.focus()`);
    await t.key(...ENTER);
    await until("it is saved now", () => print.name === "half a na");
    await t.settings();
    assert.equal(await t.eval(`${field(`about-${n.id}`)}.value`), "half a tho");
  });

  await test("console: users, and the last admin", async () => {
    await t.click("Users");
    await t.sees("The only admin without an expiry date.");
    await look(t, "console-users");
    await t.type("Name", "viewer");
    await t.type("Password", "long enough");
    await t.click("Add user");
    await t.sees("This name is already in use.");
    for (const bad of ["..", ".", "a/b", "Grace", "é"]) { await t.type("Name", bad); await t.key(...ENTER); await t.sees("User names have up to 32 characters"); }
    await t.type("Name", "grace");
    await t.type("Password", "short");
    await t.click("Add user");
    await t.sees("A password has 8 to 256 characters.");
    await t.click("Generate");
    const made = await t.eval(`${field("user-password")}.value`);
    assert.match(made, /^[a-z2-9]{6}-[a-z2-9]{6}-[a-z2-9]{5}$/);
    await look(t, "console-user-new");
    await t.click("Admin");
    await t.click("Add user");
    await until("grace is there", () => state.users.get("grace")?.password === made && state.users.get("grace").role === "admin");
    await t.lacks("The only admin without an expiry date.");
    await t.click("Make viewer of grace");
    await until("grace is a viewer", () => state.users.get("grace").role === "viewer");
    await t.click("Reset password of grace");
    await t.type("New password for grace", "another one");
    await look(t, "console-user-password");
    await t.key(...ENTER);
    await until("grace has another", () => state.users.get("grace").password === "another one");
    await t.click("Remove grace");
    await t.sees("Remove grace?");
    await t.click("Remove user");
    await until("grace is gone", () => !state.users.has("grace"));
    await t.sees("The only admin without an expiry date.");
  });

  await test("console: everybody changes their own password", async () => {
    await t.click("Account");
    await t.type("Current password", "wrong");
    await t.type("New password", "new and longer");
    await t.type("Repeat new password", "new and langer");
    await t.click("Change password");
    await t.sees("Passwords do not match.");
    await t.type("Repeat new password", "new and longer");
    await t.key(...ENTER);
    await t.sees("Incorrect current password.");
    await look(t, "console-account");
    await t.type("Current password", PASSWORD);
    await t.key(...ENTER);
    await until("it is changed", () => state.users.get("admin").password === "new and longer");
    await t.sees("admin · Admin");
    await until("the fields are empty", async () => await t.eval(`${field("own-now")}.value + ${field("own-next")}.value`) === "");
    // From long ago, in another view.
    await t.click("Sign out");
    await t.sees("Unsaved changes will be lost: Description, office.");
    await t.click("Sign out anyway");
    await t.sees("Signed out");
    assert.equal(state.sessions.size > 0 && [...state.sessions.values()].includes("admin"), false);
  });

  await test("console: a viewer sees everything and can change nothing", async () => {
    await signIn(t, "viewer");
    await isUser(t, "viewer");
    await t.lacks("Create network");
    assert(!(await t.eval("document.querySelector('nav').textContent")).includes("Users"));
    office().members.push({ ...office().members[0], address: state.word(16), name: "", ip: 0, authorized: false });
    await t.click("Networks");
    await t.click("office");
    await t.sees("1 pending");
    await t.unfold("storage");
    await t.sees("Moved to the attic");
    await t.click("Revoked (1)");
    await look(t, "console-viewer");
    const buttons = () => t.eval("[...document.querySelectorAll('main button, main input, main textarea, main select')].map(e => e.getAttribute('aria-label') || (e.localName === 'select' ? e.id : e.innerText || e.id))");
    for (const c of await buttons()) assert(/^(Copy |Details |Close |Add machine|Name$|Address$|IPv4 address$|Status$|sort-by|find-)/i.test(c), `a viewer has "${c}"`);
    await t.settings();
    for (const word of ["1 rule · Unmatched traffic allowed", "drop tcp dport 23", "office.example", "192.168.60.0/24", "Not forwarded, except ARP · 1380 bytes", "Members keep access while the controller is unreachable.", "Not set"]) await t.sees(word);
    await look(t, "console-viewer-settings");
    assert.deepEqual(await buttons(), ["Show activity"], "there is a log to look at, and nothing to change");
    await t.settings("Activity");
    await t.sees("Created the network");
    const before = state.asked.length;
    await t.click("Account");
    await t.sees("Change password");
    assert(state.asked.slice(before).every(a => a.startsWith("GET ")));
    // What an admin takes away is gone at the next request that needs it.
    state.users.get("viewer").role = "admin";
    await t.click("Sign out");
    await signIn(t, "viewer");
    await t.sees("Users");
    state.users.get("viewer").role = "viewer";
    await t.click("Networks");
    await t.click("cameras");
    await t.settings("Broadcast and MTU");
    await t.click("Forward broadcasts to all members");
    await t.sees("Role changed to viewer.");
    await t.lacks("Delete network");
  });

  await test("console: when the node is off, and when the console is", async () => {
    await t.click("Networks");
    await t.click("office");
    await t.sees("Details");
    state.down = true;
    await t.sees("is not responding.");
    // What was so a moment ago is not said to be so now.
    await t.sees("docker compose logs node");
    await t.sees("Unknown");
    assert(!/online|direct|relayed/i.test(await t.eval("document.querySelector('.side').innerText + document.querySelector('.people').innerText + document.querySelector('.glance').innerText")));
    await look(t, "console-node-off");
    await t.click("Peers");
    await t.sees("Unknown");
    assert.equal(await t.eval("document.querySelectorAll('.state.good, .state.wait').length"), 0);
    await t.click("Account");
    await t.sees("Change password");
    const fresh = await visit(mock, "/console/");
    await signIn(fresh, "admin", "new and longer");
    await fresh.sees("Nothing to show until the node responds.");
    await look(fresh, "console-node-off-new");
    await fresh.click("Users");
    await fresh.sees("Add user");
    state.down = "the console has no token for the node: its log says where it looked";
    await fresh.sees("The console has no token for the node");
    state.down = false;
    await t.lacks("is not responding.");
    await fresh.click("Networks");
    await fresh.sees("office");
    await mock.close();
    await fresh.sees("Console not responding.");
  });
}

/** Tests that need nothing from each other, already on their way. */
function corners({ look, test, until, sleep, AUDIT, visit, signIn, isUser, field }) {
  const all = [];
  const side = (what, f) => { all.push(test(what, f)); };

  side("console: an address from before leads to the same view, and so does the Back button", async () => {
    const m = await startMock({ quick: true }), id = m.state.networks[0].id, v = await visit(m, `/console/#hosted/${id}`);
    const at = path => until(`it is at ${path}`, async () => await v.path() === path);
    await signIn(v, "admin");
    await v.sees("2 pending");
    await at(`/console/hosted/${id}`);
    // What somebody chose is still there after a reload.
    await v.click("Add machine");
    await v.click("macOS");
    await v.settings("Name");
    await v.type("Description (optional)", "Not saved yet");
    await v.click("Peers");
    await v.sees("Machines connected to this controller.");
    await at("/console/peers");
    await v.eval("history.back()");
    await at(`/console/hosted/${id}/settings`);
    await v.sees("Offline limit");
    assert.equal(await v.eval("document.activeElement.id"), "title");
    assert.equal(await v.eval(`${field(`about-${id}`)}.value`), "Not saved yet", "what somebody types stays when they go and come back");
    await v.eval("history.back()");
    await at(`/console/hosted/${id}`);
    await v.sees("2 pending");
    assert.equal(await v.eval("document.activeElement.id"), "title");
    await v.eval("history.forward()");
    await at(`/console/hosted/${id}/settings`);
    await v.sees("Offline limit");
    await v.go("about:blank");
    for (const [old, now] of [["#users", "users"], ["#networks", "networks"], ["#nothing", "hosted"], ["", "hosted"]]) { await v.go(`${m.url}/console/${old}`); await at(`/console/${now}`); await v.go("about:blank"); }
    await v.go(`${m.url}/console/hosted/${id}`);
    await v.click("Add machine");
    await v.sees("sudo installer -pkg vein");
    await m.close();
  });

  side("console: a network has two pages, and what is typed on one is still there after a look at the other", async () => {
    const m = await startMock({ quick: true }), n = m.state.networks[0], v = await visit(m, `/console/hosted/${n.id}`), about = field(`about-${n.id}`);
    const pages = () => v.eval("[...document.querySelectorAll('.pages a')].map(a => [a.innerText.replace(/\\s+/g, ' ').trim(), a.getAttribute('aria-current'), Number(getComputedStyle(a).fontWeight) >= 700])");
    const expanded = name => v.eval(`[...document.querySelectorAll(".settings > li")].find(r => r.querySelector("h2").innerText === ${JSON.stringify(name)}).querySelector(":scope > button").getAttribute("aria-expanded")`);
    await signIn(v, "admin");
    await v.sees("2 pending");
    assert.deepEqual(await pages(), [["Members 2 pending", "page", true], ["Settings", null, false]]);
    assert.equal(await v.eval("document.querySelector('.settings')"), null);
    await v.settings();
    assert.deepEqual(await pages(), [["Members 2 pending", null, false], ["Settings", "page", true]]);
    assert.equal(await v.eval("document.activeElement.id"), "title");
    assert.equal(await v.eval("document.querySelector('.side [aria-current]').innerText.split('\\n')[0]"), "Networks");
    for (const word of ["Requested", "Add machine", "laptop of Ada"]) await v.lacks(word);
    assert.deepEqual(await v.eval("[...document.querySelectorAll('.settings h2')].map(e => e.innerText)"), ["Name", "Access", "Rules", "Groups", "Visibility", "Routes", "DNS", "IPv4 range", "Broadcast and MTU", "Connection reports", "Offline limit", "Handover key", "Activity", "Delete network"]);
    assert.equal(await v.eval("document.querySelectorAll('.settings form, .settings input').length"), 0, "every form is closed");
    await look(v, "console-settings");
    // A key opens a row, and closes it again.
    await v.eval(`${field(`set-name-${n.id}-change`)}.focus()`);
    await v.key(...ENTER);
    assert.equal(await expanded("Name"), "true");
    await v.key(...ENTER);
    assert.equal(await expanded("Name"), "false");
    // With something in it that is not saved it stays open, and says why.
    await v.settings("Name", "Groups");
    await v.type("Description (optional)", "half a thought");
    await v.click("Close name");
    await until("it says why", async () => (await v.eval("document.getElementById('note').innerText")).includes("Unsaved changes in “Description (optional)”."));
    assert.deepEqual([await expanded("Name"), await v.eval("document.activeElement.id")], ["true", `about-${n.id}`]);
    await v.people();
    await v.sees("laptop of Ada");
    await v.settings();
    assert.deepEqual([await v.eval(`${about}.value`), await expanded("Name"), n.description === "half a thought"], ["half a thought", "true", false]);
    await v.click("Sign out");
    await v.sees("Unsaved changes will be lost: Description, office.");
    await v.click("Cancel");
    // A question is a no when somebody closes the row, and is not there when they come back.
    await v.settings("Access");
    await v.click("Open");
    await v.sees("Open this network?");
    await v.click("Close access");
    await v.lacks("Open this network?");
    assert.equal(n.private, true);
    // An error opens the row again, for somebody who closed it before the answer.
    await v.settings("Broadcast and MTU");
    m.state.slow = 700;
    m.addMember(n, { on: true });
    await v.type("MTU", "900");
    await v.key(...ENTER);
    await v.sees("The MTU is from 1280 to 1900.");
    m.state.slow = 0;
    await v.type("MTU", "1320");
    await until("it is no draft any more", async () => (await v.eval(`${field(`mtu-${n.id}`)}.value`)) === "1320");
    await v.click("Close broadcast and MTU");
    assert.equal(await expanded("Broadcast and MTU"), "false");
    await v.sees("Forwarded to all members · 1320 bytes");
    // A reload stays on the page, and so does a link that somebody keeps.
    await v.click("Save");
    await until("it is saved", () => n.description === "half a thought");
    assert.equal(await expanded("Name"), "true", "the form does not go from under who has just saved it");
    await v.eval("location.reload()");
    await until("the page is new", () => v.eval("document.querySelector('.settings') !== null && document.querySelectorAll('.settings form').length === 0"));
    assert.equal(await v.path(), `/console/hosted/${n.id}/settings`);
    await v.sees("half a thought");
    // Another network has a page of its own, with nothing of this one open.
    await v.settings("Name");
    await v.to(`/console/hosted/${m.state.networks[1].id}/settings`);
    await v.sees("cameras.internal");
    assert.equal(await expanded("Name"), "false");
    await v.to(`/console/hosted/${"0".repeat(20)}/settings`);
    await v.sees("Network not found");
    await m.close();
  });

  side("console: what somebody folds out stays open when the page draws again at that moment", async () => {
    const m = await startMock({ quick: true }), v = await visit(m, "/console/users");
    await signIn(v, "admin");
    await v.sees("Changes to users.");
    // The browser opens it at once and says so a moment later. The page draws in between, as it does when an answer comes.
    await v.eval(`${field("log-users")}.querySelector("summary").click(); typeInto(${field("user-name")}, "x")`);
    await v.sees("Added user viewer (viewer)");
    await v.eval(`${field("log-users")}.querySelector("summary").click(); typeInto(${field("user-name")}, "x")`);
    await v.lacks("Added user viewer (viewer)");
    assert.equal(await v.eval(`${field("log-users")}.open`), false);
    await m.close();
  });

  side("console: the log of changes, of one network, of all, and of the users", async () => {
    const m = await startMock({ quick: true }), n = m.state.networks[0], v = await visit(m, `/console/hosted/${n.id}/settings`);
    await signIn(v, "admin");
    await v.sees("Changes to this network");
    assert(!m.state.asked.some(a => a.endsWith("/change")), "nobody asks for a log that is not open");
    await v.settings("Activity");
    for (const word of ["Created the network (10.77.0.0/22)", "Approved nas (10.77.0.1)", "Command line", "API", "drop tcp dport 2311"]) await v.sees(word);
    await v.lacks("Deleted the network");
    assert.equal(await v.eval("document.querySelector('.log tbody tr').innerText.includes('Rules added')"), true, "the newest is first");
    await look(v, "console-log");
    // Nobody sees it beside the members, so nobody asks for it there either.
    await v.people();
    await v.sees("camera hall");
    const heard = () => m.state.asked.filter(a => a.endsWith("/change")).length, before = heard();
    await sleep(600);
    assert.equal(heard(), before);
    await v.click("nas, edit name");
    await v.send("Input.insertText", { text: "store" });
    await v.key(...ENTER);
    await until("the name", () => n.members[0].name === "store");
    await v.settings();
    await v.sees("Changed name of store");
    // Another network that nobody has changed, and one that is gone.
    await v.to(`/console/hosted`);
    await v.click("Show activity");
    await v.sees("Deleted the network");
    await v.sees("<b>gone</b>");
    assert.equal(await v.eval("document.querySelectorAll('.log b').length"), 0);
    assert.equal(await v.eval("document.querySelector('.log a').getAttribute('href')"), `/console/hosted/${n.id}`);
    await look(v, "console-log-all");
    for (let i = 0; i < 60; i++) m.state.changes.push({ ...m.state.changes[0], at: 1.7e12, text: `Change ${i}` });
    await v.sees("Showing the last 50 of 66");
    await v.lacks("Change 59");
    await v.click("Show all");
    await v.sees("Change 59");
    // That of the users comes from the console, so it is there without the node.
    m.state.down = true;
    await v.to(`/console/users`);
    // The view before this one has a button of the same name.
    await v.sees("Changes to users.");
    await v.click("Show activity");
    await v.sees("Added user viewer (viewer)");
    await v.click("Make admin of viewer");
    await v.click("Make admin", ".ask");
    await v.sees("Role of viewer changed from viewer to admin");
    await look(v, "console-log-users");
    await m.close();
  });

  side("console: a network admin sees and changes those, until the last day", async () => {
    const m = await startMock({ quick: true }), [office, cameras] = m.state.networks, v = await visit(m, "/console/users"), vic = () => m.state.users.get("viewer");
    m.state.problems = ["The last change to network cameras could not be saved."];
    await signIn(v, "admin");
    await v.click("Edit access of viewer");
    await v.click("Network admin");
    await v.click("Save");
    await v.sees("Select at least one network.");
    await v.click("office");
    const day = new Date(Date.now() + 5 * 86400000), text = new Date(day - day.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    await v.eval(`(f => { typeInto(f, "${text}", "input"); })(${field("rights-viewer-until")})`);
    await look(v, "console-user-rights");
    await v.click("Save");
    await until("the rights are there", () => vic().role === "networks");
    const end = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1).getTime();
    assert.deepEqual([vic().networks, vic().until], [[office.id], end], "the whole last day counts");
    await v.sees("Network admin");
    await v.sees("Expires ");
    await look(v, "console-users-limited");
    // What that user sees.
    m.state.asked.length = 0;
    const w = await visit(m, "/console/");
    await signIn(w, "viewer");
    await w.sees("Networks assigned to you.");
    await w.sees("office");
    await w.lacks("cameras");
    await w.lacks("Create network");
    await w.lacks("could not be saved");
    assert.deepEqual(await w.eval("[...document.querySelectorAll('nav a')].map(a => a.firstChild.textContent)"), ["Networks", "Account"]);
    await look(w, "console-some-networks");
    await w.click("office");
    await w.sees("2 pending");
    await w.settings("Name");
    await w.type("Name", "bureau");
    await w.key(...ENTER);
    await until("the new name", () => office.name === "bureau");
    await w.lacks("Delete network");
    // Whoever names that key can take the network for good.
    await w.sees("An administrator of the controller can create a key.");
    assert.equal(await w.eval("document.getElementById('handover').closest('li').querySelector('button')"), null);
    await w.lacks("vein net handover");
    // They may let machines in, so they may also make an invite that does it.
    await w.people();
    await w.click("Add machine");
    await w.click("Create invite");
    await w.sees("Copy this invite now.");
    assert.deepEqual(office.tickets.map(t => t.once), [true]);
    await w.click("Done");
    await w.click("Revoke the single-use invite");
    await until("it is revoked", () => office.tickets.length === 0);
    await w.settings("Activity");
    await w.sees("Changed name of the network");
    for (const page of ["", "/settings"]) {
      await w.to(`/console/hosted/${cameras.id}${page}`);
      await w.sees("It was deleted or is not assigned to you.");
      await w.to("/console/hosted");
      await w.sees("Networks assigned to you.");
    }
    for (const hidden of ["peers", "users", "machine"]) { await w.to(`/console/${hidden}`); await w.sees("Networks assigned to you."); }
    await w.click("Account");
    await w.sees("viewer · Network admin · Expires ");
    // Its time ends while it is there. The page asks every two seconds, so it hears of that by itself, and then there is nothing left to click.
    vic().until = Date.now() - 1000;
    await w.sees("Session expired.");
    await signIn(w, "viewer");
    await w.sees("This account has expired: ask an admin.");
    await v.sees("Expired on");
    await m.close();
  });

  side("console: whether there is a newer Vein, as far as the controller has heard", async () => {
    const m = await startMock(), v = await visit(m, "/console/machine"), said = "Vein 0.2.0 is available (2027-01-02). This machine runs 0.1.0. The README says how to update";
    await signIn(v, "admin");
    await v.sees("Version");
    await v.lacks("newer Vein");
    m.state.newer = { on: false, state: "newer", line: said, newest: "0.2.0", released: "2027-01-02", signed: 1, asked: 1, from: "" };
    m.state.problems = [`${said}.`];
    // Once at the top of each page, and once at the version.
    await until("both lines", async () => (await v.text()).split("Vein 0.2.0 is available (2027-01-02)").length === 3);
    await look(v, "console-newer");
    m.state.problems = [];
    m.state.newer = { ...m.state.newer, state: "current", line: "Vein 0.1.0 is up to date (checked against the list from 2027-01-02)", newest: "0.1.0" };
    await v.sees("is up to date (checked against the list from 2027-01-02).");
    await v.lacks("is available");
    await m.close();
  });

  side("console: which members have an older Vein than the others", async () => {
    const m = await startMock(), n = m.state.networks[0], v = await visit(m, `/console/hosted/${n.id}`), nas = n.members.find(x => x.name === "nas"), all = n.members.filter(x => x.authorized).length;
    await signIn(v, "admin");
    await v.sees("Members");
    // How to close a network has a word on older ones too.
    await v.lacks("a version older than");
    await v.lacks("(outdated)");
    Object.assign(nas, { claimedVersion: "0.1.0", behind: true });
    n.newestVersion = "0.2.0"; n.changes = (n.changes || 0) + 1; n.revision++;
    await v.sees("1 member runs a version older than 0.2.0.");
    await v.sees("Vein 0.1.0 (outdated)");
    const rows = () => v.eval("document.querySelectorAll('.people tbody tr').length");
    assert.equal(await rows(), all);
    await look(v, "console-behind");
    await v.click("Show outdated members");
    await until("only that one", async () => await rows() === 1);
    await v.sees(`1 of ${all}`);
    nas.behind = false; n.revision++;
    await v.lacks("a version older than");
    await m.close();
  });

  side("console: a pre-approved invite is a secret, shown once, and can be revoked", async () => {
    const m = await startMock({ quick: true }), n = m.state.networks[0], v = await visit(m, `/console/hosted/${n.id}`);
    await signIn(v, "admin");
    await v.click("Add machine");
    await v.sees("The same for all machines, and not a secret.");
    await v.sees("Joins without approval. Share it like a password.");
    await v.type("Machine name (optional)", "web 1");
    await v.click("Create invite");
    await v.sees("Copy this invite now.");
    const text = await v.eval(`document.getElementById("copy-ticket-${n.id}").previousSibling.textContent`);
    assert.match(text, /^vein1-secret\/[0-9a-z]{20}\/[0-9a-z]{26}\//);
    assert.equal(await v.eval("document.activeElement.id"), `copy-ticket-${n.id}`);
    await v.sees(`sudo vein join ${text}`);
    await v.sees("web 1");
    await look(v, "console-ticket-invite");
    await v.click("Done , hide the invite");
    await v.lacks(text);
    assert.deepEqual(n.tickets.map(t => [t.once, t.name]), [[true, "web 1"]]);
    await v.click("Unlimited uses");
    await until("no name for that", () => v.eval(`document.getElementById("ticket-name-${n.id}") === null`));
    await v.click("Create invite");
    await v.sees("Unlimited uses · Expires");
    // Who goes to another place and comes back does not see it again.
    await v.click("Peers");
    await v.sees("Machines connected to this controller.");
    await v.click("Networks");
    await v.click("office");
    await v.sees("Unlimited uses · 0 joined");
    assert(!(await v.eval("document.body.innerHTML")).includes("vein1-secret"));
    // After a handover it says who the controller is.
    n.handoverKey = "k".repeat(52); n.handovers = 1; n.revision++;
    await v.settings();
    await v.sees("Handed over once");
    await v.people();
    await v.click("Create invite");
    await v.sees("Copy this invite now.");
    assert.match(await v.eval(`document.getElementById("copy-ticket-${n.id}").previousSibling.textContent`), /^vein2-secret\/.*\/c{154}\/$/);
    await v.click("Done , hide the invite");
    n.tickets.pop(); n.handoverKey = ""; n.handovers = 0; n.revision++;
    await v.click("Revoke the invite for web 1");
    await until("one is left", () => n.tickets.length === 1 && !n.tickets[0].once);
    n.members[0].invitedBy = "ada"; n.revision++;
    await v.unfold("nas");
    await v.sees("Invite by ada");
    // A viewer sees which ones there are, and gets none.
    const w = await visit(m, `/console/hosted/${n.id}`);
    await signIn(w, "viewer");
    await w.click("Add machine");
    await w.sees("An admin approves the machine on this page.");
    await w.lacks("Joins without approval");
    await m.close();
  });

  side("console: who answers for a machine, and those that have been offline for 90 days", async () => {
    const m = await startMock({ quick: true }), n = m.state.networks[0], v = await visit(m, `/console/hosted/${n.id}`), at = name => n.members.find(x => x.name === name), day = 86400000;
    await signIn(v, "admin");
    await v.unfold("nas");
    await v.type("Owner (optional)", "Ada <b>L</b>");
    await v.click("Save owner");
    await v.sees("Owner: Ada <b>L</b>");
    assert.equal(at("nas").owner, "Ada <b>L</b>");
    await v.type("Search members", "ada <b>");
    await v.sees("1 of 12");
    await look(v, "console-owner");
    await v.type("Search members", "");
    // Somebody else gives it another owner meanwhile.
    await v.type("Owner (optional)", "Bob");
    at("nas").owner = "Eve"; n.revision++;
    await v.sees("Changed by another user.");
    await v.click("Use theirs");
    await v.sees("Owner: Eve");
    await v.lacks("Offline for 90 days or more");
    // One day more or less decides. One that never came counts from when it was let in, and one that is expected does not count at all.
    const gone = { on: false }, old = n.members.filter(x => x.authorized && x !== at("nas")).slice(0, 4);
    for (const x of old) { Object.assign(x, gone); m.state.peers.delete(x.address); }
    old[0].lastSeen = Date.now() - 91 * day; old[1].lastSeen = Date.now() - 89 * day; Object.assign(old[2], { lastSeen: 0, creationTime: Date.now() - 200 * day }); Object.assign(old[3], { lastSeen: 0, expected: true, creationTime: 0 });
    n.revision++;
    await v.click("Offline for 90 days or more (2)");
    await v.sees("They still have access.");
    await v.sees("91 days ago");
    await look(v, "console-silent");
    await v.click(`Revoke access for ${old[0].name}`);
    await v.click("Revoke access", ".ask");
    await until("it is revoked", () => !old[0].authorized);
    await v.sees("Offline for 90 days or more (1)");
    await m.close();
  });

  side("console: machines that may still connect to a revoked one are named, until they say that they know", async () => {
    const m = await startMock(), n = m.state.networks[0], at = name => n.members.find(x => x.name === name), day = 86400000;
    // All are there but one.
    for (const x of n.members) if (x.authorized) x.on = true;
    const yard = Object.assign(at("camera yard"), { on: false, lastSeen: Date.now() - 3 * day });
    m.state.peers.delete(yard.address);
    const v = await visit(m, `/console/hosted/${n.id}`);
    await signIn(v, "admin");
    await v.people();
    await v.lacks("may still connect to it");
    await v.unfold("laptop of Ada");
    await v.click("Revoke access for laptop of Ada");
    await v.click("Revoke access", ".ask");
    await until("it is revoked", () => !at("laptop of Ada").authorized);
    await v.sees("Access revoked for laptop of Ada, but 1 machine may still connect to it: camera yard (last seen 3 days ago).");
    await look(v, "console-revoked");
    // What would end that by itself, unless the network does it already.
    await v.sees("To disconnect machines that reach neither, set an offline limit.");
    n.limitHours = 168; n.revision++;
    await v.lacks("To disconnect machines");
    // Another one goes that has no name. Whoever missed both is named for both, the last one first.
    const plain = n.members.find(x => x.authorized && !x.name);
    plain.authorized = false; n.revision++; n.revoked.push({ address: plain.address, name: "", revision: n.revision, time: Date.now() });
    await v.sees(`Access revoked for ${plain.address}, but 1 machine may still connect to it: camera yard`);
    assert.deepEqual(await v.eval("[...document.querySelectorAll('.notice strong')].map(e => e.textContent.replace('Access revoked for ', '').split(',')[0])"), [plain.address, "laptop of Ada"]);
    // One that is there hears it in a moment, so nobody has to read that it has not. One that stays silent for longer is named.
    const phone = Object.assign(at("phone of Grace"), { mute: true, has: 1 });
    n.revision++;
    await sleep(2500);
    await v.lacks("phone of Grace (last seen");
    for (const o of n.revoked) o.time -= 60000;
    n.revision++;
    await v.sees("but 2 machines may still connect to it: camera yard (last seen 3 days ago), phone of Grace (last seen");
    // Both say that they know.
    delete phone.mute; yard.on = true; n.revision++;
    await v.lacks("may still connect to it");
    // A key that was replaced: the machine has the name of the one that has its place, so its address says which of the two it is.
    yard.on = false; yard.has = n.revision;
    const key = at("print server").address, next = n.members.find(x => !x.authorized && !x.denied && !x.ip);
    assert.equal(await v.eval(`fetch("/api/controller/network/${n.id}/member/${key}", { method: "POST", headers: { "Content-Type": "application/json" }, body: '{"replacedBy":"${next.address}"}' }).then(r => r.status)`), 200);
    await v.sees(`Access revoked for print server (${key}), but 1 machine may still connect to it: camera yard`);
    await m.close();
    // A viewer reads it, and cannot set a limit.
    const o = await startMock({}), w = o.state.networks[0], u = await visit(o, `/console/hosted/${w.id}`), off = w.members.find(x => x.authorized && x.name && !x.on);
    w.members[0].authorized = false; w.revision++; w.revoked.push({ address: w.members[0].address, name: "nas", revision: w.revision, time: Date.now() });
    await signIn(u, "viewer");
    await u.sees("Access revoked for nas, but");
    await u.sees(off.name);
    await u.lacks("offline limit");
    await o.close();
  });

  side("console: what is typed while a save is still on its way back is kept, also when it is what was there before", async () => {
    const m = await startMock(), n = m.state.networks[0], v = await visit(m, `/console/hosted/${n.id}`), nas = n.members.find(x => x.name === "nas"), id = `owner-${n.id}-${nas.address}`;
    nas.owner = "ada"; n.revision++;
    await signIn(v, "admin");
    await v.unfold("nas");
    await v.type("Owner (optional)", "bob");
    await v.click("Save owner");
    await until("bob is saved", () => nas.owner === "bob");
    // The page says that it is done before it has asked for how things are now. And another question, here from somebody who comes back to the tab, may overtake that one.
    for (const overtaken of [false, true]) {
      const [was, next] = overtaken ? ["eve", "zoe"] : ["bob", "eve"];
      await until("nothing goes on", () => v.eval(`document.querySelector("#${id}").value === "${was}" && !document.querySelector("#${id}").form.querySelector("[type=submit]").hasAttribute("aria-disabled")`));
      m.state.slow = 500;
      await v.type("Owner (optional)", next);
      await v.click("Save owner");
      await until("it says that it is saved", () => v.eval(`document.getElementById("note").textContent === "Owner set to ${next}"`));
      assert.equal(nas.owner, next);
      // Not what was there before, until the page has asked again. It draws now and then meanwhile, as when somebody types elsewhere.
      await v.eval(`typeInto(document.getElementById("find-${n.id}"), "nas")`);
      assert.equal(await v.eval(`new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r(document.getElementById("${id}").value))))`), next, "the field has what was just saved");
      await v.eval(`(() => { const e = document.getElementById("${id}"); typeInto(e, "${was}", "input"); })()`);
      if (overtaken) await v.eval(`document.dispatchEvent(new Event("visibilitychange"))`);
      await until("it is no longer busy", () => v.eval(`!document.querySelector("#${id}").form.querySelector("[type=submit]").hasAttribute("aria-disabled")`));
      assert.equal(await v.eval(`document.getElementById("${id}").value`), was);
      m.state.slow = 0;
      await sleep(2500);
      assert.equal(await v.eval(`document.getElementById("${id}").value`), was, "also when the page knows how things are");
      await v.click("Save owner");
      await until("the one before is back", () => nas.owner === was);
      if (!overtaken) { await v.type("Owner (optional)", "eve"); await v.click("Save owner"); await until("eve once more", () => nas.owner === "eve"); }
    }
    // What is the same as the saved one is no draft.
    await until("nothing is unsaved", async () => !(await v.eval('(() => { const e = new Event("beforeunload", { cancelable: true }); dispatchEvent(e); return e.defaultPrevented; })()')));
    await m.close();
  });

  side("console: a member with an expiry date, and what comes after it", async () => {
    const m = await startMock({ quick: true }), n = m.state.networks[0], v = await visit(m, `/console/hosted/${n.id}`), nas = n.members.find(x => x.name === "nas"), day = 86400000;
    await signIn(v, "admin");
    await v.unfold("nas");
    const told = what => until(`the word "${what}"`, () => v.eval(`document.getElementById("note").innerText.includes(${JSON.stringify(what)})`));
    // A field for a day takes no typed text, so the value goes in as the picker does it.
    const pick = to => v.eval(`(() => { const e = document.getElementById("until-${n.id}-${nas.address}"); typeInto(e, "${to}", "input"); })()`);
    const d = new Date(Date.now() + 7 * day), text = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    await pick(text);
    await v.click("Save expiry date");
    await told("Access expires");
    assert.equal(nas.until, new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime(), "the end of that day, where the person is");
    await v.sees("Expires");
    await look(v, "console-expiry-date");
    // A day that is over is refused, and says so at the field.
    await pick("2020-01-01");
    await v.click("Save expiry date");
    await v.sees("The expiry date is in the past.");
    await pick("");
    await v.click("Save expiry date");
    await told("Expiry date removed");
    assert.equal(nas.until, 0);
    // Members that are too old for it are named first.
    const old = m.addMember(n, { name: "old nas", authorized: true, ip: n.range.at + 99, on: true, old: true });
    await pick(text);
    await v.click("Save expiry date");
    await v.sees("old nas is too old for members with an expiry date");
    assert.equal(nas.until, 0);
    await v.click("Continue anyway");
    await until("the expiry date", () => nas.until > 0);
    old.authorized = false;
    // It comes.
    Object.assign(nas, { authorized: false, until: Date.now() - 1000 }); n.revision++;
    await v.click("Revoked (4)");
    await v.sees("Expired");
    // The date is long, and a phone is narrow.
    const row = `[...document.querySelectorAll("#app details td")].filter(x => x.innerText.includes("Expired"))`;
    await v.send("Emulation.setDeviceMetricsOverride", { width: 375, height: 800, deviceScaleFactor: 1, mobile: true });
    await until("the phone", () => v.eval("innerWidth === 375"));
    assert.deepEqual(await v.eval(`${row}.flatMap(x => [...x.querySelectorAll("*")]).filter(x => x.getBoundingClientRect().right > innerWidth).map(x => x.textContent)`), []);
    await v.send("Emulation.clearDeviceMetricsOverride", {});
    await look(v, "console-expired");
    await v.click("Restore access for nas");
    await told("Access restored for nas without an expiry date");
    assert.deepEqual([nas.authorized, nas.until], [true, 0]);
    // A network that this machine is a member of.
    m.state.access = "full";
    m.state.joined.push({ id: n.id, nwid: n.id, name: "office", mac: "", status: "ENDED", mtu: 1320, bridge: false, broadcastEnabled: true, netconfRevision: 1, portDeviceName: "", portError: "", allowManaged: true, allowGlobal: false, allowDefault: false, allowDNS: false, assignedAddresses: [], routes: [], dns: { domain: "", servers: [] }, members: 0, dropped: 0 });
    await v.click("Joined networks");
    await v.sees("Access expired");
    await v.sees("for a later expiry date.");
    await m.close();
  });

  side("console: DNS names, and one that two machines have", async () => {
    const m = await startMock(), n = m.state.networks[0], v = await visit(m, `/console/hosted/${n.id}`), nas = n.members.find(x => x.name === "nas");
    await signIn(v, "admin");
    await v.settings("DNS");
    await v.sees("nas.office.internal");
    await v.people();
    // A newcomer that says it is the NAS gets in, and not under that name.
    const fresh = m.addMember(n, { claimedName: "NAS" });
    n.revision++;
    await v.click(`Approve ${fresh.address}`);
    await until("the word that it has no name", () => v.eval(`document.getElementById("note").innerText.startsWith("Approved ${fresh.address} · ")`));
    assert.deepEqual([fresh.authorized, fresh.name], [true, ""]);
    await v.click(`No name, edit name of ${fresh.address}`);
    await v.send("Input.insertText", { text: "Nas!" });
    await v.key(...ENTER);
    await v.sees("another member already has this name");
    await v.key(...ESCAPE);
    await v.settings();
    await v.type("Domain", "home.example");
    await v.click("Save DNS");
    await v.sees("nas.home.example");
    // One from before nodes answered for names.
    fresh.name = "nas"; n.revision++;
    await v.sees("so the name does not resolve");
    await v.people();
    await v.unfold("nas");
    await v.sees("Another member has the same name. Rename one of them");
    await look(v, "console-names-shared");
    nas.name = "store"; n.revision++;
    await v.settings();
    await v.lacks("so the name does not resolve");
    await v.type("DNS servers (optional)", "10.77.0.2");
    m.state.slow = 500;
    await v.click("Save DNS");
    await until("the name server", () => n.dns.servers.join() === "10.77.0.2");
    // Until the page has heard of that, it takes no other click here, and has to look like it.
    assert.equal(await v.eval(`document.getElementById("dnsoff-${n.id}").getAttribute("aria-disabled")`), "true");
    m.state.slow = 0;
    await v.click("Turn off DNS");
    await until("no names", () => n.dns.domain === "");
    await m.close();
  });

  side("console: a button that has to wait for another one says so, and takes no click in vain", async () => {
    const m = await startMock(), n = m.state.networks[0], v = await visit(m, `/console/hosted/${n.id}`);
    const waits = name => v.eval(`[...document.querySelectorAll("button")].find(e => (e.getAttribute("aria-label") || e.innerText).trim() === ${JSON.stringify(name)})?.getAttribute("aria-disabled") === "true"`);
    await signIn(v, "admin");
    await v.sees("2 pending");
    // Each pair shares one lock. The answer takes long enough to look at the second while the first is at work.
    n.routes = [{ target: "192.168.50.0/24", via: null }]; n.revision++;
    const [asks] = n.members.filter(x => !x.authorized && !x.denied && !x.ip), route = "Remove route to 192.168.50.0/24";
    for (const [first, second] of [["Save DNS", "Turn off DNS"], [`Approve ${asks.address}`, `Deny ${asks.address}`], [route, route]]) {
      if (first.startsWith("Approve")) await v.people(); else await v.settings("DNS", "Routes");
      m.state.slow = 1500;
      await v.click(first);
      await until(`"${second}" waits`, () => waits(second), 1200);
      m.state.slow = 0;
      await until("the first is done", async () => !(await v.eval("document.querySelector('button[aria-disabled]') !== null")));
    }
    await v.click("Turn off DNS");
    await until("the names are off", () => n.dns.domain === "");
    await m.close();
  });

  side("console: with the full token, the networks and arteries of the controller itself", async () => {
    const m = await startMock({ access: "full" }), v = await visit(m, "/console/");
    await signIn(v, "admin");
    await v.click("Joined networks");
    await v.sees("Networks that this controller is a member of.");
    await v.sees("No joined networks");
    await v.type("Network ID", "short");
    await v.key(...ENTER);
    await v.sees("Network IDs have 20 characters. This has 5.");
    const id = m.state.word(20);
    await v.type("Network ID", ` ${id.toUpperCase()} `);
    await v.key(...ENTER);
    await v.sees("10.5.0.2");
    await v.click("Permissions on this machine: addresses");
    await v.click("Use the network's DNS names");
    await until("the setting", () => m.state.joined[0].allowDNS);
    await look(v, "console-joined");
    await v.click("Leave elsewhere");
    await v.click("Leave network");
    await until("it has left", () => m.state.joined.length === 0);
    await v.click("Arteries");
    await v.sees("Active");
    await look(v, "console-arteries");
    await v.type("Artery ID", "short");
    await v.click("Add artery");
    await v.sees("Artery IDs have 16 characters. This has 5.");
    const artery = m.state.word(16);
    await v.type("Artery ID", artery);
    await v.type("Source (optional)", "nobody");
    await v.click("Add artery");
    await v.sees("is not KEY@HOST:PORT.");
    await v.type("Source (optional)", `${m.state.key}@192.0.2.44:9797`);
    await v.click("Add artery");
    await until("it is grafted", () => m.state.arteries.length === 2);
    await v.click(`Remove artery ${artery}`);
    // The button that asks has the same words as the one that does it.
    await until("the question", () => v.eval(`document.getElementById("sever-${artery}-yes")?.click() ?? true`));
    await until("it is severed", () => m.state.arteries.length === 1);
    await m.close();
  });

  side("console: a click does one thing, and only to what it was aimed at", async () => {
    const m = await startMock({}), n = m.state.networks[0], v = await visit(m, "/console/");
    const waits = () => n.members.filter(x => !x.authorized && !x.denied && !x.ip).sort((a, b) => a.creationTime - b.creationTime);
    await signIn(v, "admin");
    await v.click("office");
    await v.sees("2 pending");
    const order = () => v.eval(`[...document.querySelectorAll('[id^=approve-]')].map(e => e.id.split("-")[2])`);
    // Who asks last comes last, so nobody can move a row under a pointer by asking.
    const late = m.addMember(n, { on: true });
    n.revision++;
    await v.sees("3 pending");
    assert.deepEqual(await order(), waits().map(x => x.address));
    assert.equal((await order()).at(-1), late.address);
    // The node answers before the second click, and the next row is there.
    const [first, second, third] = waits();
    await v.twice(`Approve ${first.address}`);
    await v.sees("2 pending");
    assert.deepEqual([first.authorized, second.authorized, third.authorized], [true, false, false]);
    // Another admin lets one in just before the click.
    const at = await v.spot(`Approve ${second.address}`);
    await sleep(600);
    second.authorized = true; second.ip = n.range.at + 700; n.revision++;
    // The click comes from the page itself, in the frame in which the row is gone: from here, it can come half a second later on a busy machine,
    // and then it counts.
    await v.eval(`new Promise(r => {
      const click = () => new MouseEvent("click", { bubbles: true, cancelable: true, detail: 1, clientX: ${at.x}, clientY: ${at.y} });
      const look = () => ${field(`approve-${n.id}-${second.address}`)} ? requestAnimationFrame(look) : r(document.elementFromPoint(${at.x}, ${at.y}).dispatchEvent(click()));
      look();
    })`);
    assert.match(await v.eval("document.getElementById('note').innerText"), /Click ignored because the page just changed/);
    assert.equal(third.authorized, false);
    // A key means what has the focus, and has to wait for nothing.
    await v.eval(`${field(`approve-${n.id}-${third.address}`)}.focus()`);
    await v.key(...ENTER);
    await until("it is in", () => third.authorized);
    // One question open, and a double click on the button for the other.
    const nas = n.members[0];
    await v.unfold("nas");
    await v.click("Revoke access for nas");
    await v.twice("Remove nas");
    await v.sees("Its access, name and address are deleted.");
    assert(n.members.includes(nas));
    await look(v, "console-question");
    await v.click("Remove", ".ask");
    await until("it is gone", () => !n.members.includes(nas));
    // The users: nothing beside a question may take its second click.
    m.state.users.set("grace", { password: PASSWORD, role: "viewer" });
    await v.click("Users");
    await v.sees("Make admin");
    const place = () => v.eval(`(r => [r.left + scrollX, r.top + scrollY].map(Math.round).join())(${field("role-grace")}.getBoundingClientRect())`);
    for (const width of [1200, 1000, 800, 500, 375]) {
      await v.send("Emulation.setDeviceMetricsOverride", { width, height: 900, deviceScaleFactor: 1, mobile: false });
      const before = await place();
      await v.twice("Remove grace");
      await v.sees("Remove grace?");
      assert.equal(m.state.users.get("grace")?.role, "viewer", `${width} wide`);
      assert.equal(await v.eval("document.querySelector('.ask').getAttribute('aria-label')"), "Remove");
      if (width > 640) assert.equal(await place(), before, "the other buttons stay where they are");
      await v.click("Cancel");
    }
    await v.send("Emulation.setDeviceMetricsOverride", { width: 1200, height: 900, deviceScaleFactor: 1, mobile: false });
    await v.click("Make admin of grace");
    await v.sees("They can manage all networks and users, including you.");
    await look(v, "console-make-admin");
    assert.equal(m.state.users.get("grace").role, "viewer");
    await v.click("Make admin", ".ask");
    await until("grace is an admin", () => m.state.users.get("grace").role === "admin");
    // Many strangers cannot hide the one that asked last.
    const crowd = Array.from({ length: 120 }, (_, i) => m.addMember(n, { on: true, creationTime: Date.now() + i }));
    await v.click("Networks");
    await v.click("office");
    await v.sees("Showing the first 100 of 120");
    await v.click("Show all");
    await until("the last one", async () => (await order()).at(-1) === crowd.at(-1).address);
    await m.close();
  });

  side("console: opening a network asks first, and says who joined", async () => {
    const m = await startMock({}), n = m.state.networks[0], v = await visit(m, "/console/");
    await signIn(v, "admin");
    await v.click("office");
    await v.settings("Access");
    await v.click("Open");
    await v.sees("2 pending machines join at once");
    await look(v, "console-open");
    assert.equal(n.private, true);
    await v.key(...ESCAPE);
    await v.lacks("Open this network?");
    assert.deepEqual(await v.eval(`[${field(`ask-${n.id}`)}.checked, ${field(`free-${n.id}`)}.checked]`), [true, false]);
    // The other choice is a no as well.
    await v.click("Open");
    await v.click("Require approval");
    await v.lacks("Open this network?");
    await v.click("Open");
    await v.click("Open network");
    await until("it is open", () => !n.private);
    await v.lacks("Open this network?");
    // What the node does with who waits.
    const came = n.members.filter(x => !x.authorized && !x.denied && !x.ip);
    came.forEach((x, i) => { x.authorized = true; x.ip = n.range.at + 800 + i; });
    n.revision++;
    await v.click("Require approval");
    await until("it is private", () => n.private);
    await v.sees("2 machines joined while the network was open");
    for (const x of came) assert((await v.eval("document.querySelector('.ticks .notice').innerText")).includes(x.address));
    await look(v, "console-came-in");
    await v.click("Close this notice");
    await v.lacks("joined while the network was open");
    await m.close();
  });

  side("console: an open network says who was turned away, and approves one by its address", async () => {
    const m = await startMock({}), v = await visit(m, "/console/"), n = m.state.networks.find(x => x.name === "cameras"), minute = 60000;
    const notice = () => v.eval("document.querySelector('.notice.bad')?.innerText || ''");
    await signIn(v, "admin");
    await v.to(`/console/hosted/${n.id}`);
    await v.sees("Members");
    assert.equal(await notice(), "");
    await v.click("Add machine");
    await v.lacks("Approve by address");
    Object.assign(n, { turnedAway: 1744, lastTurnedAway: Date.now() - 3 * minute - 5000, fullShares: 1 });
    await v.sees("1744 machines turned away, the last one 3 min ago.");
    assert((await notice()).includes("1 internet address has reached the limit for an open network. More machines from there are turned away."));
    // Its address lets one in, also here, now that asking does not.
    await v.sees("Approve by address");
    await look(v, "console-crowd");
    // What it names is on the other page, and is open when somebody comes from here.
    await v.eval("document.querySelector('.notice.bad a').click()");
    await v.sees("Require approval");
    assert.equal(await v.path(), `/console/hosted/${n.id}/settings`);
    await v.people();
    n.turnedAway = 1; n.fullShares = 0;
    await v.sees("1 machine turned away, the last one 3 min ago.");
    await v.sees("There is room again.");
    n.turnedAway = 0; n.fullShares = 2;
    await v.sees("2 internet addresses have reached the limit");
    await v.lacks("turned away, the last one");
    // A day later nobody has to look any more.
    Object.assign(n, { turnedAway: 9, lastTurnedAway: Date.now() - 25 * 60 * minute, fullShares: 0 });
    await until("nothing to say", async () => (await notice()) === "");
    n.lastTurnedAway = Date.now(); n.private = true;
    await v.sees("No pending machines");
    assert.equal(await notice(), "");
    await m.close();
  });

  side("console: how the members reach each other", async () => {
    const m = await startMock({}), n = m.state.networks[0], v = await visit(m, "/console/");
    const [a, b, c] = n.members, part = 'document.getElementById("links").closest("section")', rows = () => v.eval(`[...${part}.querySelectorAll("tbody tr")].map(r => r.innerText)`);
    const say = (path, reason, latency, asked = 0, lost = 0) => ({ path, reason, latency, asked, lost }), pair = (x, y, path, ...says) => ({ members: [x.address, y.address], names: [x.name || x.address, y.name || y.address], path, says });
    n.links = { direct: 1, relayed: 1, unconnected: 1, mixed: 1, telling: 3, silent: 2, unnamed: 9, pairs: [
      pair(a, n.members[5], "NONE", say("NONE", "it does not answer.", null), null), pair(a, n.members[8], "MIXED", say("DIRECT", "", 4.2, 12, 0), say("RELAYED", "A firewall stops UDP.", null)),
      pair(b, c, "RELAYED", say("RELAYED", "Both routers change ports.", 48.5), say("RELAYED", "Both routers change ports.", null)), pair(a, b, "DIRECT", say("DIRECT", "", 23.4, 64, 2), say("DIRECT", "", 24.1, 60, 7))] };
    await signIn(v, "admin");
    await v.click("office");
    await v.sees("Members");
    assert.equal(await v.eval('document.getElementById("links") === null'), true);
    await v.settings("Connection reports");
    await v.sees("Off");
    await v.click("Collect connection reports");
    await until("it is saved", () => n.askLinks);
    await v.sees("On");
    await v.people();
    await v.sees("4 pairs: 1 direct · 1 relayed · 1 not connected · 1 conflicting");
    await v.sees("3 of 4 not direct");
    const said = await rows();
    assert.equal(said.length, 4);
    assert.match(said[0], /Not connected[^]*Reported by nas only\./);
    // Names of other machines stay text, and each end has its own say.
    assert.match(said[1], /<img src=x[^]*Conflicting reports[^]*nas: direct[^]*onerror=alert\(1\)>: relayed\. A firewall/);
    assert.match(said[2], /Relayed[^]*Both routers change ports\.[^]*49 ms[^]*Unknown/);
    assert.equal(said[2].split("Both routers").length, 2);
    assert.match(said[3], /Direct[^]*23 ms to 24 ms[^]*9 of 124/);
    assert.deepEqual(await v.eval(`[...${part}.querySelectorAll("tbody .state")].map(e => e.className)`), ["state out", "state off", "state off", "state wait", "state wait", "state off", "state good", "state wait"]);
    await v.sees("No reports from 2 online members.");
    await v.sees("9 connections are not listed");
    await look(v, "console-links");
    m.state.down = true;
    await until("nothing is known any more", async () => (await rows())[3].includes("Unknown"));
    m.state.down = false;
    await v.settings();
    await v.click("Collect connection reports");
    await until("it is saved", () => !n.askLinks);
    await v.people();
    await until("it is off", async () => await v.eval('document.getElementById("links") === null'));
    await m.close();
    // In a large network those with a trouble come first, and one can look for a machine.
    const g = await startMock({ members: 500 }), w = await visit(g, "/console/");
    g.state.networks[0].askLinks = true;
    await signIn(w, "viewer");
    await w.click("office");
    await w.sees("Show all");
    await w.click(await w.eval(`document.querySelector("[id^=to-links-]").innerText`));
    assert.equal(await w.eval("document.activeElement.id"), "links");
    const count = () => w.eval(`${part}.querySelectorAll("tbody tr").length`);
    assert.equal(await count(), 25);
    assert.equal(await w.eval(`${part}.querySelector("tbody .state").innerText`), "Conflicting reports");
    await w.type("Search connections", "machine 77");
    await until("only its own are left", async () => { const k = await count(); return k > 0 && k < 25; });
    await look(w, "console-links-many");
    await g.close();
  });

  side("console: a network that turned on approval by itself says so, shows who joined, and opens again when somebody has looked", async () => {
    const m = await startMock({}), v = await visit(m, "/console/"), n = m.state.networks.find(x => x.name === "cameras"), minute = 60000;
    const notice = () => v.eval("document.querySelector('.notice.bad')?.innerText || ''");
    await signIn(v, "admin");
    await v.click("office");
    await v.settings("Access");
    await v.sees("Require approval");
    await v.lacks("Require approval if it fills up quickly");
    await v.to(`/console/hosted/${n.id}/settings`);
    await v.sees("cameras");
    await v.settings("Access");
    await v.sees("stays on until you open the network again.");
    assert.equal(await v.eval(`${field(`rush-${n.id}`)}.checked`), false);
    await v.click("Require approval if it fills up quickly");
    await until("it is on", () => n.approvalInRush === true);
    await v.people();
    assert.equal(await notice(), "");
    // They come, and then it holds.
    const nas = m.addMember(n, { authorized: true, name: "nas", ip: n.range.at + 9, creationTime: Date.now() - 9000 * minute });
    const crowd = Array.from({ length: 12 }, (_, i) => m.addMember(n, { authorized: true, stranger: true, on: true, ip: n.range.at + 20 + i, creationTime: Date.now() - (20 - i) * minute }));
    const waits = m.addMember(n, { on: true, creationTime: Date.now() - minute, claimedName: "bens-laptop" });
    n.approvalSince = Date.now() - 3 * minute - 5000; n.revision++;
    m.state.problems = [`Network cameras (${n.id}) filled up quickly and has required approval since then`, "Another problem"];
    await v.sees("Approval turned on automatically 3 min ago.");
    await v.sees("1 pending");
    // The menu counts it, together with the two of the office.
    await v.sees("3 pending");
    await v.sees("Approval required for now");
    await v.sees("Another problem");
    await v.lacks("has required approval since then");
    await look(v, "console-rush");
    // The other page has no such notice, so there the node says it.
    await v.settings();
    await v.sees("has required approval since then");
    await v.sees("Approval required for now");
    await v.people();
    await v.lacks("has required approval since then");
    const shown = () => v.eval("[...document.querySelectorAll('table.people tbody tr .m-id code')].map(e => e.textContent)");
    await v.click("Review new members");
    await v.sees("Joined without approval, newest first.");
    const rows = await shown();
    assert.deepEqual(rows.slice(0, 12), crowd.map(x => x.address).reverse());
    assert(rows.length === 13 && !rows.includes(nas.address));
    await v.click("Show all members");
    await v.lacks("newest first");
    assert((await shown()).includes(nas.address));
    await v.click("Open again");
    await v.sees("1 pending machine joins within a minute");
    assert(n.approvalSince > 0);
    await look(v, "console-rush-over");
    await v.click("Open network");
    await until("it is over", () => n.approvalSince === 0 && !n.members.includes(waits));
    await until("nothing to say", async () => (await notice()) === "");
    await v.sees("Open");
    // The list says it too, and a viewer can look and not end it.
    n.approvalSince = Date.now(); n.revision++;
    await v.to(`/console/hosted`);
    await v.sees("Approval required for now");
    await v.sees("has required approval since then");
    m.state.users.get("admin").role = "viewer";
    const w = await visit(m, "/console/");
    await signIn(w, "viewer");
    await w.to(`/console/hosted/${n.id}`);
    await w.sees("Review new members");
    await w.lacks("Open again");
    await w.settings();
    await w.sees("Approval turns on if the network fills up quickly.");
    await m.close();
  });

  side("console: a route says whether the machine it leads through forwards", async () => {
    const m = await startMock({}), n = m.state.networks[0], v = await visit(m, "/console/");
    const at = i => `10.77.0.${1 + i}`, said = target => v.eval(`[...document.getElementById("routes").closest("li").querySelectorAll("tbody tr")].find(r => r.innerText.includes(${JSON.stringify(target)})).querySelector(".state")?.innerText || ""`);
    n.routes = [{ target: "192.168.7.0/24", via: at(0) }, { target: "192.168.8.0/24", via: at(1) }, { target: "192.168.9.0/24", via: "10.77.3.200" }, { target: "172.20.0.0/16", via: null }];
    n.members[0].forwards = true;
    n.members[1].forwards = false;
    await signIn(v, "admin");
    await v.click("office");
    await v.settings();
    // It is the third one, and stands where it is seen without opening anything.
    n.routes.unshift({ target: "192.168.5.0/24", via: at(0) }, { target: "192.168.6.0/24", via: at(0) }); n.revision++;
    await v.sees("3 more");
    await v.sees("Not forwarding");
    n.routes.splice(0, 2); n.revision++;
    await v.settings("Routes");
    await v.lacks("192.168.5.0/24");
    assert.deepEqual([await said("192.168.7."), await said("192.168.8."), await said("192.168.9."), await said("172.20.")], ["Forwarding", "Not forwarding", "Forwarding unknown", ""]);
    await v.sees("is not forwarding drops this traffic");
    await look(v, "console-routes");
    // Only the one that does not do its job is red.
    assert.deepEqual(await v.eval(`[...document.getElementById("routes").closest("li").querySelectorAll(".state")].map(e => e.className)`), ["state good", "state bad", "state off"]);
    n.members[1].forwards = true;
    await v.lacks("Not forwarding");
    await v.lacks("drops this traffic");
    // What the page got with the routes does not go back to the node with a new one.
    await v.type("Destination", "192.168.10.0/24");
    await v.type("Gateway", at(1));
    await v.click("Add route");
    await until("it is saved", () => n.routes.length === 5);
    m.state.down = true;
    await until("nothing is known any more", async () => (await said("192.168.7.")) === "Unknown");
    await m.close();
  });

  side("console: a key that two machines use is out of range, with both places and what to do", async () => {
    const m = await startMock({}), v = await visit(m, "/console/"), n = m.state.networks[0], nas = n.members[0];
    await signIn(v, "admin");
    await v.click("office");
    await v.sees("camera hall");
    await v.lacks("Duplicate key");
    nas.usedTwice = ["203.0.113.8:9797", ""]; n.revision++;
    await v.sees("Duplicate key");
    await v.unfold("nas");
    await v.sees("One at 203.0.113.8:9797 and one through a heart.");
    await v.sees("the key may be stolen");
    await look(v, "console-key-twice");
    nas.usedTwice = []; n.revision++;
    await v.lacks("Two machines");
    await m.close();
  });

  side("console: another key for a member, for a pending machine and for one that has not joined yet", async () => {
    const m = await startMock({}), v = await visit(m, "/console/"), n = m.state.networks[0], nas = n.members[0], ip = nas.ip, waits = n.members.find(x => !x.authorized && !x.ip && !x.denied), last = Date.now() + 86400000;
    nas.until = last;
    await signIn(v, "admin");
    await v.click("office");
    await v.unfold("nas");
    await v.click("Replace key of nas");
    await v.sees("The old key loses access now.");
    assert((await v.eval(`[...document.querySelectorAll("#replace-${n.id}-${nas.address}-list option")].map(o => o.value)`)).includes(waits.address));
    await look(v, "console-replace-key");
    await v.type("New machine address", nas.address);
    await v.click("Replace key", ".ask");
    await v.sees("A new key has a new address.");
    assert(nas.authorized);
    // Somebody who has a place already is no new machine.
    await v.type("New machine address", n.members[1].address);
    await v.click("Replace key", ".ask");
    await v.sees("That machine is a member with a name");
    await v.type("New machine address", waits.address);
    await v.click("Replace key", ".ask");
    await until("it has the place", () => waits.authorized && waits.name === "nas" && waits.ip === ip && waits.until === last && !nas.authorized && nas.denied && !nas.until);
    await v.sees("Revoked (3)");
    // Escape takes it back, and one that nobody has heard of is expected.
    const next = "zyxwvtsrqpnmkjhg";
    await v.unfold("nas");
    await v.click("Replace key of nas");
    await v.key(...ESCAPE);
    await v.lacks("The old key loses access now");
    await v.click("Replace key of nas");
    await v.type("New machine address", next.toUpperCase());
    await v.click("Replace key", ".ask");
    await until("it is expected", () => n.members.some(x => x.address === next && x.expected && x.ip === ip && x.name === "nas" && x.until === last));
    await v.sees("Not joined yet");
    await m.close();
    const o = await startMock({}), w = await visit(o, "/console/");
    await signIn(w, "viewer");
    await w.click("office");
    await w.unfold("nas");
    await w.sees("Latency");
    await w.lacks("Replace key");
    await o.close();
  });

  /** What the page says for a moment, below everything else. */
  const notes = (v, what) => until(`the page says "${what}"`, async () => (await v.eval("document.getElementById('note').innerText")).includes(what)).catch(async e => { throw new Error(`${e.message}. It shows:\n${await v.text()}`); });
  side("console: backups are made for a public key, downloaded, and restored on a node without networks", async () => {
    const m = await startMock({}), v = await visit(m, "/console/");
    await signIn(v, "admin");
    await v.sees("Backups are off.");
    // Whoever names the key can read the copies, so the page only says how the owner does it.
    await v.sees("docker compose exec node vein backup key age1…");
    assert.equal(await v.eval("[...document.querySelectorAll('input')].some(e => e.id.startsWith('backup-'))"), false);
    assert.equal(await v.eval(`fetch("/api/controller/backup", { method: "POST", headers: { "Content-Type": "application/json", "X-Vein-Console": "1" }, body: '{"key":"age1x"}' }).then(r => r.status)`), 403);
    await look(v, "console-backups-none");
    m.state.backups.key = `age1${"q".repeat(58)}`;
    await v.sees("Location", 20000);
    await v.lacks("docker compose exec node vein backup key");
    await v.click("Change key or turn off");
    await v.sees("docker compose exec node vein backup key off");
    await v.type("Interval in hours", "0");
    await v.click("Save");
    await v.sees("Enter 1 to 8760 hours.");
    await v.type("Interval in hours", "12");
    await v.click("Save");
    await v.sees("None yet");
    assert.deepEqual([m.state.backups.key, m.state.backups.hours], [`age1${"q".repeat(58)}`, 12]);
    await v.click("Back up now");
    await v.click("Download latest");
    await notes(v, "Backup downloaded");
    await v.lacks("Restore backup");
    await look(v, "console-backups");
    await m.close();
    // A node that controls nothing, such as a new one.
    const o = await startMock({}), w = await visit(o, "/console/"), key = `AGE-SECRET-KEY-1${"Q".repeat(58)}`;
    o.state.networks.length = 0; o.state.secret = key;
    await signIn(w, "admin");
    await w.click("Restore backup");
    await w.type("Secret key", key);
    await w.click("Restore backup", "form");
    await w.sees("Choose a backup file.");
    await w.eval(`(() => { const t = new DataTransfer(); t.items.add(new File(["x".repeat(300000)], "vein.age")); document.getElementById("restore-file").files = t.files; })()`);
    await w.click("Restore backup", "form");
    await notes(w, "Restoring controller 0123456789abcdef with 2 networks");
    await notes(w, "It had joined 1 network.");
    assert.equal(o.state.sent, "x".repeat(300000));
    await look(w, "console-restore");
    await o.close();
    // A viewer has none of this.
    const p = await startMock({}), x = await visit(p, "/console/");
    await signIn(x, "viewer");
    await x.sees("office");
    await x.lacks("Backups");
    await p.close();
  });

  side("console: a network can have machines stop that hear nothing", async () => {
    const m = await startMock({}), v = await visit(m, "/console/"), n = m.state.networks[0];
    await signIn(v, "admin");
    await v.click("office");
    await v.settings();
    await v.sees("Members keep access while the controller is unreachable.");
    await v.settings("Offline limit");
    const shown = () => v.eval(`(s => s.selectedOptions[0]?.innerText)(document.getElementById("limit-${n.id}"))`);
    assert.equal(await shown(), "Never");
    await v.eval(`(() => { const s = document.getElementById("limit-${n.id}"); typeInto(s, "168", "change"); })()`);
    await notes(v, "Offline limit set to 7 days");
    assert.equal(n.limitHours, 168);
    assert.equal(await shown(), "7 days");
    await v.sees("Members disconnect after this time");
    await look(v, "console-limit");
    await m.close();
  });

  side("console: members that cannot reach each other can be hidden, and one that may take over gets the whole list", async () => {
    const m = await startMock(), n = m.state.networks[0], at = name => n.members.find(x => x.name === name), rule = "accept tcp from @laptops to @servers dport 443";
    const [ada, nas, yard, printer] = ["laptop of Ada", "nas", "camera yard", "print server"].map(at);
    for (const x of n.members) { x.on = x.authorized; x.groups = x === ada ? ["laptops"] : x === nas || x === printer ? ["servers"] : []; }
    n.groups = ["laptops", "servers"]; n.handoverKey = "k".repeat(52);
    const v = await visit(m, `/console/hosted/${n.id}`), row = what => v.eval(`document.getElementById(${JSON.stringify(what)}).closest("li").innerText`), more = async x => {
      await v.people();
      await v.sees(x.address);
      if (!await v.eval(`document.getElementById("more-${n.id}-${x.address}").getAttribute("aria-expanded") === "true"`)) await v.unfold(`${x.name}`);
    };
    await signIn(v, "admin");
    // Where everybody sees everybody nothing is said about it.
    await more(ada);
    await v.lacks("Sees");
    await v.lacks("Can take over");
    await v.settings();
    assert.match(await row("visibility"), /All members see each other/);
    assert.doesNotMatch(await row("visibility"), /can be hidden/);
    // It is worth a thought once only what a rule allows passes.
    n.rules = [rule, "drop"]; n.revision++;
    await until("it says so", async () => /members that cannot reach each other can be hidden/.test(await row("visibility")));
    assert.doesNotMatch(await row("handover"), /No member can take over/);
    await v.settings("Visibility");
    await v.click("Hide unreachable members");
    await notes(v, "Unreachable members are now hidden");
    assert.equal(n.hides, true);
    await until("the row says it", async () => /Unreachable members are hidden/.test(await row("visibility")));
    await look(v, "console-hide");
    assert.match(await row("handover"), /No member can take over\. None has the whole member list\./);
    // Whom one machine sees, and why.
    await more(ada);
    await v.click("Show");
    await v.sees(`nas · Outbound: ${rule}`);
    await v.sees(`print server · Outbound: ${rule}`);
    await look(v, "console-sees");
    // The button is the same one, so a keyboard or a screen reader stays where it is.
    const button = JSON.stringify(`sees-${n.id}-${ada.address}`), is = () => v.eval(`(b => [document.activeElement === b, b.getAttribute("aria-expanded"), b.getAttribute("aria-label")].join())(document.getElementById(${button}))`);
    assert.equal(await is(), "true,true,Hide machines laptop of Ada sees");
    await more(nas);
    await v.click("Show machines nas sees");
    await v.sees(`laptop of Ada · Inbound: ${rule}`);
    await more(yard);
    await v.sees("None. No rule connects it to another machine");
    // What is open goes with the network, and its number with it.
    const other = "accept icmp from @laptops to @servers", facts = () => v.eval(`document.getElementById(${button}).closest("dd").innerText.replace(/\\s+/g, " ")`);
    n.rules = [other, "drop"]; printer.groups = []; n.revision++;
    await until("the open list is the new one", async () => (await facts()) === `1 machine Hide nas · Outbound: ${other}`);
    n.rules = ["drop from @servers to @laptops", "drop"]; n.revision++;
    await until("nobody is left in it", async () => (await facts()) === "None. No rule connects it to another machine Hide");
    assert(!await v.eval(`document.body.innerText.includes("Outbound: ")`));
    await v.click("Hide machines laptop of Ada sees");
    await until("it is closed, and the keyboard is still in the row", () => v.eval(`!document.getElementById(${button}) && document.activeElement.id === ${JSON.stringify(`more-${n.id}-${ada.address}`)}`));
    n.rules = [rule, "drop"]; printer.groups = ["servers"]; n.revision++;
    // One that may be the controller one day, once it has the list.
    yard.on = false;
    await v.click("Can take over the network");
    await notes(v, "Takeover turned on");
    assert.equal(yard.whole, true);
    await v.sees("Cannot take over yet");
    await until("the settings say that it has yet to come", async () => (await v.settings(), /No member can take over until camera yard has received the whole member list\./.test(await row("handover"))));
    yard.on = true; n.revision++;
    await until("and that it has", async () => !/No member can take over/.test(await row("handover")));
    await v.settings("Handover key");
    await v.sees("Run this on the member that takes over. It needs the whole member list.");
    // Only those who knew somebody are waited for.
    printer.on = false; m.state.peers.delete(printer.address); printer.has = 1; yard.on = false; m.state.peers.delete(yard.address); yard.has = 1; n.revision++;
    await more(ada);
    await v.click("Revoke access for laptop of Ada");
    await v.click("Revoke access", ".ask");
    await v.sees("Access revoked for laptop of Ada, but 1 machine may still connect to it: print server (");
    // Whoever missed that has not missed later ones, since it may not have known those. So the first is said for as long as it is true.
    for (const name of ["first", "second", "third"]) n.revoked.push({ address: `${name}0000000000`.slice(0, 16), name, revision: n.revision, time: Date.now(), knew: [yard.address] });
    n.revision++;
    await v.sees("Access revoked for third, but 1 machine may still connect to it: camera yard (");
    await v.sees("Access revoked for laptop of Ada, but 1 machine may still connect to it: print server (");
    // When the rules hide nobody it says that too.
    n.rules = []; n.revision++;
    await v.settings("Visibility");
    await v.sees("The rules connect all members, so none are hidden.");
    await v.click("Hide unreachable members");
    await notes(v, "All members now see each other");
    assert.equal(n.hides, false);
    // Whoever missed something while they were hidden has still missed it.
    await v.people();
    await v.sees("Access revoked for laptop of Ada, but 1 machine may still connect to it: print server (");
    // A new network that is closed begins with it.
    await v.eval(`location.assign("/console/hosted")`);
    await v.sees("Networks managed by this controller.");
    await v.type("Name", "quiet");
    await v.click("Block");
    await v.sees("Machines see each other only if a rule connects them.");
    await v.click("Create network");
    await until("it is there", () => m.state.networks.some(x => x.name === "quiet"));
    assert.equal(m.state.networks.at(-1).hides, true);
    await m.close();
    // A viewer reads all of it and changes nothing.
    const o = await startMock({}), w = o.state.networks[0], u = await visit(o, `/console/hosted/${w.id}`);
    w.hides = true; w.rules = ["drop"]; w.members[0].whole = true; w.revision++;
    await signIn(u, "viewer");
    await u.unfold(`${w.members[0].name}`);
    await u.sees("Can take over");
    w.members[0].on = false; w.revision++;
    await u.sees("Not yet. It has not received the whole member list");
    await u.lacks("Can take over the network");
    await o.close();
  });

  side("console: what somebody has chosen does not go back for a moment after it is saved, and the last choice counts", async () => {
    const m = await startMock({ quick: true }), v = await visit(m, "/console/"), n = m.state.networks[0];
    await signIn(v, "admin");
    await v.click("office");
    await v.settings("Offline limit", "Connection reports");
    const limit = `limit-${n.id}`, links = `ask-links-${n.id}`, pick = hours => v.eval(`typeInto(${field(limit)}, "${hours}", "change")`), tick = times => v.eval(`for (let i = 0; i < ${times}; i++) ${field(links)}.click()`);
    const says = (what, where = ".settings") => until(`the page says "${what}"`, () => v.eval(`document.querySelector(${JSON.stringify(where)}).innerText.includes(${JSON.stringify(what)})`));
    // Once something is saved, each answer takes longer than the page waits before it asks again. So it asks again before it has heard.
    await v.eval(`(() => {
      const real = window.fetch, wait = ms => new Promise(r => setTimeout(r, ms)); let slow = false; window.saw = { limit: [], links: [] };
      window.fetch = async (path, o) => {
        if ((o?.method ?? "GET") !== "GET") { slow = true; await wait(200); if (o.body.includes('"limitHours":720')) return new Response('{"error":"not that long"}', { status: 400 }); }
        else if (slow && String(path).endsWith("/status")) await wait(400);
        return real(path, o);
      };
      const note = (list, x) => { if (list.at(-1) !== x) list.push(x); };
      window.look = () => { note(saw.limit, ${field(limit)}.value); note(saw.links, ${field(links)}.checked); };
      look(); setInterval(look, 10);
    })()`);
    await pick(168);
    await says("7 days", "#limit + .stack");
    assert.deepEqual(await v.eval("saw.limit"), ["0", "168"]);
    // Three times, before the first is saved.
    await tick(3);
    await until("the node has the last one", () => n.askLinks);
    await says("On", "#reports + .stack");
    assert.equal(n.askLinks, true);
    assert.deepEqual(await v.eval("saw.links"), [false, true]);
    // One that is refused goes back to the one that was saved before it, also when the page has not heard of that yet.
    await v.eval("saw.limit.length = 0; look()");
    await pick(24);
    await until("the node has a day", () => n.limitHours === 24);
    await pick(720);
    await says("Not that long.");
    await says("1 day", "#limit + .stack");
    // It looks every 10 ms, so the last value may not be written down yet.
    await until("it goes back", () => v.eval("saw.limit.length > 3"));
    assert.deepEqual(await v.eval("saw.limit"), ["168", "24", "720", "24"]);
    await m.close();
  });

  side("console: a choice that waits for the one before it is not sent any more once somebody has signed out", async () => {
    const m = await startMock({ quick: true }), v = await visit(m, "/console/"), n = m.state.networks[0];
    await signIn(v, "admin");
    await v.click("office");
    await v.settings("Offline limit");
    await v.eval(`(() => { const real = window.fetch; window.sent = []; window.fetch = async (path, o) => {
      const hours = o?.body?.includes("limitHours") && JSON.parse(o.body).limitHours, r = await real(path, o);
      if (hours) { sent.push(hours); if (hours === 168) { await new Promise(r => { window.release = r; }); window.answered = true; } }
      return r;
    }; })()`);
    for (const hours of [168, 24]) await v.eval(`typeInto(${field(`limit-${n.id}`)}, "${hours}", "change")`);
    await until("the node has the first", () => n.limitHours === 168);
    await v.click("Sign out");
    await v.sees("Signed out");
    await signIn(v, "admin");
    await v.sees("Members disconnect after this time");
    // What is chosen now has nothing to do with the choices of before, whose answer is still on its way.
    await v.settings("Offline limit");
    await v.eval(`typeInto(${field(`limit-${n.id}`)}, "720", "change")`);
    assert.equal(n.limitHours, 168);
    await v.eval("release()");
    await until("the first is answered", () => v.eval("window.answered"));
    await until("the node has what was chosen after signing in again", () => n.limitHours === 720);
    await v.sees("30 days");
    await sleep(500);
    assert.equal(n.limitHours, 720);
    assert.deepEqual(await v.eval("window.sent"), [168, 720]);
    await m.close();
  });

  side("console: groups that are ticked at once are all saved, and only on the network where they were", async () => {
    const m = await startMock({ quick: true }), [one, two] = ["shed", "barn"].map((name, i) => m.addNetwork(name, `10.5${i}.0.0/24`, { groups: ["laptops", "servers"] }));
    const here = m.addMember(one, { name: "laptop", authorized: true, ip: one.range.at + 2, on: true }), there = m.addMember(two, { address: here.address, name: "laptop", authorized: true, ip: two.range.at + 2, on: true });
    const v = await visit(m, "/console/"), box = what => `[...document.querySelectorAll(".tick")].find(x => x.querySelector("label").innerText === "${what}").querySelector("input")`;
    await signIn(v, "admin");
    await v.click("shed");
    await v.unfold("laptop");
    await v.sees("@servers");
    await v.eval(`(() => { const real = window.fetch; window.fetch = async (path, o) => { if (o?.method === "POST") await window.held; return real(path, o); }; })()`);
    await v.eval(`${box("@laptops")}.click(); ${box("@servers")}.click()`);
    await until("both groups", () => here.groups?.length === 2);
    assert.deepEqual([here.groups, there.groups ?? []], [["laptops", "servers"], []]);
    // While it is being saved for one network, the other one shows what it has itself.
    await v.eval(`window.held = new Promise(r => { window.release = r; }); ${box("Bridge")}.click()`);
    assert.equal(await v.eval(`${box("Bridge")}.checked`), true);
    await v.to(`/console/hosted/${two.id}`);
    await until("the other network", () => v.eval(`document.querySelector("h1").innerText.includes("barn")`));
    await v.unfold("laptop");
    await v.sees("@servers");
    assert.equal(await v.eval(`${box("Bridge")}.checked`), false);
    assert.equal(here.activeBridge, false);
    await v.eval("release()");
    await until("a bridge on the first", () => here.activeBridge);
    assert(!there.activeBridge);
    await m.close();
  });

  side("console: what somebody types about a machine stays on the network where they typed it", async () => {
    const m = await startMock({ quick: true }), [one, two] = ["shed", "barn"].map((name, i) => m.addNetwork(name, `10.5${i}.0.0/24`));
    const here = m.addMember(one, { name: "laptop", authorized: true, ip: one.range.at + 2, on: true }), there = m.addMember(two, { address: here.address, name: "laptop", authorized: true, ip: two.range.at + 2, on: true });
    const v = await visit(m, "/console/"), note = what => v.eval(`(id => document.getElementById(id)${what})([...document.querySelectorAll("label")].find(x => x.innerText === "Note (optional)")?.htmlFor)`);
    const more = async net => { await v.to(`/console/hosted/${net.id}`); await until(net.name, () => v.eval(`document.querySelector("h1")?.innerText.includes("${net.name}")`)); const shown = await until("its row", () => v.eval(`document.querySelector(".people .act button")?.ariaExpanded`)); if (shown === "false") await v.unfold("laptop"); await v.sees("Note (optional)"); };
    await signIn(v, "admin");
    await v.sees("shed");
    await more(one);
    await v.type("Note (optional)", "only in the shed");
    await more(two);
    assert.equal(await note(".value"), "");
    await v.type("Note (optional)", "only in the barn");
    await v.click("Save note");
    await until("the note", () => there.description === "only in the barn");
    assert.equal(here.description, "");
    await more(one);
    assert.equal(await note(".value"), "only in the shed", "it is still there");
    await m.close();
  });

  side("console: a controller that another one has overtaken says what differs, and goes on with either", async () => {
    const m = await startMock({}), v = await visit(m, "/console/"), n = m.state.networks[0];
    n.rival = { revision: 9e12, signed: Date.now() - 3600000, known: true, changes: ["Approved <b>carol</b> (10.77.0.3)"] }; n.backedUpAt = Date.now() - 86400000;
    await signIn(v, "admin");
    await v.click("office");
    await v.sees("and has newer changes.");
    await v.sees("Approved <b>carol</b> (10.77.0.3)");
    await v.sees("Last change: 1 h ago");
    await v.lacks("Restored from a backup");
    await v.lacks("[object");
    await look(v, "console-rival");
    // Who comes to change a setting has to hear why that is not possible.
    await v.settings();
    await v.sees("Editing is locked until an admin resolves this");
    await look(v, "console-rival-settings");
    await v.eval("document.querySelector('p.notice a').click()");
    await v.sees("Last change: 1 h ago");
    await v.click("Use other version");
    await v.sees("Use the version of the other controller?");
    await v.click("Use other version", ".ask");
    await notes(v, "Other version in use");
    assert.equal(n.wentOn, "theirs");
    await v.sees("Restored from a backup made");
    await v.lacks("[object");
    await m.close();
  });

  side("console: a network says what happens when its controller is lost, how to set a handover key, and shows who has not switched", async () => {
    const m = await startMock({}), v = await visit(m, "/console/"), n = m.state.networks[0];
    await signIn(v, "admin");
    await v.click("office");
    await v.settings();
    await v.sees("Not set");
    await v.sees("all machines have to join a new network");
    assert.deepEqual(await v.eval("[...document.querySelectorAll('.settings .state')].map(e => e.className)"), ["state bad"], "all else is well, so nothing else is red");
    await v.settings("Handover key");
    await look(v, "console-no-handover-key");
    // Whoever has that key can take the network for good, so the page only says how the owner names it.
    await v.sees("vein handover init");
    await v.sees(`docker compose exec node vein net handover ${n.id} vein-key1/…`);
    await v.sees(`sudo vein net handover ${n.id} vein-key1/…`);
    assert.equal(await v.eval("[...document.querySelectorAll('input, textarea')].some(e => e.id.startsWith('heir-'))"), false);
    assert.equal(await v.eval(`fetch("/api/controller/network/${n.id}/handover", { method: "POST", headers: { "Content-Type": "application/json" }, body: '{"key":"vein-key1/${"k".repeat(154)}/"}' }).then(r => r.status)`), 403);
    n.handoverKey = "k".repeat(52); n.revision++;
    await v.sees(`vein net take ${n.id}`);
    await v.sees("k".repeat(52));
    await v.lacks("Not set");
    await v.lacks("vein net handover");
    await v.lacks("Handed over");
    // This controller has taken it over, and one member is off.
    n.handovers = 1; n.members[0].notFollowed = true; n.revision++;
    await v.sees("Handed over once");
    await v.people();
    await v.sees("1 member has not switched to this controller yet.");
    await v.sees("Handover pending");
    await look(v, "console-to-follow");
    // And another one went the other way. The page asks for that when it starts.
    m.state.handed = [{ id: "0123456789abcdefgh00", name: "attic", controller: "zyxwvtsrqpnmkjhg" }];
    const fresh = await visit(m, "/console/");
    await signIn(fresh, "admin");
    await fresh.sees("Managed by another controller now.");
    await fresh.sees("zyxwvtsrqpnmkjhg");
    await look(fresh, "console-handed-over");
    await m.close();
    // A viewer reads it.
    const o = await startMock({}), w = await visit(o, "/console/");
    await signIn(w, "viewer");
    await w.click("office");
    await w.settings();
    await w.sees("Not set");
    await w.sees("An administrator of the controller can create a key.");
    await w.lacks("vein net handover");
    await o.close();
  });

  side("console: an open network says when inactive machines are removed, and a private one does not", async () => {
    const m = await startMock({}), v = await visit(m, "/console/"), n = m.state.networks.find(x => x.name === "cameras"), guest = n.members[0];
    await signIn(v, "admin");
    await v.click("office");
    await v.settings("Access");
    await v.sees("Require approval");
    await v.lacks("Remove inactive machines");
    await v.to(`/console/hosted/${n.id}/settings`);
    await v.sees("cameras");
    await v.settings("Access");
    await v.sees("Remove inactive machines");
    const pick = `document.getElementById("stay-${n.id}")`, choose = x => v.eval(`(e => { typeInto(e, "${x}", "change"); })(${pick})`);
    assert.deepEqual(await v.eval(`[...${pick}.options].map(o => o.textContent)`), ["After 1 day", "After 7 days", "After 30 days", "After 90 days", "After 365 days", "Never"]);
    assert.equal(await v.eval(`${pick}.value`), "720");
    await look(v, "console-strangers");
    await choose(24);
    await until("a day", () => n.strangerHours === 24);
    // The last one counts, also when they come faster than they are saved.
    m.state.slow = 200;
    for (const x of [168, 8760, 0]) await choose(x);
    m.state.slow = 0;
    await until("for ever", () => n.strangerHours === 0);
    // What somebody has set by hand is among them.
    n.strangerHours = 36; n.revision++;
    await until("36 hours", async () => await v.eval(`${pick}.value`) === "36" && (await v.eval(`${pick}.options[0].textContent`)) === "After 36 hours");
    await v.people();
    await v.unfold(`${guest.address}`);
    await v.sees("Joined while the network was open");
    await m.close();
  });

  side("console: groups, a network that closes, and testing a rule before it is saved", async () => {
    const m = await startMock({}), n = m.addNetwork("shed", "10.55.0.0/24"), box = "Rules, one per line", text = () => v.eval(`${field(`text-${n.id}`)}.value`);
    const [laptop, nas] = ["laptop", "nas"].map((name, i) => m.addMember(n, { name, authorized: true, ip: n.range.at + 2 + i, on: true }));
    const v = await visit(m, "/console/");
    await signIn(v, "admin");
    await v.click("shed");
    await v.settings("Groups");
    for (const name of ["laptops", "servers"]) { await v.type("New group", name); await v.click("Add group"); await until(name, () => n.groups?.includes(name)); }
    await v.people();
    await v.unfold("laptop");
    await v.click("@laptops");
    await until("a laptop", () => laptop.groups?.includes("laptops"));
    await v.unfold("laptop");
    await v.unfold("nas");
    await v.click("@servers");
    await until("a server", () => nas.groups?.includes("servers"));
    await v.unfold("nas");
    await v.settings("Rules");
    // The choice writes the last line, and nothing is saved by it.
    await v.click("Block");
    assert.deepEqual([await text(), n.rules], ["drop", []]);
    await v.type(box, "# ssh\n\naccept tcp from @laptops to @servers dport 22\ndrop");
    const attempt = async (from, to, port) => { await v.type("From", from); await v.type("To", to); await v.type("Port", port); await v.click("Run test"); };
    await v.sees("Includes unsaved changes.");
    await attempt("laptop", "nas", "22");
    await v.sees("Line 3: accept tcp from @laptops to @servers dport 22");
    await look(v, "console-groups");
    await attempt("nas", "laptop", "22");
    await v.sees("Line 4: drop");
    await v.lacks("Line 3:");
    await attempt("nobody", "laptop", "22");
    await v.sees("No member with this name or address.");
    assert.deepEqual(n.rules, []);
    await v.click("Save rules");
    await until("the rules", () => n.rules.length === 2);
    await v.sees("1 rule · Unmatched traffic blocked");
    // The first line that fits everything counts, and what comes after it does nothing.
    const { rules } = n;
    for (const [now, says] of [[["drop udp", "accept", "drop"], "1 rule · Unmatched traffic allowed"], [["drop"], "All traffic blocked"], [[], "All traffic allowed"], [["accept"], "All traffic allowed"], [["accept tcp dport 443"], "All traffic allowed"], [["accept tcp dport 443", "drop udp", "drop"], "2 rules · Unmatched traffic blocked"]]) {
      n.rules = now; n.revision++;
      await until(says, async () => (await v.eval("document.getElementById('rules').nextElementSibling.innerText")).trim() === says);
    }
    n.rules = rules; n.revision++;
    await v.sees("1 rule · Unmatched traffic blocked");
    // Another name goes into the rules too. One that a rule names stays.
    await v.click("@servers, edit name of group servers");
    await v.type("Name of group servers", "machines");
    await v.key(...ENTER);
    await until("the name", () => n.rules[0].includes("@machines") && nas.groups[0] === "machines");
    await v.click("Remove group machines");
    await v.sees("1 machine leaves the group and stays on the network.");
    await v.click("Remove group");
    await v.sees("A rule uses this group");
    await v.click("Allow");
    assert.equal(await text(), "accept tcp from @laptops to @machines dport 22");
    // Without the last line the answer has to pass by itself.
    await v.type(box, "drop tcp sport 22");
    await attempt("laptop", "nas", "22");
    await v.sees("Allowed · Reply blocked");
    await v.click("Networks");
    await v.type("Name", "vault");
    await v.click("Block");
    await v.click("Create network");
    await until("the closed network", () => m.state.networks.some(x => x.name === "vault" && x.rules.length === 1 && x.rules[0] === "drop"));
    await m.close();
  });

  side("console: a change that a member is too old for names it first, and is made only when somebody insists", async () => {
    const m = await startMock({}), n = m.addNetwork("shed", "10.55.0.0/24"), box = "Rules, one per line";
    m.addMember(n, { name: "old nas", authorized: true, ip: n.range.at + 2, on: true, old: true });
    const v = await visit(m, "/console/");
    await signIn(v, "admin");
    await v.click("shed");
    await v.settings("Rules");
    await v.type(box, "drop tcp dport 22");
    await v.click("Save rules");
    await v.sees("old nas is too old for rules and would lose the network. Update Vein there first.");
    assert.deepEqual([n.rules, await v.eval("document.activeElement.textContent")], [[], "Cancel"]);
    await look(v, "console-left-behind");
    await v.click("Cancel");
    await v.lacks("would lose the network");
    // What was typed is still there. Another change than the one that was agreed to is asked about anew.
    assert.equal(await v.eval(`${field(`text-${n.id}`)}.value`), "drop tcp dport 22");
    await v.click("Save rules");
    await v.sees("would lose the network");
    await v.click("Continue anyway");
    await until("the rules", () => n.rules.length === 1);
    await v.lacks("would lose the network");
    await v.people();
    await v.sees("Update required");
    n.rules = []; n.revision++;
    await v.lacks("Update required");
    await v.settings();
    await v.type(box, "drop tcp dport 22");
    await v.click("Save rules");
    await v.sees("would lose the network");
    assert.deepEqual(n.rules, []);
    await m.close();
  });

  side("console: what another user saves meanwhile is shown, and not replaced without a question", async () => {
    const m = await startMock({}), n = m.state.networks[0], nas = n.members[0], v = await visit(m, "/console/"), change = f => { f(); n.revision++; };
    await signIn(v, "admin");
    await v.click("office");
    await v.settings("Rules", "Name", "DNS", "Routes");
    await v.type("Rules, one per line", "accept tcp dport 443");
    change(() => { n.rules = ["drop tcp dport 22", "drop udp dport 53"]; });
    await v.sees("Changed by another user.");
    await v.sees("drop udp dport 53");
    await look(v, "console-meanwhile");
    await v.click("Save rules");
    await v.sees("Choose which version to keep.");
    assert.deepEqual(n.rules, ["drop tcp dport 22", "drop udp dport 53"]);
    await v.click("Use theirs");
    await v.lacks("Changed by another user");
    assert.equal(await v.eval(`${field(`text-${n.id}`)}.value`), "drop tcp dport 22\ndrop udp dport 53");
    // Right before the save, when the page cannot know of it yet.
    await v.type("Rules, one per line", "accept tcp dport 443");
    n.rules = ["drop tcp dport 25"];
    await v.click("Save rules");
    await v.sees("Choose which version to keep.");
    assert.deepEqual(n.rules, ["drop tcp dport 25"]);
    await v.click("Keep mine");
    await until("the rules", () => n.rules[0] === "accept tcp dport 443");
    await v.lacks("Changed by another user");
    // The same for the other forms. What is not changed in a form is not sent.
    await v.type("Description (optional)", "mine");
    change(() => { n.description = "theirs"; n.mtu = 1400; });
    await v.sees("theirs");
    await v.click("Keep mine");
    await until("the description", () => n.description === "mine");
    assert.equal(n.mtu, 1400);
    await v.type("Domain", "mine.example");
    await v.type("DNS servers (optional)", "10.77.0.2");
    change(() => { n.dns = { domain: "theirs.example", servers: ["10.77.0.3"] }; });
    await v.sees("theirs.example");
    await v.click("Use theirs");
    assert.equal(await v.eval(`${field(`domain-${n.id}`)}.value`), "theirs.example");
    // A route is added to those that are there now.
    await v.type("Destination", "192.168.60.0/24");
    n.routes = [{ target: "192.168.50.0/24", via: "10.77.0.2" }];
    await v.key(...ENTER);
    await until("both routes", () => n.routes.map(r => r.target).join() === "192.168.50.0/24,192.168.60.0/24");
    n.routes.push({ target: "192.168.70.0/24", via: null });
    await v.click("Remove route to 192.168.50.0/24");
    await until("only that one is gone", () => n.routes.map(r => r.target).join() === "192.168.60.0/24,192.168.70.0/24");
    // A name where it stands, and a note.
    await v.people();
    await v.click("nas, edit name");
    await v.send("Input.insertText", { text: "mine" });
    change(() => { nas.name = "theirs"; });
    await v.sees("Changed by another user to “theirs”.");
    await look(v, "console-meanwhile-name");
    await v.key(...ENTER);
    await v.sees("Your edit is not saved.");
    assert.equal(nas.name, "theirs");
    await v.click("Keep mine");
    await until("the name", () => nas.name === "mine");
    await v.click("mine, edit name");
    await v.send("Input.insertText", { text: "other" });
    nas.name = "third";
    await v.key(...ENTER);
    await v.click("Use theirs");
    await v.sees("third");
    assert.equal(nas.name, "third");
    await v.unfold("third");
    await v.type("Note (optional)", "mine");
    nas.description = "theirs";
    await v.click("Save note");
    await v.sees("Choose which version to keep.");
    await v.click("Use theirs");
    assert.equal(nas.description, "theirs");
    await v.click("Name");
    await m.close();
  });

  side("console: what was typed is not lost without a word", async () => {
    const m = await startMock({}), n = m.state.networks[0], nas = n.members[0], v = await visit(m, "/console/");
    await signIn(v, "admin");
    await v.click("office");
    await v.settings("Rules");
    await v.type("Rules, one per line", "drop tcp dport 23");
    v.stay = true;
    await v.eval("location.reload()");
    await until("the browser asks", () => v.asked === 1);
    assert.equal(await v.eval(`${field(`text-${n.id}`)}.value`), "drop tcp dport 23");
    v.stay = false;
    await v.click("Sign out");
    await v.sees("Unsaved changes will be lost:");
    await look(v, "console-sign-out");
    await v.click("Cancel");
    assert.equal(m.state.sessions.size, 1);
    // The Back button leaves a field without a word.
    await v.people();
    await v.click("nas, edit name");
    await v.send("Input.insertText", { text: "storage" });
    await v.eval("history.back()");
    await v.sees("Offline limit");
    await until("the name is saved", () => nas.name === "storage");
    await v.click("Networks");
    await v.click("office");
    await v.click("storage, edit name");
    await v.send("Input.insertText", { text: "x".repeat(64) });
    await v.eval("history.back()");
    await v.sees("Networks managed by this controller.");
    await until("it says that it is not", async () => /^Action failed\. A name has 1 to 63 bytes/.test(await v.eval("document.getElementById('note').innerText")));
    await v.click("office");
    await v.sees("A name has 1 to 63 bytes");
    assert.equal(await v.eval(`${field(`name-${n.id}-${nas.address}`)}.value.length`), 64, "it is still there, with what is wrong");
    await v.type("Name", "in the attic");
    await v.settings();
    await until("that one is saved", () => nas.name === "in the attic");
    // Somebody makes a viewer of this admin, who then clicks.
    const at = await v.spot("Save rules");
    m.state.users.get("admin").role = "viewer";
    await sleep(600);
    // Once: the button is gone when the answer comes.
    await v.press(at);
    await v.sees("Role changed to viewer.");
    await v.sees("drop tcp dport 23");
    await v.sees("Rules, office");
    await v.lacks("Save rules");
    assert.deepEqual(n.rules, []);
    await look(v, "console-demoted");
    await v.eval("navigator.clipboard.writeText = async text => { window.copied = text; }");
    await v.click("Copy text of Rules, office");
    assert.equal(await v.eval("window.copied"), "drop tcp dport 23");
    await v.click("Close this notice");
    await v.lacks("Role changed to viewer.");
    const asked = v.asked;
    await v.eval("location.reload()");
    await isUser(v, "admin");
    assert.equal(v.asked, asked, "nothing is unsaved, so the browser asks nothing");
    await v.click("Sign out");
    await v.sees("Signed out");
    await m.close();
  });

  side("console: long words, several lines, and names that nobody can see", async () => {
    const m = await startMock({}), n = m.state.networks[0], v = await visit(m, "/console/");
    const long = `https://example.com/${"a".repeat(480)}`;
    n.description = long;
    Object.assign(n.members[0], { name: "W".repeat(63), description: long });
    Object.assign(n.members[1], { name: "\u3164" });
    Object.assign(n.members.find(x => x.name === "stolen laptop"), { name: "M".repeat(63), description: long });
    const blank = m.addNetwork("\u200b \u3164", "10.91.0.0/24");
    await signIn(v, "admin");
    await v.click(blank.id);
    await until("its page, with the ID for a name", async () => await v.eval("document.querySelector('h1').innerText") === blank.id);
    await v.settings();
    await v.click("Delete… network");
    await v.type("Network ID", "");
    await v.click("Delete network");
    await v.sees("Enter the ID of this network.");
    await v.type("Network ID", blank.id);
    await v.click("Delete network");
    await until("it is deleted", () => !m.state.networks.includes(blank));
    await v.click("office");
    await v.unfold(`${"W".repeat(63)}`);
    await v.click("Revoked (2)");
    await v.click(`Remove ${"M".repeat(63)}`);
    assert(await v.eval(`${field(`more-${n.id}-${n.members[1].address}`)}.getAttribute("aria-label") === "Edit ${n.members[1].address}"`));
    const narrow = async () => {
      for (const width of [1200, 1000, 700, 390, 375, 320]) {
        await v.send("Emulation.setDeviceMetricsOverride", { width, height: 900, deviceScaleFactor: 1, mobile: false });
        await sleep(100);
        assert.deepEqual(await v.eval(AUDIT), [], `${await v.path()}, ${width} wide`);
      }
    };
    await narrow();
    await look(v, "console-long");
    n.routes = [{ target: "192.168.50.0/24", via: "10.77.0.1" }]; n.groups = ["g".repeat(32)]; n.handoverKey = "k".repeat(52); n.revision++;
    await v.settings();
    await v.sees("k".repeat(52));
    // Closed, and then with everything open.
    await narrow();
    await v.settings("Name", "Access", "Groups", "Routes", "DNS", "IPv4 range", "Broadcast and MTU", "Connection reports", "Offline limit", "Handover key", "Activity", "Rules");
    await v.type("Rules, one per line", "accept tcp");
    n.rules = [`drop ${"tcp ".repeat(200).trim()}`]; n.revision++;
    await v.sees("Changed by another user");
    await narrow();
    await look(v, "console-long-settings");
    await v.click("Use theirs");
    // Lines stay lines: in what is shown, in the field, and in what is saved.
    await v.type("Description (optional)", "first line\nsecond line");
    await v.click("Save");
    await until("two lines", () => n.description === "first line\nsecond line");
    await until("they are shown", async () => (await v.eval("document.querySelector('.settings .lines').innerText")) === "first line\nsecond line");
    assert.equal(await v.eval(`${field(`about-${n.id}`)}.value`), "first line\nsecond line");
    await v.people();
    await until("they are shown there too", async () => (await v.eval("document.querySelector('.head .lines').innerText")) === "first line\nsecond line");
    await v.click("All networks");
    await v.sees("Create network");
    assert(!(await v.text()).includes("\ufffd"));
    await m.close();
  });

  side("the page of one's own in the docs works when it is copied as it is", async () => {
    const text = readFileSync(join(import.meta.dirname, "../../site/src/content/docs/docs/network/own-page.md"), "utf8"), part = text.slice(text.indexOf("## Your own page"));
    const block = kind => new RegExp("```" + kind + "\n([^]*?)```").exec(part)[1], dir = mkdtempSync(join(tmpdir(), "vein-own-"));
    try {
      writeFileSync(join(dir, "index.html"), block("html"));
      writeFileSync(join(dir, "app.js"), block("js"));
      const own = await startMock({ ui: dir });
      for (const path of ["/", "/some/place"]) {
        const u = await visit(own, path);
        await u.sees("Sign in");
        await signIn(u, "viewer");
        await until("the networks", async () => (await u.eval("document.body.innerText")).includes("office: 12 members, 2 pending"));
        assert.equal(await u.path(), path);
      }
      await own.close();
    } finally { rmSync(dir, { recursive: true }); }
  });

  side("the example of a UI of one's own", async () => {
    const own = await startMock({ quick: true, ui: join(import.meta.dirname, "../../example") }), n = own.state.networks[0];
    const u = await visit(own, "/");
    await u.sees("Sign in");
    assert.equal(await u.path(), "/console/login?to=%2F");
    await signIn(u, "admin");
    const text = what => until(what, async () => (await u.eval("document.body.innerText")).includes(what));
    await text("office");
    assert.equal(await u.path(), "/");
    await u.click("office");
    const wait = n.members.find(m => !m.authorized && !m.denied && !m.ip);
    await text(wait.address);
    await look(u, "example");
    await u.click(`Approve ${wait.address}`);
    await until("it is in", () => wait.authorized);
    await u.click("Revoke access for laptop of Ada");
    await until("it is revoked", () => !n.members.find(m => m.name === "laptop of Ada").authorized);
    await text("<img src=x onerror=alert(1)>");
    assert.equal(await u.eval("document.images.length"), 0);
    // One click for each, also when it was meant as two. The next row has moved up by then.
    n.members.push({ ...wait, address: own.state.word(16), authorized: false, ip: 0, name: "one" }, { ...wait, address: own.state.word(16), authorized: false, ip: 0, name: "two" });
    await text("two");
    await u.twice("Approve one");
    await until("it is in", () => n.members.find(m => m.name === "one").authorized);
    assert.equal(n.members.find(m => m.name === "two").authorized, false);
    // Its message goes when what it says is over.
    own.state.down = true;
    await text("is not responding");
    own.state.down = false;
    await until("the message goes", async () => await u.eval("document.getElementById('message').textContent") === "");
    own.state.sessions.clear();
    await u.sees("Sign in", 15000);
    assert.equal(await u.path(), `/console/login?to=${encodeURIComponent(`/#${n.id}`)}`);
    await signIn(u, "viewer");
    await until("it is back at the same network", async () => await u.path() === `/#${n.id}`);
    await u.click("Revoke access for nas");
    await text("viewers cannot make changes");
    // A link to a place in it, for somebody who has to log in first.
    for (const place of [`/#${n.id}`, "/networks/x?tab=members#y"]) {
      const v = await visit(own, place);
      await v.sees("Sign in");
      await signIn(v, "viewer");
      await until(`back at ${place}`, async () => await v.path() === place);
    }
    await own.close();
  });

  return all;
}

/** This one measures how long the page is busy, so nothing else may run beside it. */
export async function crowdTest(given) {
  const { look, test, until, sleep, visit, signIn, field, done } = kitFor(given);
  await test("console: a thousand members, and only what is new is drawn", async () => {
    const big = await startMock({ members: 1000 }), n = big.state.networks[0];
    const v = await visit(big, "/console/");
    await signIn(v, "admin");
    await v.click("office");
    await v.sees("Showing the first 200 of 1000");
    // Somebody is about to press a button in a row that moves to where nobody sees it. It stays until they have gone on.
    const row = n.members[20], one = `more-${n.id}-${row.address}`, was = row.name, held = () => v.eval("document.activeElement.id");
    await v.eval(`document.getElementById("${one}").focus()`);
    row.name = "zz at the end"; n.revision++;
    await v.sees("zz at the end");
    assert.equal(await held(), one, "the button has the focus still");
    await v.eval(`document.getElementById("find-${n.id}").focus()`);
    n.members[21].name = "machine 21 b"; n.revision++;
    await v.lacks("zz at the end");
    row.name = was; n.members[21].name = "machine 21"; n.revision++;
    const count = () => v.eval("new Promise(done => { let n = 0; const o = new MutationObserver(l => { n += l.length; }); o.observe(document.getElementById('app'), { subtree: true, childList: true, attributes: true, characterData: true }); setTimeout(() => { o.disconnect(); done(n); }, 5000); })");
    // How long the page is busy after a key, up to the next picture.
    const key = () => v.eval(`(async () => { const f = ${field(`find-${n.id}`)}, all = []; for (const word of ["m", "ma", "machine 9", "machine 99", "", "x", ""]) { const at = performance.now(); typeInto(f, word); all.push(performance.now() - at); await new Promise(r => requestAnimationFrame(() => setTimeout(r))); } return Math.max(...all); })()`);
    const some = { mutations: await count(), key: await key() };
    await v.click("Show all");
    await until("all of them", () => v.eval("document.querySelectorAll('.people .m-name').length === 1000"));
    // The button is gone, and whoever has pressed it goes on with the first row that is new.
    const goesOn = () => v.eval("document.querySelectorAll('.people .m-name')[200].closest('tr').contains(document.activeElement)");
    await until("the first new row has the focus", goesOn);
    const all = { mutations: await count(), key: await key() };
    await v.send("Performance.enable");
    const busy = async () => (await v.send("Performance.getMetrics")).metrics.find(m => m.name === "TaskDuration").value * 1000;
    const from = await busy();
    await sleep(10000);
    const each = (await busy() - from) / 5;
    console.log(`      200 rows: ${some.mutations} changes in 5 s, a key takes ${some.key.toFixed(0)} ms. 1000 rows: ${all.mutations} changes, a key ${all.key.toFixed(0)} ms, a refresh ${each.toFixed(0)} ms`);
    assert(some.mutations < 60 && all.mutations < 60, "a refresh leaves the table alone");
    assert(some.key < 150 && all.key < 600 && each < 200, "it stays quick");
    await look(v, "console-thousand");
    await v.click("machine 500, edit name");
    await v.send("Input.insertText", { text: "the middle one" });
    await v.key(...ENTER);
    await until("the name", () => n.members[500].name === "the middle one");
    await big.close();
  });
  await test("console: ten thousand members, of whom nobody has to see all", async () => {
    let asked = 0;
    const big = await startMock({ members: 10000 }), n = big.state.networks[0], v = await visit(big, "/console/");
    await signIn(v, "admin");
    await v.click("office");
    await v.sees("Showing the first 200 of 10000");
    // With so many something is always new, and the list is long. So the page takes its time to ask for it, but for what it has changed itself.
    const lists = () => v.requests.filter(r => r.url.endsWith(`/controller/network/${n.id}/member`)).length;
    asked = lists();
    for (let i = 0; i < 6; i++) { n.revision++; await sleep(1000); }
    assert(lists() <= asked + 1, "not every time");
    asked = lists();
    await v.click("machine 100, edit name");
    // It comes first by its name, so it stays among those that are shown.
    await v.send("Input.insertText", { text: "a laptop" });
    await v.key(...ENTER);
    await v.sees("a laptop");
    assert(lists() > asked, "and now at once");
    await v.click("Show 2000");
    await v.sees("Showing the first 2000 of 10000. Search to find others.");
    await until("the first new row has the focus", () => v.eval("document.querySelectorAll('.people .m-name')[200].closest('tr').contains(document.activeElement)"));
    assert.equal(await v.eval("document.querySelectorAll('.people .m-name').length"), 2000);
    await v.eval(`typeInto(${field(`find-${n.id}`)}, "machine 9876")`);
    await v.sees("1 of 10000");
    assert.equal(await v.eval("document.querySelectorAll('.people .m-name').length"), 1);
    // Another range changes the address of each of them. What few there are of comes first, and all can be read before anybody goes on.
    n.dns.servers = [ipText(n.members[3].ip)];
    await v.settings("IPv4 range");
    await v.type("IPv4 range", "10.128.0.0/16");
    await v.click("Preview changes");
    await v.sees("Changes for 10.128.0.0/16");
    assert((await v.eval("document.querySelector('.look tbody tr').innerText")).startsWith("DNS server"), "not behind ten thousand machines");
    const all = n.members.filter(m => m.ip).length + 1, last = n.members[9999], line = `${last.name}: ${ipText(last.ip)} \u2192 ${ipText(ipNumber("10.128.0.0") + last.ip - n.range.at)}`;
    await v.click(`All ${all} changes as text`);
    const text = await until("the text", () => v.eval("document.querySelector('.look pre')?.innerText"));
    assert.equal(text.trim().split("\n").length, all);
    assert(text.includes(line), line);
    await v.click("Show 2000");
    await v.sees(`Showing the first 2000 of ${all}.`);
    assert.equal(await v.eval("document.activeElement.id"), `range-look-${n.id}`, "nothing in these rows takes the focus, so it is at their heading");
    await big.close();
  });
  done();
}
