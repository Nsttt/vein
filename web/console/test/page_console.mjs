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
  const field = id => `document.getElementById(${JSON.stringify(id)})`;
  const done = () => { for (const x of tabs) assert.deepEqual(x.complaints, [], "the browser complains about nothing"); };
  return { ...given, test, visit, signIn, field, done };
}

/** Side by side, since each has a console of its own. Only the steps of the story need each other. */
export async function consoleTests(given) {
  const kit = kitFor(given);
  await Promise.all([story(kit), ...corners(kit)]);
  kit.done();
}

/** One console from the first login on. Each step finds what the one before it left. */
async function story({ look, test, until, sleep, AUDIT, visit, signIn, field }) {
  const mock = await startMock({ quick: true }), { state } = mock;
  const office = () => state.networks.find(n => n.name === "office");
  const member = name => office().members.find(m => m.name === name);
  const names = t => t.eval("[...document.querySelectorAll('.people .m-name')].map(e => e.innerText.split('\\n')[0].trim())");

  const t = await visit(mock, "/console/");
  await test("console: it asks who you are, and says what is wrong", async () => {
    await t.sees("Sign in to the console");
    await look(t, "console-login");
    assert.deepEqual(state.asked, [], "nothing is asked of the node before that");
    await t.click("Sign in");
    await t.sees("Type your name.");
    await signIn(t, "admin", "wrong");
    await t.sees("The name or the password is wrong.");
    assert.equal(await t.eval("document.activeElement.id"), "login-password");
    await look(t, "console-login-wrong");
    state.wait = 2;
    for (let i = 0; i < 4; i++) { await t.key(...ENTER); await t.sees("Sign in"); await until("the answer", () => (state.tries.get("admin")?.wrong || 0) > i + 1); await sleep(50); }
    await t.key(...ENTER);
    await t.sees("There were too many wrong passwords.");
    await t.sees("Wait 2 seconds");
    await look(t, "console-login-wait");
    await t.lacks("Wait");
    await signIn(t, "admin");
    await t.sees("The networks of this controller");
    assert.equal(await t.path(), "/console/hosted");
  });

  await test("console: after a login it goes back only to a place on this site", async () => {
    const places = { "/": "/console/hosted", "/console/users": "/console/users", "/console/#machine": "/console/machine", "//example.com/": "/console/hosted", "/\\example.com": "/console/hosted", "https://example.com/": "/console/hosted", "/%09/example.com": "/console/hosted", "/a/..//example.com/": "", "javascript:alert(1)": "/console/hosted", "/\t/example.com": "/console/hosted", "/console/peers?x=1#account": "/console/peers?x=1#account" };
    for (const [to, there] of Object.entries(places)) {
      const v = await visit(mock, `/console/login?to=${encodeURIComponent(to)}`);
      await v.sees("Sign in to the console");
      await signIn(v, "viewer");
      await until(`to ${to}`, async () => { const at = await v.eval("location.href").catch(() => ""); return at.startsWith(mock.url) && !at.includes("/login"); });
      if (there) { await v.sees("Signed in as viewer"); await until(`${to} leads to ${there}`, async () => await v.path() === there); }
      assert(v.requests.every(r => r.url.startsWith(mock.url)), `${to} leads nowhere else`);
    }
  });

  await test("console: a token for the controller only sees that, and never asks for more", async () => {
    await t.sees("office");
    const nav = await t.eval("[...document.querySelectorAll('nav a')].map(a => a.firstChild.textContent)");
    assert.deepEqual(nav, ["Networks", "Peers", "The controller", "Users", "Your account"]);
    assert(state.asked.length > 0 && state.asked.every(a => /^GET \/(status|peer|controller(\/network.*|\/copy)?)$/.test(a)), state.asked.join());
    await t.to(`/console/arteries`);
    await t.sees("The networks of this controller");
    assert(state.asked.every(a => !/ \/(network|artery)/.test(a)));
    await t.go(`${mock.url}/console/`);
    await t.sees("Everything in the building.");
    await look(t, "console-networks");
    for (const [name, says] of [["Peers", "Machines the controller talks to."], ["The controller", "KEY@HOST:PORT"]]) { await t.click(name); await t.sees(says); await look(t, `console-${name.toLowerCase().replace(" ", "-")}`); }
    await t.click("Networks");
  });

  await test("console: a new network gets a range that no other has, and a clash is said", async () => {
    await t.sees("Make a network");
    const range = await t.eval(`${field("new-range")}.value`);
    assert.match(range, /^10\.\d+\.\d+\.0\/24$/);
    await t.type("Name", "workshop");
    await t.type("IPv4 range", "10.77.2.0/24");
    await t.sees("This range overlaps with that of “office”.");
    await t.type("Description", "Saws and printers");
    await look(t, "console-new");
    await t.type("IPv4 range", "10.77.300.0/24");
    await t.click("Make the network");
    await t.sees("Write the subnet as 10.1.2.0/24");
    await t.type("IPv4 range", "10.77.2.0/24");
    await t.key(...ENTER);
    await t.sees("The range overlaps with that of “office”.");
    await t.sees("Give it this invite.");
    const n = state.networks.at(-1);
    assert.deepEqual([n.name, n.description, n.subnet, n.private], ["workshop", "Saws and printers", "10.77.2.0/24", true]);
    await t.click("All networks");
    await t.sees("Overlaps with another");
    assert.notEqual(await t.eval(`${field("new-range")}.value`), "");
  });

  await test("console: a network shows its details, who waits, and its members", async () => {
    await t.click("office");
    await t.sees("2 machines wait for approval");
    await t.sees("laptop of Ada");
    for (const word of ["Direct", "Through a heart", "Online", "Offline", "Bridge", "In the cellar, second shelf"]) await t.sees(word);
    // What machines say about themselves is marked as that, and is text.
    for (const claim of ["Says it is anna-laptop (macOS, Vein 0.1.0)", "Says it is <img src=x onerror=alert(2)>", "(<b>y</b>, Vein 0.1.0)", "Says it is hall-tablet", "Says it is \ufffdgnp.exe"]) await t.sees(claim);
    await t.lacks("Says it is nas");
    // Where a machine is reached has a column of its own only where the names have enough room.
    await t.send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    await t.sees("198.51.100.1:40000");
    await t.send("Emulation.setDeviceMetricsOverride", { width: 1200, height: 900, deviceScaleFactor: 1, mobile: false });
    assert.match(await t.text(), /Offline, (\d+ (min|h)|1 day|\d+ days) ago/);
    assert.equal(await t.eval("[...document.images].filter(i => !i.src.endsWith('/mark.svg')).length"), 0, "a name is text");
    await look(t, "console-network");
    for (const width of [560, 700, 840, 1000]) {
      await t.send("Emulation.setDeviceMetricsOverride", { width, height: 900, deviceScaleFactor: 1, mobile: false });
      await sleep(100);
      assert.deepEqual(await t.eval(AUDIT), [], `${width} wide`);
    }
    await t.send("Emulation.setDeviceMetricsOverride", { width: 1200, height: 900, deviceScaleFactor: 1, mobile: false });
  });

  await test("console: allow, ignore, and take that back", async () => {
    const [first, second] = office().members.filter(m => !m.authorized && !m.ignored && !m.ip);
    // The name that it says is filled in, and somebody who gave it another one a moment ago is not overruled.
    await t.click(`Allow ${second.address}`);
    await t.sees("One machine waits for approval");
    assert.deepEqual([second.authorized, second.name], [true, second.claimedName]);
    assert.match(await t.eval("document.getElementById('note').innerText"), /It is called <img src=x onerror=alert\(2\)>x+ now\. You can change that below\./);
    Object.assign(second, { authorized: false, ip: 0, name: "" }); state.networks[0].revision++;
    await t.sees("2 machines wait for approval");
    second.name = "the one of Bo";
    await t.click(`Allow ${second.address}`);
    await t.sees("One machine waits for approval");
    assert.deepEqual([second.authorized, second.name], [true, "the one of Bo"]);
    Object.assign(second, { authorized: false, ip: 0, name: "" }); state.networks[0].revision++;
    await t.sees("2 machines wait for approval");
    await t.click(`Allow ${first.address}`);
    await t.sees("One machine waits for approval");
    assert.deepEqual([first.authorized, first.name], [true, "anna-laptop"]);
    await t.click(`Ignore ${second.address}`);
    await t.sees("Nobody is waiting");
    assert.equal(second.ignored, true);
    await t.lacks("Stop ignoring");
    await t.click("Put out and ignored (3)");
    await t.sees("stolen laptop");
    await look(t, "console-away");
    await t.click(`Stop ignoring ${second.address}`);
    await t.sees("One machine waits for approval");
    await t.click("Let back in stolen laptop");
    await until("it is back", () => member("stolen laptop").authorized);
    await t.click(`Ignore ${second.address}`);
    await until("it is ignored again", () => second.ignored);
    await t.click(`Let in ${second.address}`);
    await until("it is in", () => second.authorized && !second.ignored);
    assert.equal(second.name, second.claimedName);
    await t.click("Put out and ignored (1)");
  });

  await test("console: a name is changed where it stands, by Enter or by leaving it", async () => {
    const nas = member("nas"), print = member("print server");
    await t.click("nas, change the name");
    assert.deepEqual(await t.eval("(e => [e.id, e.value, e.selectionStart, e.selectionEnd])(document.activeElement)"), [`name-${office().id}-${nas.address}`, "nas", 0, 3]);
    await t.send("Input.insertText", { text: "storage" });
    await t.key(...ENTER);
    await until("it is saved", () => nas.name === "storage");
    await until("the focus is on the name again", async () => await t.eval("document.activeElement.id") === `name-${office().id}-${nas.address}-show`);
    await t.click("print server, change the name");
    await t.send("Input.insertText", { text: "printer" });
    await t.key(...TAB);
    await until("leaving saves it", () => print.name === "printer");
    await t.click("printer, change the name");
    await t.send("Input.insertText", { text: "nonsense" });
    await t.key(...ESCAPE);
    await t.lacks("nonsense");
    assert.equal(await t.eval("document.activeElement.id"), `name-${office().id}-${print.address}-show`);
    assert.equal(print.name, "printer");
    // An error stays with its row, also when the person has gone on to another one.
    await t.click("printer, change the name");
    await t.send("Input.insertText", { text: "x".repeat(64) });
    await t.click("storage, change the name");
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
    await t.click("10.77.0.1, change the IPv4 address of storage");
    await t.send("Input.insertText", { text: "10.77.0.2" });
    await t.key(...ENTER);
    await t.sees("That address is outside the subnet, reserved or taken.");
    await t.send("Input.insertText", { text: "10.77.3.9" });
    await t.eval("document.activeElement.select()");
    await t.send("Input.insertText", { text: "10.77.3.9" });
    await t.key(...ENTER);
    await until("it has the address", () => m.ip === office().range.at + 3 * 256 + 9);
    await t.click("More about storage");
    await t.type("Private note", "Moved to the attic");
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
    await t.click("More about storage");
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
    await t.type("Find a member", "ATTIC");
    await t.sees("2 of 15");
    assert.deepEqual((await names(t)).sort(), ["router attic", "storage"]);
    await t.type("Find a member", "nobody");
    await t.sees("No member has that");
    await t.type("Find a member", "");
    await t.eval(`typeInto(${field(`find-${office().id}`)}, "")`);
    await t.click("Address");
    await t.click("Name");
  });

  await test("console: how to add a machine, for each system", async () => {
    const id = office().id, artery = state.arteries[0];
    await t.click("Add a machine");
    const invite = `vein1/${id}/${artery.id}/${artery.seeds[0]}/`;
    await t.sees(invite);
    await t.lacks("sudo vein join");
    await t.click("Without the icon, on a server");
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
    await t.type("Address of the machine", id);
    await t.type("Name for it", "new server");
    await t.click("Let it in");
    await t.sees("This is the ID of a network.");
    await t.type("Address of the machine", ` ${early.toUpperCase()} `);
    await t.key(...ENTER);
    await t.sees("Not here yet");
    assert.equal(office().members.find(m => m.address === early).name, "new server");
    // The steps are pasted into a shell as root.
    const good = state.arteries;
    for (const arteries of [[{ id: good[0].id, seeds: ["$(reboot)@192.0.2.1:1"] }], [{ id: good[0].id, seeds: [`${state.key}@192.0.2.1:9797;reboot`] }], [{ id: "x; reboot", seeds: good[0].seeds }], []]) {
      state.arteries = arteries;
      await t.go("about:blank");
      await t.go(`${mock.url}/console/hosted/${id}`);
      await t.click("Add a machine");
      await t.sees("There is no invite yet");
      assert(!(await t.text()).includes("reboot"));
    }
    await t.click("How to get a heart");
    await t.sees("VEIN_HEART=PUBLIC-ADDRESS:9797");
    await look(t, "console-no-artery");
    // Without an artery the invite names the aorta, if there is one. A broken one is not shown either.
    for (const [aorta, shown] of [["x; reboot", false], [good[0].id, true]]) {
      state.aorta = aorta;
      await t.go("about:blank");
      await t.go(`${mock.url}/console/hosted/${id}`);
      await t.click("Add a machine");
      await t.sees(shown ? `vein1/${id}/aorta/${aorta}/` : "There is no invite yet");
      if (shown) { await t.click("Without the icon, on a server"); await t.sees(`sudo vein join vein1/${id}/aorta/${aorta}/`); }
      assert(!(await t.text()).includes("reboot"));
    }
    state.aorta = "";
    state.arteries = good;
  });

  await test("console: the settings of a network", async () => {
    const n = office();
    await t.settings("Name", "Broadcasts and MTU");
    await t.type("Description", "Ask Grace");
    await t.click("Save");
    await until("the description", () => n.description === "Ask Grace");
    await t.type("MTU", "a lot");
    await t.key(...ENTER);
    await t.sees("Type a number of bytes");
    await t.type("MTU", "900");
    await t.key(...ENTER);
    await t.sees("The MTU is from 1280 to 1900.");
    await t.type("MTU", "1380");
    await t.key(...ENTER);
    await until("they are saved", () => n.mtu === 1380 && n.description === "Ask Grace" && n.name === "office");
    await t.click("Pass broadcasts to all members");
    await until("they are saved", () => !n.enableBroadcast);
    await t.settings("Routes", "Names", "Rules");
    await t.type("To", "192.168.50.0/24");
    await t.type("Through", "10.77.0.2");
    await t.click("Add route");
    await until("the route", () => n.routes.length === 1);
    state.slow = 300;
    await t.type("To", "192.168.60.0/24");
    await t.type("Through", "10.77.0.2");
    await t.click("Add route");
    await t.type("Domain", "office.example");
    await until("the second route", async () => (await t.text()).includes("192.168.60.0/24"));
    await sleep(100);
    assert.equal(await t.eval("document.activeElement.id"), `domain-${n.id}`, "what was sent before does not take the focus from who has gone on");
    state.slow = 0;
    await t.type("Name servers", "10.77.0.2");
    await t.key(...ENTER);
    await until("the names", () => n.dns.domain === "office.example");
    await t.type("Rules, one on each line", "drop tcp dport 23\nnonsense");
    await t.click("Save rules");
    await t.sees("Line 2:");
    await t.type("Rules, one on each line", "drop tcp dport 23");
    await t.click("Save rules");
    await until("the rules", () => n.rules.length === 1);
  });

  await test("console: another range is shown first, and then it is that", async () => {
    const n = mock.addNetwork("shed", "10.55.0.0/24", { routes: [{ target: "192.168.9.0/24", via: "10.55.0.7" }], rules: ["drop tcp to 10.55.0.7/32 dport 23"], dns: { domain: "shed.example", servers: ["10.55.0.7"] } });
    const saw = mock.addMember(n, { name: "saw", authorized: true, ip: n.range.at + 7 }), drill = mock.addMember(n, { expected: true, authorized: true, ip: n.range.at + 40 }), v = await visit(mock, `/console/hosted/${n.id}/settings`);
    await signIn(v, "admin");
    await v.settings("IPv4 range");
    await v.sees("You see what changes first.");
    for (const [typed, says] of [["10.56.0.0", "Type a range such as 10.1.2.0/24."], ["10.56.0.0/31", "with a prefix from /8 to /30"]]) {
      await v.type("IPv4 range", typed);
      await v.key(...ENTER);
      await v.sees(says);
    }
    await v.type("IPv4 range", "10.56.0.0/30");
    await v.click("See what changes");
    await v.sees("This cannot be done yet");
    await v.sees("has 10.55.0.40, and the last part of that does not fit into 10.56.0.0/30");
    await v.lacks("Change the range");
    await look(v, "console-range-refused");
    // What was looked at is gone as soon as the range is another one.
    await v.type("IPv4 range", "10.90.4.0/24");
    await v.lacks("This cannot be done yet");
    await v.click("See what changes");
    await v.sees("What 10.90.4.0/24 changes");
    await v.sees("This range overlaps with that of “cameras”");
    await v.type("IPv4 range", "10.56.0.0/24");
    await v.key(...ENTER);
    await v.sees("What 10.56.0.0/24 changes");
    const rows = () => v.eval("[...document.querySelectorAll('.look tbody tr')].map(r => [...r.cells].map(c => c.innerText.trim().replace(/\\s+/g, ' ')).join('|'))");
    assert.deepEqual(await rows(), ["saw|10.55.0.7|10.56.0.7", `${drill.address} Not here yet|10.55.0.40|10.56.0.40`, "Route|192.168.9.0/24 via 10.55.0.7|192.168.9.0/24 via 10.56.0.7", "Name server|10.55.0.7|10.56.0.7", "Rule|drop tcp to 10.55.0.7/32 dport 23|drop tcp to 10.56.0.7/32 dport 23"]);
    assert.equal(await v.eval("document.activeElement.id"), `range-look-${n.id}`);
    assert.equal(n.subnet, "10.55.0.0/24");
    await v.sees(`This is for revision ${n.revision} of the network.`);
    await look(v, "console-range");
    // Somebody else was faster.
    drill.ip++; n.revision++;
    await v.sees("Something in the network has changed since.");
    await v.lacks("Change the range");
    await v.click("Look again");
    await v.sees("10.56.0.41");
    // And once more, before the page could hear of it.
    state.slow = 1500;
    drill.ip++; n.revision++;
    await v.click("Change the range");
    await v.sees("The network has changed since that plan was made");
    state.slow = 0;
    assert.equal(n.subnet, "10.55.0.0/24");
    await v.click("Look again");
    await v.sees("10.56.0.42");
    await v.click("Change the range");
    await until("it has moved", () => n.subnet === "10.56.0.0/24");
    assert.deepEqual([n.subnet, saw.ip - n.range.at, drill.ip - n.range.at, n.routes[0].via, n.dns.servers[0], n.rules[0]], ["10.56.0.0/24", 7, 42, "10.56.0.7", "10.56.0.7", "drop tcp to 10.56.0.7/32 dport 23"]);
    await v.lacks("What 10.56.0.0/24 changes");
    state.networks.splice(state.networks.indexOf(n), 1);
  });

  await test("console: a login that ends takes nothing of what was typed", async () => {
    const n = office();
    await t.settings("Name");
    await t.type("Description", "half a tho");
    await t.people();
    await t.click("printer, change the name");
    await t.send("Input.insertText", { text: "half a na" });
    state.sessions.clear();
    await t.sees("Your login has ended.");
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
    await t.sees("Your login has ended.");
    assert.equal(print.name, "printer");
    await t.type("Password", PASSWORD);
    await t.key(...ENTER);
    await t.sees("Your login had ended, so this was not done.");
    await t.eval(`${field(`name-${office().id}-${print.address}`)}.focus()`);
    await t.key(...ENTER);
    await until("it is saved now", () => print.name === "half a na");
    await t.settings();
    assert.equal(await t.eval(`${field(`about-${n.id}`)}.value`), "half a tho");
  });

  await test("console: users, and the last admin", async () => {
    await t.click("Users");
    await t.sees("The only admin.");
    await look(t, "console-users");
    await t.type("Name", "viewer");
    await t.type("Password", "long enough");
    await t.click("Add the user");
    await t.sees("There is a user with this name already.");
    for (const bad of ["..", ".", "a/b", "Grace", "é"]) { await t.type("Name", bad); await t.key(...ENTER); await t.sees("The name of a user has up to 32 small letters"); }
    await t.type("Name", "grace");
    await t.type("Password", "short");
    await t.click("Add the user");
    await t.sees("A password has at least 8 characters.");
    await t.click("Suggest a password");
    const made = await t.eval(`${field("user-password")}.value`);
    assert.match(made, /^[a-z2-9]{6}-[a-z2-9]{6}-[a-z2-9]{5}$/);
    await look(t, "console-user-new");
    await t.click("Admin");
    await t.click("Add the user");
    await until("grace is there", () => state.users.get("grace")?.password === made && state.users.get("grace").role === "admin");
    await t.lacks("The only admin.");
    await t.click("Make viewer of grace");
    await until("grace is a viewer", () => state.users.get("grace").role === "viewer");
    await t.click("New password for grace");
    await t.type("New password for grace", "another one");
    await look(t, "console-user-password");
    await t.key(...ENTER);
    await until("grace has another", () => state.users.get("grace").password === "another one");
    await t.click("Remove grace");
    await t.sees("grace is signed out at once");
    await t.click("Remove the user");
    await until("grace is gone", () => !state.users.has("grace"));
    await t.sees("The only admin.");
  });

  await test("console: everybody changes their own password", async () => {
    await t.click("Your account");
    await t.type("Current password", "wrong");
    await t.type("New password", "new and longer");
    await t.type("Repeat the new password", "new and langer");
    await t.click("Change the password");
    await t.sees("The two new passwords are not the same.");
    await t.type("Repeat the new password", "new and longer");
    await t.key(...ENTER);
    await t.sees("The current password is wrong.");
    await look(t, "console-account");
    await t.type("Current password", PASSWORD);
    await t.key(...ENTER);
    await until("it is changed", () => state.users.get("admin").password === "new and longer");
    await t.sees("You are signed in as admin");
    await until("the fields are empty", async () => await t.eval(`${field("own-now")}.value + ${field("own-next")}.value`) === "");
    // From long ago, in another view.
    await t.click("Sign out");
    await t.sees("It is lost when you sign out: Description, office.");
    await t.click("Sign out anyway");
    await t.sees("You are signed out.");
    assert.equal(state.sessions.size > 0 && [...state.sessions.values()].includes("admin"), false);
  });

  await test("console: a viewer sees everything and can change nothing", async () => {
    await signIn(t, "viewer");
    await t.sees("Signed in as viewer");
    await t.lacks("Make a network");
    assert(!(await t.eval("document.querySelector('nav').textContent")).includes("Users"));
    office().members.push({ ...office().members[0], address: state.word(16), name: "", ip: 0, authorized: false });
    await t.click("Networks");
    await t.click("office");
    await t.sees("One machine waits for approval");
    await t.click("More about storage");
    await t.sees("Moved to the attic");
    await t.click("Put out and ignored (1)");
    await look(t, "console-viewer");
    const buttons = () => t.eval("[...document.querySelectorAll('main button, main input, main textarea, main select')].map(e => e.getAttribute('aria-label') || (e.localName === 'select' ? e.id : e.innerText || e.id))");
    for (const c of await buttons()) assert(/^(Copy |More about |Add a machine|Name$|Address$|IPv4 address$|Status$|sort-by|find-|Less)/i.test(c), `a viewer has "${c}"`);
    await t.settings();
    for (const word of ["Everybody reaches everybody, except for 1 rule", "drop tcp dport 23", "office.example", "192.168.60.0/24", "Not passed, except ARP, 1380 bytes", "Stay on the network", "No handover key"]) await t.sees(word);
    await look(t, "console-viewer-settings");
    assert.deepEqual(await buttons(), ["Show changes"], "there is a log to look at, and nothing to change");
    await t.settings("Changes");
    await t.sees("Made the network");
    const before = state.asked.length;
    await t.click("Your account");
    await t.sees("Change your password");
    assert(state.asked.slice(before).every(a => a.startsWith("GET ")));
    // What an admin takes away is gone at the next request that needs it.
    state.users.get("viewer").role = "admin";
    await t.click("Sign out");
    await signIn(t, "viewer");
    await t.sees("Users");
    state.users.get("viewer").role = "viewer";
    await t.click("Networks");
    await t.click("cameras");
    await t.settings("Broadcasts and MTU");
    await t.click("Pass broadcasts to all members");
    await t.sees("You are a viewer now.");
    await t.lacks("Delete the network");
  });

  await test("console: when the node is off, and when the console is", async () => {
    await t.click("Networks");
    await t.click("office");
    await t.sees("More");
    state.down = true;
    await t.sees("The node does not answer.");
    // What was so a moment ago is not said to be so now.
    await t.sees("in console.conf has to name its address");
    await t.sees("Not known now");
    assert(!/online|direct|through a heart/i.test(await t.eval("document.querySelector('.side').innerText + document.querySelector('.people').innerText + document.querySelector('.glance').innerText")));
    await look(t, "console-node-off");
    await t.click("Peers");
    await t.sees("Not known now");
    assert.equal(await t.eval("document.querySelectorAll('.state.good, .state.wait').length"), 0);
    await t.click("Your account");
    await t.sees("Change your password");
    const fresh = await visit(mock, "/console/");
    await signIn(fresh, "admin", "new and longer");
    await fresh.sees("There is nothing to show until it answers.");
    await look(fresh, "console-node-off-new");
    await fresh.click("Users");
    await fresh.sees("Add a user");
    state.down = "the console has no token for the node: its log says where it looked";
    await fresh.sees("The console has no token for the node");
    state.down = false;
    await t.lacks("The node does not answer.");
    await fresh.click("Networks");
    await fresh.sees("office");
    await mock.close();
    await fresh.sees("The console does not answer.");
  });
}

/** Tests that need nothing from each other, already on their way. */
function corners({ look, test, until, sleep, AUDIT, visit, signIn, field }) {
  const all = [];
  const side = (what, f) => { all.push(test(what, f)); };

  side("console: a node from before all this", async () => {
    const old = await startMock({ old: true, access: "full" });
    const o = await visit(old, "/console/");
    await signIn(o, "admin");
    await o.sees("Arteries");
    await o.click("office");
    await o.sees("2 machines wait for approval");
    await o.sees("Dismiss");
    await o.click("Add a machine");
    await o.sees(`sudo vein graft ${old.state.arteries[0].id} ${old.state.arteries[0].seeds[0]}`);
    let text = await o.text();
    await o.people();
    await o.settings();
    text += (await o.text()).replace("Broadcasts and MTU", "");
    // It says how long a packet can be, and takes no other value.
    await o.sees("Passed to all members, 1320 bytes");
    await o.settings("Broadcasts and MTU");
    await o.sees("Pass broadcasts to all members");
    assert.equal(await o.eval("document.querySelector('[id^=mtu-]')"), null);
    assert.deepEqual(await o.eval("[...document.querySelectorAll('.settings h2')].map(e => e.innerText)"), ["Name", "Who gets in", "Rules", "Routes", "Names", "IPv4 range", "Broadcasts and MTU", "Changes", "Delete the network"], "no row for what it does not know");
    assert.equal(await o.eval("document.getElementById('range').closest('li').querySelector('button')"), null);
    for (const word of ["undefined", "NaN", "null", "MTU", "before it asks", "Private note"]) assert(!text.includes(word), word);
    await o.people();
    await o.click("nas, change the name");
    await o.send("Input.insertText", { text: "store" });
    await o.key(...ENTER);
    await until("the name", () => old.state.networks[0].members[0].name === "store");
    await o.settings("Name");
    await o.type("Name of the network", "bureau");
    await o.key(...ENTER);
    await until("the name of the network", () => old.state.networks[0].name === "bureau");
    await o.sees("bureau");
    await look(o, "console-old-node");
    await o.settings("Changes");
    await o.sees("The node is too old to keep a log of changes.");
    await o.to(`/console/networks`);
    await o.sees("Networks the controller has joined itself.");
    await old.close();
  });

  side("console: an address from before leads to the same view, and so does the Back button", async () => {
    const m = await startMock({ quick: true }), id = m.state.networks[0].id, v = await visit(m, `/console/#hosted/${id}`);
    const at = path => until(`it is at ${path}`, async () => await v.path() === path);
    await signIn(v, "admin");
    await v.sees("2 machines wait for approval");
    await at(`/console/hosted/${id}`);
    // What somebody chose is still there after a reload.
    await v.click("Add a machine");
    await v.click("macOS");
    await v.settings("Name");
    await v.type("Description", "Not saved yet");
    await v.click("Peers");
    await v.sees("Machines the controller talks to.");
    await at("/console/peers");
    await v.eval("history.back()");
    await at(`/console/hosted/${id}/settings`);
    await v.sees("Machines out of touch");
    assert.equal(await v.eval("document.activeElement.id"), "title");
    assert.equal(await v.eval(`${field(`about-${id}`)}.value`), "Not saved yet", "what somebody types stays when they go and come back");
    await v.eval("history.back()");
    await at(`/console/hosted/${id}`);
    await v.sees("2 machines wait for approval");
    assert.equal(await v.eval("document.activeElement.id"), "title");
    await v.eval("history.forward()");
    await at(`/console/hosted/${id}/settings`);
    await v.sees("Machines out of touch");
    await v.go("about:blank");
    for (const [old, now] of [["#users", "users"], ["#networks", "networks"], ["#nothing", "hosted"], ["", "hosted"]]) { await v.go(`${m.url}/console/${old}`); await at(`/console/${now}`); await v.go("about:blank"); }
    await v.go(`${m.url}/console/hosted/${id}`);
    await v.click("Add a machine");
    await v.sees("sudo installer -pkg vein");
    await m.close();
  });

  side("console: a network has two pages, and what is typed on one is still there after a look at the other", async () => {
    const m = await startMock({ quick: true }), n = m.state.networks[0], v = await visit(m, `/console/hosted/${n.id}`), about = field(`about-${n.id}`);
    const pages = () => v.eval("[...document.querySelectorAll('.pages a')].map(a => [a.innerText.replace(/\\s+/g, ' ').trim(), a.getAttribute('aria-current'), Number(getComputedStyle(a).fontWeight) >= 700])");
    const expanded = name => v.eval(`[...document.querySelectorAll(".settings > li")].find(r => r.querySelector("h2").innerText === ${JSON.stringify(name)}).querySelector(":scope > button").getAttribute("aria-expanded")`);
    await signIn(v, "admin");
    await v.sees("2 machines wait for approval");
    assert.deepEqual(await pages(), [["Members 2 waiting", "page", true], ["Settings", null, false]]);
    assert.equal(await v.eval("document.querySelector('.settings')"), null);
    await v.settings();
    assert.deepEqual(await pages(), [["Members 2 waiting", null, false], ["Settings", "page", true]]);
    assert.equal(await v.eval("document.activeElement.id"), "title");
    assert.equal(await v.eval("document.querySelector('.side [aria-current]').innerText.split('\\n')[0]"), "Networks");
    for (const word of ["wait for approval", "Add a machine", "laptop of Ada"]) await v.lacks(word);
    assert.deepEqual(await v.eval("[...document.querySelectorAll('.settings h2')].map(e => e.innerText)"), ["Name", "Who gets in", "Rules", "Groups", "Who sees whom", "Routes", "Names", "IPv4 range", "Broadcasts and MTU", "Connections", "Machines out of touch", "If the controller is lost", "Changes", "Delete the network"]);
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
    await v.type("Description", "half a thought");
    await v.click("Close name");
    await until("it says why", async () => (await v.eval("document.getElementById('note').innerText")).includes("“Description” is not saved yet"));
    assert.deepEqual([await expanded("Name"), await v.eval("document.activeElement.id")], ["true", `about-${n.id}`]);
    await v.people();
    await v.sees("laptop of Ada");
    await v.settings();
    assert.deepEqual([await v.eval(`${about}.value`), await expanded("Name"), n.description === "half a thought"], ["half a thought", "true", false]);
    await v.click("Sign out");
    await v.sees("It is lost when you sign out: Description, office.");
    await v.click("Cancel");
    // A question is a no when somebody closes the row, and is not there when they come back.
    await v.settings("Who gets in");
    await v.click("Anyone with the network ID");
    await v.sees("Whoever came in stays a member");
    await v.click("Close who gets in");
    await v.lacks("Whoever came in stays a member");
    assert.equal(n.private, true);
    // An error opens the row again, for somebody who closed it before the answer.
    await v.settings("Broadcasts and MTU");
    m.state.slow = 700;
    m.addMember(n, { on: true });
    await v.type("MTU", "900");
    await v.key(...ENTER);
    await v.sees("The MTU is from 1280 to 1900.");
    m.state.slow = 0;
    await v.type("MTU", "1320");
    await until("it is no draft any more", async () => (await v.eval(`${field(`mtu-${n.id}`)}.value`)) === "1320");
    await v.click("Close broadcasts and MTU");
    assert.equal(await expanded("Broadcasts and MTU"), "false");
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
    await v.sees("This network is not here");
    await m.close();
  });

  side("console: what somebody folds out stays open when the page draws again at that moment", async () => {
    const m = await startMock({ quick: true }), v = await visit(m, "/console/users");
    await signIn(v, "admin");
    await v.sees("Who added, removed or changed a user");
    // The browser opens it at once and says so a moment later. The page draws in between, as it does when an answer comes.
    await v.eval(`${field("log-users")}.querySelector("summary").click(); typeInto(${field("user-name")}, "x")`);
    await v.sees("Added the user viewer, viewer");
    await v.eval(`${field("log-users")}.querySelector("summary").click(); typeInto(${field("user-name")}, "x")`);
    await v.lacks("Added the user viewer, viewer");
    assert.equal(await v.eval(`${field("log-users")}.open`), false);
    await m.close();
  });

  side("console: the log of changes, of one network, of all, and of the users", async () => {
    const m = await startMock({ quick: true }), n = m.state.networks[0], v = await visit(m, `/console/hosted/${n.id}/settings`);
    await signIn(v, "admin");
    await v.sees("Who let machines in, put them out");
    assert(!m.state.asked.some(a => a.endsWith("/change")), "nobody asks for a log that is not open");
    await v.settings("Changes");
    for (const word of ["Made the network, with the range 10.77.0.0/22", "Let nas in, as 10.77.0.1", "The command line", "A program", "drop tcp dport 2311"]) await v.sees(word);
    await v.lacks("Deleted the network");
    assert.equal(await v.eval("document.querySelector('.log tbody tr').innerText.includes('Rules added')"), true, "the newest is first");
    await look(v, "console-log");
    // Nobody sees it beside the members, so nobody asks for it there either.
    await v.people();
    await v.sees("camera hall");
    const heard = () => m.state.asked.filter(a => a.endsWith("/change")).length, before = heard();
    await sleep(600);
    assert.equal(heard(), before);
    await v.click("nas, change the name");
    await v.send("Input.insertText", { text: "store" });
    await v.key(...ENTER);
    await until("the name", () => n.members[0].name === "store");
    await v.settings();
    await v.sees("Changed name of store");
    // Another network that nobody has changed, and one that is gone.
    await v.to(`/console/hosted`);
    await v.click("Show who changed what");
    await v.sees("Deleted the network");
    await v.sees("<b>gone</b>");
    assert.equal(await v.eval("document.querySelectorAll('.log b').length"), 0);
    assert.equal(await v.eval("document.querySelector('.log a').getAttribute('href')"), `/console/hosted/${n.id}`);
    await look(v, "console-log-all");
    for (let i = 0; i < 60; i++) m.state.changes.push({ ...m.state.changes[0], at: 1.7e12, text: `Change ${i}` });
    await v.sees("These are the last 50 of 66 changes.");
    await v.lacks("Change 59");
    await v.click("Show all");
    await v.sees("Change 59");
    // That of the users comes from the console, so it is there without the node.
    m.state.down = true;
    await v.to(`/console/users`);
    // The view before this one has a button of the same name.
    await v.sees("Who added, removed or changed a user");
    await v.click("Show who changed what");
    await v.sees("Added the user viewer, viewer");
    await v.click("Make admin of viewer");
    await v.click("Make an admin");
    await v.sees("Role of viewer changed from viewer to admin");
    await look(v, "console-log-users");
    await m.close();
  });

  side("console: an admin of single networks sees and changes those, until the last day", async () => {
    const m = await startMock({ quick: true }), [office, cameras] = m.state.networks, v = await visit(m, "/console/users"), vic = () => m.state.users.get("viewer");
    m.state.problems = ["The last change of network cameras is not on the disk yet."];
    await signIn(v, "admin");
    await v.click("Rights of viewer");
    await v.click("Admin of single networks");
    await v.click("Save rights");
    await v.sees("Choose the networks that this user may change.");
    await v.click("office");
    const day = new Date(Date.now() + 5 * 86400000), text = new Date(day - day.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    await v.eval(`(f => { typeInto(f, "${text}", "input"); })(${field("rights-viewer-until")})`);
    await look(v, "console-user-rights");
    await v.click("Save rights");
    await until("the rights are there", () => vic().role === "networks");
    const end = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1).getTime();
    assert.deepEqual([vic().networks, vic().until], [[office.id], end], "the whole last day counts");
    await v.sees("Admin of single networks");
    await v.sees("Until ");
    await look(v, "console-users-limited");
    // What that user sees.
    m.state.asked.length = 0;
    const w = await visit(m, "/console/");
    await signIn(w, "viewer");
    await w.sees("The networks that you manage.");
    await w.sees("office");
    await w.lacks("cameras");
    await w.lacks("Make a network");
    await w.lacks("is not on the disk yet");
    assert.deepEqual(await w.eval("[...document.querySelectorAll('nav a')].map(a => a.firstChild.textContent)"), ["Networks", "Your account"]);
    await look(w, "console-some-networks");
    await w.click("office");
    await w.sees("2 machines wait for approval");
    await w.settings("Name");
    await w.type("Name of the network", "bureau");
    await w.key(...ENTER);
    await until("the new name", () => office.name === "bureau");
    await w.lacks("Delete the network");
    // Whoever names that key can take the network for good.
    await w.sees("Whoever runs the machine of the controller can make one.");
    assert.equal(await w.eval("document.getElementById('lost').closest('li').querySelector('button')"), null);
    await w.lacks("vein net handover");
    // They may let machines in, so they may also make an invite that does it.
    await w.people();
    await w.click("Add a machine");
    await w.click("Make a secret invite");
    await w.sees("Keep this secret.");
    assert.deepEqual(office.tickets.map(t => t.once), [true]);
    await w.click("I have it");
    await w.click("Take back the invite for one machine");
    await until("it is taken back", () => office.tickets.length === 0);
    await w.settings("Changes");
    await w.sees("Changed name of the network");
    for (const page of ["", "/settings"]) {
      await w.to(`/console/hosted/${cameras.id}${page}`);
      await w.sees("It is not one that you manage, or it has been deleted.");
      await w.to("/console/hosted");
      await w.sees("The networks that you manage.");
    }
    for (const hidden of ["peers", "users", "machine"]) { await w.to(`/console/${hidden}`); await w.sees("The networks that you manage."); }
    await w.click("Your account");
    await w.sees("an admin of single networks. Another admin chooses which ones. You can sign in until");
    // Its time ends while it is there. The page asks every two seconds, so it hears of that by itself, and then there is nothing left to click.
    vic().until = Date.now() - 1000;
    await w.sees("Your login has ended.");
    await signIn(w, "viewer");
    await w.sees("The time that this user had is over: ask an admin.");
    await v.sees("Ended on");
    await m.close();
  });

  side("console: whether there is a newer Vein, as far as the controller has heard", async () => {
    const m = await startMock(), v = await visit(m, "/console/machine"), said = "Vein 0.2.0 is out since 2027-01-02, and this machine has 0.1.0. Its README says how to update";
    await signIn(v, "admin");
    await v.sees("Version");
    await v.lacks("newer Vein");
    m.state.newer = { on: false, state: "newer", line: said, newest: "0.2.0", released: "2027-01-02", signed: 1, asked: 1, from: "" };
    m.state.problems = [`${said}.`];
    // Once at the top of each page, and once at the version.
    await until("both lines", async () => (await v.text()).split("Vein 0.2.0 is out since 2027-01-02").length === 3);
    await look(v, "console-newer");
    m.state.problems = [];
    m.state.newer = { ...m.state.newer, state: "current", line: "Vein 0.1.0 is the newest one that this machine knows of, by a list from 2027-01-02", newest: "0.1.0" };
    await v.sees("is the newest one that this machine knows of, by a list from 2027-01-02.");
    await v.lacks("is out since");
    await m.close();
  });

  side("console: which members have an older Vein than the others", async () => {
    const m = await startMock(), n = m.state.networks[0], v = await visit(m, `/console/hosted/${n.id}`), nas = n.members.find(x => x.name === "nas"), all = n.members.filter(x => x.authorized).length;
    await signIn(v, "admin");
    await v.sees("Members");
    // How to close a network has a word on older ones too.
    await v.lacks("older Vein");
    await v.lacks("older than others");
    Object.assign(nas, { claimedVersion: "0.1.0", behind: true });
    n.newestVersion = "0.2.0"; n.changes = (n.changes || 0) + 1; n.revision++;
    await v.sees("1 member has an older Vein than 0.2.0, by what they say.");
    await v.sees("Vein 0.1.0, older than others");
    const rows = () => v.eval("document.querySelectorAll('.people tbody tr').length");
    assert.equal(await rows(), all);
    await look(v, "console-behind");
    await v.click("Show them");
    await until("only that one", async () => await rows() === 1);
    await v.sees(`1 of ${all}`);
    nas.behind = false; n.revision++;
    await v.lacks("older Vein");
    await m.close();
  });

  side("console: an invite that lets in by itself is a secret, shown once, and can be taken back", async () => {
    const m = await startMock({ quick: true }), n = m.state.networks[0], v = await visit(m, `/console/hosted/${n.id}`);
    await signIn(v, "admin");
    await v.click("Add a machine");
    await v.sees("It is the same for every machine, and no secret.");
    await v.sees("Or give it an invite that lets it in by itself");
    await v.type("Name for the machine", "web 1");
    await v.click("Make a secret invite");
    await v.sees("Keep this secret.");
    const text = await v.eval(`document.getElementById("copy-secret-${n.id}").previousSibling.textContent`);
    assert.match(text, /^vein1-secret\/[0-9a-z]{20}\/[0-9a-z]{26}\//);
    assert.equal(await v.eval("document.activeElement.id"), `copy-secret-${n.id}`);
    await v.sees(`sudo vein join ${text}`);
    await v.sees("web 1");
    await look(v, "console-secret-invite");
    await v.click("I have it, hide the invite".replace(",", " ,"));
    await v.lacks(text);
    assert.deepEqual(n.tickets.map(t => [t.once, t.name]), [[true, "web 1"]]);
    await v.click("All that come within an hour");
    await v.lacks("Name for the machine");
    await v.click("Make a secret invite");
    await v.sees("Every machine that uses it is in");
    // Who goes to another place and comes back does not see it again.
    await v.click("Peers");
    await v.sees("Machines the controller talks to.");
    await v.click("Networks");
    await v.click("office");
    await v.sees("All that come. 0 machines so far");
    assert(!(await v.eval("document.body.innerHTML")).includes("vein1-secret"));
    // After a handover it says who the controller is.
    n.handoverKey = "k".repeat(52); n.handovers = 1; n.revision++;
    await v.settings();
    await v.sees("Handed over once");
    await v.people();
    await v.click("Make a secret invite");
    await v.sees("Keep this secret.");
    assert.match(await v.eval(`document.getElementById("copy-secret-${n.id}").previousSibling.textContent`), /^vein2-secret\/.*\/c{154}\/$/);
    await v.click("I have it , hide the invite");
    n.tickets.pop(); n.handoverKey = ""; n.handovers = 0; n.revision++;
    await v.click("Take back the invite for web 1");
    await until("one is left", () => n.tickets.length === 1 && !n.tickets[0].once);
    n.members[0].invitedBy = "ada"; n.revision++;
    await v.click("More about nas");
    await v.sees("An invite, made by ada");
    // A viewer sees which ones there are, and gets none.
    const w = await visit(m, `/console/hosted/${n.id}`);
    await signIn(w, "viewer");
    await w.click("Add a machine");
    await w.sees("It waits on this page until an admin lets it in.");
    await w.lacks("lets it in by itself");
    await m.close();
  });

  side("console: who answers for a machine, and those that nobody has seen for 90 days", async () => {
    const m = await startMock({ quick: true }), n = m.state.networks[0], v = await visit(m, `/console/hosted/${n.id}`), at = name => n.members.find(x => x.name === name), day = 86400000;
    await signIn(v, "admin");
    await v.click("More about nas");
    await v.type("Owner", "Ada <b>L</b>");
    await v.click("Save owner");
    await v.sees("Owner: Ada <b>L</b>");
    assert.equal(at("nas").owner, "Ada <b>L</b>");
    await v.type("Find a member", "ada <b>");
    await v.sees("1 of 12");
    await look(v, "console-owner");
    await v.type("Find a member", "");
    // Somebody else gives it another owner meanwhile.
    await v.type("Owner", "Bob");
    at("nas").owner = "Eve"; n.revision++;
    await v.sees("Somebody else has changed this while you were typing.");
    await v.click("Take the new one");
    await v.sees("Owner: Eve");
    await v.lacks("Not seen for 90 days");
    // One day more or less decides. One that never came counts from when it was let in, and one that is expected does not count at all.
    const gone = { on: false }, old = n.members.filter(x => x.authorized && x !== at("nas")).slice(0, 4);
    for (const x of old) { Object.assign(x, gone); m.state.peers.delete(x.address); }
    old[0].lastSeen = Date.now() - 91 * day; old[1].lastSeen = Date.now() - 89 * day; Object.assign(old[2], { lastSeen: 0, creationTime: Date.now() - 200 * day }); Object.assign(old[3], { lastSeen: 0, expected: true, creationTime: 0 });
    n.revision++;
    await v.click("Not seen for 90 days (2)");
    await v.sees("They can still come back at any time.");
    await v.sees("91 days ago");
    await look(v, "console-silent");
    await v.click(`Put out ${old[0].name}`);
    await v.click("Put it out");
    await until("it is out", () => !old[0].authorized);
    await v.sees("Not seen for 90 days (1)");
    await m.close();
  });

  side("console: whoever may still talk to a machine that was put out is named, until it says that it knows", async () => {
    const m = await startMock(), n = m.state.networks[0], at = name => n.members.find(x => x.name === name), day = 86400000;
    // All are there but one.
    for (const x of n.members) if (x.authorized) x.on = true;
    const yard = Object.assign(at("camera yard"), { on: false, lastSeen: Date.now() - 3 * day });
    m.state.peers.delete(yard.address);
    const v = await visit(m, `/console/hosted/${n.id}`);
    await signIn(v, "admin");
    await v.people();
    await v.lacks("may still talk to it");
    await v.click("More about laptop of Ada");
    await v.click("Put out laptop of Ada");
    await v.click("Put it out");
    await until("it is out", () => !at("laptop of Ada").authorized);
    await v.sees("laptop of Ada is out, but one machine may still talk to it: camera yard (last seen 3 days ago).");
    await look(v, "console-put-out");
    // What would end that by itself, unless the network does it already.
    await v.sees("A machine that hears nothing for long can leave the network by itself: that is in the settings.");
    n.limitHours = 168; n.revision++;
    await v.lacks("A machine that hears nothing for long");
    // Another one goes that has no name. Whoever missed both is named for both, the last one first.
    const plain = n.members.find(x => x.authorized && !x.name);
    plain.authorized = false; n.revision++; n.putOut.push({ address: plain.address, name: "", revision: n.revision, time: Date.now() });
    await v.sees(`${plain.address} is out, but one machine may still talk to it: camera yard`);
    assert.deepEqual(await v.eval("[...document.querySelectorAll('.notice strong')].map(e => e.textContent.split(' is out')[0])"), [plain.address, "laptop of Ada"]);
    // One that is there hears it in a moment, so nobody has to read that it has not. One that stays silent for longer is named.
    const phone = Object.assign(at("phone of Grace"), { mute: true, has: 1 });
    n.revision++;
    await sleep(2500);
    await v.lacks("phone of Grace (last seen");
    for (const o of n.putOut) o.time -= 60000;
    n.revision++;
    await v.sees("but 2 machines may still talk to it: camera yard (last seen 3 days ago), phone of Grace (last seen");
    // Both say that they know.
    delete phone.mute; yard.on = true; n.revision++;
    await v.lacks("may still talk to it");
    // A key that was replaced: the machine has the name of the one that has its place, so its address says which of the two it is.
    yard.on = false; yard.has = n.revision;
    const key = at("print server").address, next = n.members.find(x => !x.authorized && !x.ignored && !x.ip);
    assert.equal(await v.eval(`fetch("/api/controller/network/${n.id}/member/${key}", { method: "POST", headers: { "Content-Type": "application/json" }, body: '{"replacedBy":"${next.address}"}' }).then(r => r.status)`), 200);
    await v.sees(`print server (${key}) is out, but one machine may still talk to it: camera yard`);
    await m.close();
    // A viewer reads it, and cannot set a limit. An older node does not say it.
    const o = await startMock({}), w = o.state.networks[0], u = await visit(o, `/console/hosted/${w.id}`), off = w.members.find(x => x.authorized && x.name && !x.on);
    w.members[0].authorized = false; w.revision++; w.putOut.push({ address: w.members[0].address, name: "nas", revision: w.revision, time: Date.now() });
    await signIn(u, "viewer");
    await u.sees("nas is out, but");
    await u.sees(off.name);
    await u.lacks("can leave the network by itself");
    await o.close();
    const x = await startMock({ old: true, access: "full" }), y = await visit(x, "/console/");
    x.state.networks[0].members[0].authorized = false; x.state.networks[0].revision++;
    await signIn(y, "admin");
    await y.click("office");
    await y.people();
    await y.lacks("may still talk to it");
    await x.close();
  });

  side("console: what is typed while a save is still on its way back is kept, also when it is what was there before", async () => {
    const m = await startMock(), n = m.state.networks[0], v = await visit(m, `/console/hosted/${n.id}`), nas = n.members.find(x => x.name === "nas"), id = `owner-${n.id}-${nas.address}`;
    nas.owner = "ada"; n.revision++;
    await signIn(v, "admin");
    await v.click("More about nas");
    await v.type("Owner", "bob");
    await v.click("Save owner");
    await until("bob is saved", () => nas.owner === "bob");
    // The page says that it is done before it has asked for how things are now. And another question, here from somebody who comes back to the tab, may overtake that one.
    for (const overtaken of [false, true]) {
      const [was, next] = overtaken ? ["eve", "zoe"] : ["bob", "eve"];
      await until("nothing goes on", () => v.eval(`document.querySelector("#${id}").value === "${was}" && !document.querySelector("#${id}").form.querySelector("[type=submit]").hasAttribute("aria-disabled")`));
      m.state.slow = 500;
      await v.type("Owner", next);
      await v.click("Save owner");
      await until("it says that it is saved", () => v.eval(`document.getElementById("note").textContent === "${next} answers for nas now."`));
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
      if (!overtaken) { await v.type("Owner", "eve"); await v.click("Save owner"); await until("eve once more", () => nas.owner === "eve"); }
    }
    // What is the same as the saved one is no draft.
    await until("nothing is unsaved", async () => !(await v.eval('(() => { const e = new Event("beforeunload", { cancelable: true }); dispatchEvent(e); return e.defaultPrevented; })()')));
    await m.close();
  });

  side("console: a member with an end date, and what comes after it", async () => {
    const m = await startMock({ quick: true }), n = m.state.networks[0], v = await visit(m, `/console/hosted/${n.id}`), nas = n.members.find(x => x.name === "nas"), day = 86400000;
    await signIn(v, "admin");
    await v.click("More about nas");
    const told = what => until(`the word "${what}"`, () => v.eval(`document.getElementById("note").innerText.includes(${JSON.stringify(what)})`));
    // A field for a day takes no typed text, so the value goes in as the picker does it.
    const pick = to => v.eval(`(() => { const e = document.getElementById("until-${n.id}-${nas.address}"); typeInto(e, "${to}", "input"); })()`);
    const d = new Date(Date.now() + 7 * day), text = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    await pick(text);
    await v.click("Save last day");
    await told("nas is a member until");
    assert.equal(nas.until, new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime(), "the end of that day, where the person is");
    await v.sees("Member until");
    await look(v, "console-end-date");
    // A day that is over is refused, and says so at the field.
    await pick("2020-01-01");
    await v.click("Save last day");
    await v.sees("That end date has come already.");
    await pick("");
    await v.click("Save last day");
    await told("nas has no end date.");
    assert.equal(nas.until, 0);
    // Members that are too old for it are named first.
    const old = m.addMember(n, { name: "old nas", authorized: true, ip: n.range.at + 99, on: true, old: true });
    await pick(text);
    await v.click("Save last day");
    await v.sees("old nas is too old for members with an end date");
    assert.equal(nas.until, 0);
    await v.click("Leave them behind");
    await until("the end date", () => nas.until > 0);
    old.authorized = false;
    // It comes.
    Object.assign(nas, { authorized: false, until: Date.now() - 1000 }); n.revision++;
    await v.click("Put out and ignored (4)");
    await v.sees("Ended");
    // The date is long, and a phone is narrow.
    const row = `[...document.querySelectorAll("#app details td")].filter(x => x.innerText.includes("Ended"))`;
    await v.send("Emulation.setDeviceMetricsOverride", { width: 375, height: 800, deviceScaleFactor: 1, mobile: true });
    await until("the phone", () => v.eval("innerWidth === 375"));
    assert.deepEqual(await v.eval(`${row}.flatMap(x => [...x.querySelectorAll("*")]).filter(x => x.getBoundingClientRect().right > innerWidth).map(x => x.textContent)`), []);
    await v.send("Emulation.clearDeviceMetricsOverride", {});
    await look(v, "console-ended");
    await v.click("Let back in nas");
    await told("nas is on the network, without an end date.");
    assert.deepEqual([nas.authorized, nas.until], [true, 0]);
    // A network that this machine is a member of.
    m.state.access = "full";
    m.state.joined.push({ id: n.id, nwid: n.id, name: "office", mac: "", status: "ENDED", mtu: 1320, bridge: false, broadcastEnabled: true, netconfRevision: 1, portDeviceName: "", portError: "", allowManaged: true, allowGlobal: false, allowDefault: false, allowDNS: false, assignedAddresses: [], routes: [], dns: { domain: "", servers: [] }, members: 0, dropped: 0 });
    await v.click("Joined networks");
    await v.sees("Access has ended");
    await v.sees("Ask them for a later one.");
    await m.close();
  });

  side("console: names that programs find, and one that two machines have", async () => {
    const m = await startMock(), n = m.state.networks[0], v = await visit(m, `/console/hosted/${n.id}`), nas = n.members.find(x => x.name === "nas");
    await signIn(v, "admin");
    await v.settings("Names");
    await v.sees("Here that is, for one, nas.office.internal");
    await v.people();
    // A newcomer that says it is the NAS gets in, and not under that name.
    const fresh = m.addMember(n, { claimedName: "NAS" });
    n.revision++;
    await v.click(`Allow ${fresh.address}`);
    await until("the word that it has no name", () => v.eval("document.getElementById('note').innerText.includes('You can name it below.')"));
    assert.deepEqual([fresh.authorized, fresh.name], [true, ""]);
    await v.click(`No name, change the name of ${fresh.address}`);
    await v.send("Input.insertText", { text: "Nas!" });
    await v.key(...ENTER);
    await v.sees("another member has that name");
    await v.key(...ESCAPE);
    await v.settings();
    await v.type("Domain", "home.example");
    await v.click("Save names");
    await v.sees("nas.home.example");
    // One from before nodes answered for names.
    fresh.name = "nas"; n.revision++;
    await v.sees("so none of them can be found by it");
    await v.people();
    await v.click("More about nas");
    await v.sees("neither can be found by it. Rename one of them");
    await look(v, "console-names-shared");
    nas.name = "store"; n.revision++;
    await v.settings();
    await v.lacks("so none of them can be found by it");
    await v.type("Name servers", "10.77.0.2");
    m.state.slow = 500;
    await v.click("Save names");
    await until("the name server", () => n.dns.servers.join() === "10.77.0.2");
    // Until the page has heard of that, it takes no other click here, and has to look like it.
    assert.equal(await v.eval(`document.getElementById("dnsoff-${n.id}").getAttribute("aria-disabled")`), "true");
    m.state.slow = 0;
    await v.click("Turn off names");
    await until("no names", () => n.dns.domain === "");
    await m.close();
  });

  side("console: a button that has to wait for another one says so, and takes no click in vain", async () => {
    const m = await startMock(), n = m.state.networks[0], v = await visit(m, `/console/hosted/${n.id}`);
    const waits = name => v.eval(`[...document.querySelectorAll("button")].find(e => (e.getAttribute("aria-label") || e.innerText).trim() === ${JSON.stringify(name)})?.getAttribute("aria-disabled") === "true"`);
    await signIn(v, "admin");
    await v.sees("wait for approval");
    // Each pair shares one lock. The answer takes long enough to look at the second while the first is at work.
    n.routes = [{ target: "192.168.50.0/24", via: null }]; n.revision++;
    const [asks] = n.members.filter(x => !x.authorized && !x.ignored && !x.ip), route = "Remove the route to 192.168.50.0/24";
    for (const [first, second] of [["Save names", "Turn off names"], [`Allow ${asks.address}`, `Ignore ${asks.address}`], [route, route]]) {
      if (first.startsWith("Allow")) await v.people(); else await v.settings("Names", "Routes");
      m.state.slow = 1500;
      await v.click(first);
      await until(`"${second}" waits`, () => waits(second), 1200);
      m.state.slow = 0;
      await until("the first is done", async () => !(await v.eval("document.querySelector('button[aria-disabled]') !== null")));
    }
    await v.click("Turn off names");
    await until("the names are off", () => n.dns.domain === "");
    await m.close();
  });

  side("console: with the full token, the networks and arteries of the controller itself", async () => {
    const m = await startMock({ access: "full" }), v = await visit(m, "/console/");
    await signIn(v, "admin");
    await v.click("Joined networks");
    await v.sees("is not on a network yet");
    await v.type("Join a network by its ID", "short");
    await v.key(...ENTER);
    await v.sees("A network ID has 20 characters. This has 5.");
    const id = m.state.word(20);
    await v.type("Join a network by its ID", ` ${id.toUpperCase()} `);
    await v.key(...ENTER);
    await v.sees("10.5.0.2");
    await v.click("Permissions on this machine: addresses");
    await v.click("Use the network's DNS names");
    await until("the setting", () => m.state.joined[0].allowDNS);
    await look(v, "console-joined");
    await v.click("Leave elsewhere");
    await v.click("Leave the network");
    await until("it has left", () => m.state.joined.length === 0);
    await v.click("Arteries");
    await v.sees("In use");
    await look(v, "console-arteries");
    await v.type("Artery ID", "short");
    await v.click("Graft");
    await v.sees("The ID of an artery has 16 characters. This has 5.");
    const artery = m.state.word(16);
    await v.type("Artery ID", artery);
    await v.type("Where to get it", "nobody");
    await v.click("Graft");
    await v.sees("is not KEY@HOST:PORT.");
    await v.type("Where to get it", `${m.state.key}@192.0.2.44:9797`);
    await v.click("Graft");
    await until("it is grafted", () => m.state.arteries.length === 2);
    await v.click(`Stop using it artery ${artery}`);
    // The button that asks has the same words as the one that does it.
    await until("the question", () => v.eval(`document.getElementById("sever-${artery}-yes")?.click() ?? true`));
    await until("it is severed", () => m.state.arteries.length === 1);
    await m.close();
  });

  side("console: a click does one thing, and only to what it was aimed at", async () => {
    const m = await startMock({}), n = m.state.networks[0], v = await visit(m, "/console/");
    const waits = () => n.members.filter(x => !x.authorized && !x.ignored && !x.ip).sort((a, b) => a.creationTime - b.creationTime);
    await signIn(v, "admin");
    await v.click("office");
    await v.sees("2 machines wait for approval");
    const order = () => v.eval(`[...document.querySelectorAll('[id^=allow-]')].map(e => e.id.split("-")[2])`);
    // Who asks last comes last, so nobody can move a row under a pointer by asking.
    const late = m.addMember(n, { on: true });
    n.revision++;
    await v.sees("3 machines wait for approval");
    assert.deepEqual(await order(), waits().map(x => x.address));
    assert.equal((await order()).at(-1), late.address);
    // The node answers before the second click, and the next row is there.
    const [first, second, third] = waits();
    await v.twice(`Allow ${first.address}`);
    await v.sees("2 machines wait for approval");
    assert.deepEqual([first.authorized, second.authorized, third.authorized], [true, false, false]);
    // Another admin lets one in just before the click.
    const at = await v.spot(`Allow ${second.address}`);
    await sleep(600);
    second.authorized = true; second.ip = n.range.at + 700; n.revision++;
    // The click comes from the page itself, in the frame in which the row is gone: from here, it can come half a second later on a busy machine,
    // and then it counts.
    await v.eval(`new Promise(r => {
      const click = () => new MouseEvent("click", { bubbles: true, cancelable: true, detail: 1, clientX: ${at.x}, clientY: ${at.y} });
      const look = () => ${field(`allow-${n.id}-${second.address}`)} ? requestAnimationFrame(look) : r(document.elementFromPoint(${at.x}, ${at.y}).dispatchEvent(click()));
      look();
    })`);
    assert.match(await v.eval("document.getElementById('note').innerText"), /The page changed there just before your click/);
    assert.equal(third.authorized, false);
    // A key means what has the focus, and has to wait for nothing.
    await v.eval(`${field(`allow-${n.id}-${third.address}`)}.focus()`);
    await v.key(...ENTER);
    await until("it is in", () => third.authorized);
    // One question open, and a double click on the button for the other.
    const nas = n.members[0];
    await v.click("More about nas");
    await v.click("Put out nas");
    await v.twice("Forget nas");
    await v.sees("nas loses the network, its name and its address.");
    assert(n.members.includes(nas));
    await look(v, "console-question");
    await v.click("Forget it");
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
      await v.sees("grace is signed out at once");
      assert.equal(m.state.users.get("grace")?.role, "viewer", `${width} wide`);
      assert.equal(await v.eval("document.querySelector('.ask').getAttribute('aria-label')"), "Remove");
      if (width > 640) assert.equal(await place(), before, "the other buttons stay where they are");
      await v.click("Cancel");
    }
    await v.send("Emulation.setDeviceMetricsOverride", { width: 1200, height: 900, deviceScaleFactor: 1, mobile: false });
    await v.click("Make admin of grace");
    await v.sees("grace can then change every network");
    await look(v, "console-make-admin");
    assert.equal(m.state.users.get("grace").role, "viewer");
    await v.click("Make an admin");
    await until("grace is an admin", () => m.state.users.get("grace").role === "admin");
    // Many strangers cannot hide the one that asked last.
    const crowd = Array.from({ length: 120 }, (_, i) => m.addMember(n, { on: true, creationTime: Date.now() + i }));
    await v.click("Networks");
    await v.click("office");
    await v.sees("These are the first 100 of 120 to ask.");
    await v.click("Show all");
    await until("the last one", async () => (await order()).at(-1) === crowd.at(-1).address);
    await m.close();
  });

  side("console: opening a network to everybody asks first, and says who came in", async () => {
    const m = await startMock({}), n = m.state.networks[0], v = await visit(m, "/console/");
    await signIn(v, "admin");
    await v.click("office");
    await v.settings("Who gets in");
    await v.click("Anyone with the network ID");
    await v.sees("2 machines wait for approval now, and get in at once");
    await look(v, "console-open");
    assert.equal(n.private, true);
    await v.key(...ESCAPE);
    await v.lacks("Whoever came in stays");
    assert.deepEqual(await v.eval(`[${field(`ask-${n.id}`)}.checked, ${field(`free-${n.id}`)}.checked]`), [true, false]);
    // The other choice is a no as well.
    await v.click("Anyone with the network ID");
    await v.click("Machines you approve");
    await v.lacks("Whoever came in stays");
    await v.click("Anyone with the network ID");
    await v.click("Open the network");
    await until("it is open", () => !n.private);
    await v.lacks("Whoever came in stays");
    // What the node does with who waits.
    const came = n.members.filter(x => !x.authorized && !x.ignored && !x.ip);
    came.forEach((x, i) => { x.authorized = true; x.ip = n.range.at + 800 + i; });
    n.revision++;
    await v.click("Machines you approve");
    await until("it is private", () => n.private);
    await v.sees("2 machines became members while the network was open");
    for (const x of came) assert((await v.eval("document.querySelector('.ticks .notice').innerText")).includes(x.address));
    await look(v, "console-came-in");
    await v.click("Close this notice");
    await v.lacks("became members while");
    await m.close();
  });

  side("console: an open network says who was turned away, and lets one in by its address", async () => {
    const m = await startMock({}), v = await visit(m, "/console/"), n = m.state.networks.find(x => x.name === "cameras"), minute = 60000;
    const notice = () => v.eval("document.querySelector('.notice.bad')?.innerText || ''");
    await signIn(v, "admin");
    await v.to(`/console/hosted/${n.id}`);
    await v.sees("Members");
    assert.equal(await notice(), "");
    await v.click("Add a machine");
    await v.lacks("Or let it in before it asks");
    Object.assign(n, { turnedAway: 1744, lastTurnedAway: Date.now() - 3 * minute - 5000, fullShares: 1 });
    await v.sees("1744 machines were turned away, the last one 3 min ago.");
    assert((await notice()).includes("Strangers from 1 internet address hold all that one address can have in an open network. The next one from there has to wait."));
    // Its address lets one in, also here, now that asking does not.
    await v.sees("Or let it in before it asks");
    await look(v, "console-crowd");
    // What it names is on the other page, and is open when somebody comes from here.
    await v.eval("document.querySelector('.notice.bad a').click()");
    await v.sees("Machines you approve");
    assert.equal(await v.path(), `/console/hosted/${n.id}/settings`);
    await v.people();
    n.turnedAway = 1; n.fullShares = 0;
    await v.sees("1 machine was turned away, the last one 3 min ago.");
    await v.sees("There is room again now.");
    n.turnedAway = 0; n.fullShares = 2;
    await v.sees("Strangers from 2 internet addresses hold all");
    await v.lacks("turned away");
    // A day later nobody has to look any more.
    Object.assign(n, { turnedAway: 9, lastTurnedAway: Date.now() - 25 * 60 * minute, fullShares: 0 });
    await until("nothing to say", async () => (await notice()) === "");
    n.lastTurnedAway = Date.now(); n.private = true;
    await v.sees("Nobody is waiting");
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
    await v.settings("Connections");
    await v.sees("Members are not asked how they reach each other");
    await v.click("Ask members how they reach each other");
    await until("it is saved", () => n.askLinks);
    await v.sees("Members are asked how they reach each other");
    await v.people();
    await v.sees("4 pairs talk now: 1 directly, 1 through a heart, 1 without a connection, 1 where the two do not agree.");
    await v.sees("3 of 4 not direct");
    const said = await rows();
    assert.equal(said.length, 4);
    assert.match(said[0], /Not connected[^]*Only nas says so/);
    // Names of other machines stay text, and each end has its own say.
    assert.match(said[1], /<img src=x[^]*The two do not agree[^]*nas says: direct[^]*onerror=alert\(1\)> says: through a heart\. A firewall/);
    assert.match(said[2], /Through a heart[^]*Both routers change ports\.[^]*49 ms[^]*Not known/);
    assert.equal(said[2].split("Both routers").length, 2);
    assert.match(said[3], /Direct[^]*23 ms to 24 ms[^]*9 of 124/);
    assert.deepEqual(await v.eval(`[...${part}.querySelectorAll("tbody .state")].map(e => e.className)`), ["state out", "state off", "state off", "state wait", "state wait", "state off", "state good", "state wait"]);
    await v.sees("Nothing is known from 2 members that are online.");
    await v.sees("Members have left out 9 others");
    await look(v, "console-links");
    m.state.down = true;
    await until("nothing is known any more", async () => (await rows())[3].includes("Not known now"));
    m.state.down = false;
    await v.settings();
    await v.click("Ask members how they reach each other");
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
    assert.equal(await w.eval(`${part}.querySelector("tbody .state").innerText`), "The two do not agree");
    await w.type("Find a connection", "machine 77");
    await until("only its own are left", async () => { const k = await count(); return k > 0 && k < 25; });
    await look(w, "console-links-many");
    await g.close();
    const o = await startMock({ old: true, access: "full" }), x = await visit(o, "/console/");
    await signIn(x, "admin");
    await x.click("office");
    await x.settings("Broadcasts and MTU");
    await x.sees("Pass broadcasts to all members");
    await x.lacks("how they reach each other");
    await o.close();
  });

  side("console: a network that asks for approval by itself says so, shows who came, and goes on when somebody has looked", async () => {
    const m = await startMock({}), v = await visit(m, "/console/"), n = m.state.networks.find(x => x.name === "cameras"), minute = 60000;
    const notice = () => v.eval("document.querySelector('.notice.bad')?.innerText || ''");
    await signIn(v, "admin");
    await v.click("office");
    await v.settings("Who gets in");
    await v.sees("Machines you approve");
    await v.lacks("Ask for approval when it fills up quickly");
    await v.to(`/console/hosted/${n.id}/settings`);
    await v.sees("cameras");
    await v.settings("Who gets in");
    await v.sees("Honest newcomers wait then too.");
    assert.equal(await v.eval(`${field(`rush-${n.id}`)}.checked`), false);
    await v.click("Ask for approval when it fills up quickly");
    await until("it is on", () => n.approvalInRush === true);
    await v.people();
    assert.equal(await notice(), "");
    // They come, and then it holds.
    const nas = m.addMember(n, { authorized: true, name: "nas", ip: n.range.at + 9, creationTime: Date.now() - 9000 * minute });
    const crowd = Array.from({ length: 12 }, (_, i) => m.addMember(n, { authorized: true, stranger: true, on: true, ip: n.range.at + 20 + i, creationTime: Date.now() - (20 - i) * minute }));
    const waits = m.addMember(n, { on: true, creationTime: Date.now() - minute, claimedName: "bens-laptop" });
    n.approvalSince = Date.now() - 3 * minute - 5000; n.revision++;
    m.state.problems = [`Network cameras (${n.id}) has asked for approval by itself since then`, "Another problem"];
    await v.sees("This network began to ask for approval by itself 3 min ago.");
    await v.sees("One machine waits for approval");
    // The menu counts it, together with the two of the office.
    await v.sees("3 waiting");
    await v.sees("By approval for now");
    await v.sees("Another problem");
    await v.lacks("by itself since then");
    await look(v, "console-rush");
    // The other page has no such notice, so there the node says it.
    await v.settings();
    await v.sees("by itself since then");
    await v.sees("Machines you approve, for now");
    await v.people();
    await v.lacks("by itself since then");
    const shown = () => v.eval("[...document.querySelectorAll('table.people tbody tr .m-id code')].map(e => e.textContent)");
    await v.click("See who came");
    await v.sees("These got in by themselves, the last one first.");
    const rows = await shown();
    assert.deepEqual(rows.slice(0, 12), crowd.map(x => x.address).reverse());
    assert(rows.length === 13 && !rows.includes(nas.address));
    await v.click("Show all members");
    await v.lacks("the last one first");
    assert((await shown()).includes(nas.address));
    await v.click("Let newcomers in again");
    await v.sees("1 machine waits now, and gets in within a minute");
    assert(n.approvalSince > 0);
    await look(v, "console-rush-over");
    await v.click("Let them in");
    await until("it is over", () => n.approvalSince === 0 && !n.members.includes(waits));
    await until("nothing to say", async () => (await notice()) === "");
    await v.sees("Anyone with the ID");
    // The list says it too, and a viewer can look and not end it.
    n.approvalSince = Date.now(); n.revision++;
    await v.to(`/console/hosted`);
    await v.sees("By approval for now");
    await v.sees("by itself since then");
    m.state.users.get("admin").role = "viewer";
    const w = await visit(m, "/console/");
    await signIn(w, "viewer");
    await w.to(`/console/hosted/${n.id}`);
    await w.sees("See who came");
    await w.lacks("Let newcomers in again");
    await w.settings();
    await w.sees("New machines wait for approval");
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
    await v.sees("And 3 more");
    await v.sees("Does not forward");
    n.routes.splice(0, 2); n.revision++;
    await v.settings("Routes");
    await v.lacks("192.168.5.0/24");
    assert.deepEqual([await said("192.168.7."), await said("192.168.8."), await said("192.168.9."), await said("172.20.")], ["Forwards", "Does not forward", "Forwarding not known", ""]);
    await v.sees("drops all that comes for these addresses");
    await look(v, "console-routes");
    // Only the one that does not do its job is red.
    assert.deepEqual(await v.eval(`[...document.getElementById("routes").closest("li").querySelectorAll(".state")].map(e => e.className)`), ["state good", "state bad", "state off"]);
    n.members[1].forwards = true;
    await v.lacks("Does not forward");
    await v.lacks("drops all that comes");
    // What the page got with the routes does not go back to the node with a new one.
    await v.type("To", "192.168.10.0/24");
    await v.type("Through", at(1));
    await v.click("Add route");
    await until("it is saved", () => n.routes.length === 5);
    m.state.down = true;
    await until("nothing is known any more", async () => (await said("192.168.7.")) === "Not known now");
    await m.close();
    const o = await startMock({ old: true, access: "full" }), w = await visit(o, "/console/");
    o.state.networks[0].routes = [{ target: "192.168.7.0/24", via: at(0) }];
    await signIn(w, "viewer");
    await w.click("office");
    await w.settings();
    await w.sees("192.168.7.0/24");
    await w.lacks("Forwarding not known");
    await o.close();
  });

  side("console: a key that two machines use is out of range, with both places and what to do", async () => {
    const m = await startMock({}), v = await visit(m, "/console/"), n = m.state.networks[0], nas = n.members[0];
    await signIn(v, "admin");
    await v.click("office");
    await v.sees("camera hall");
    await v.lacks("Two machines have its key");
    nas.usedTwice = ["203.0.113.8:9797", ""]; n.revision++;
    await v.sees("Two machines have its key");
    await v.click("More about nas");
    await v.sees("One is at 203.0.113.8:9797 and one behind a heart.");
    await v.sees("somebody may have stolen the key");
    await look(v, "console-key-twice");
    nas.usedTwice = []; n.revision++;
    await v.lacks("Two machines");
    await m.close();
  });

  side("console: another key for a member, for a machine that waits and for one that has not come yet", async () => {
    const m = await startMock({}), v = await visit(m, "/console/"), n = m.state.networks[0], nas = n.members[0], ip = nas.ip, waits = n.members.find(x => !x.authorized && !x.ip && !x.ignored), last = Date.now() + 86400000;
    nas.until = last;
    await signIn(v, "admin");
    await v.click("office");
    await v.click("More about nas");
    await v.click("Replace the key of nas");
    await v.sees("The old key loses the network now and stays out.");
    assert((await v.eval(`[...document.querySelectorAll("#replace-${n.id}-${nas.address}-list option")].map(o => o.value)`)).includes(waits.address));
    await look(v, "console-replace-key");
    await v.type("Address of the new machine", nas.address);
    await v.click("Replace it");
    await v.sees("A new key comes with a new address.");
    assert(nas.authorized);
    // Somebody who has a place already is no new machine.
    await v.type("Address of the new machine", n.members[1].address);
    await v.click("Replace it");
    await v.sees("That machine is a member with a name");
    await v.type("Address of the new machine", waits.address);
    await v.click("Replace it");
    await until("it has the place", () => waits.authorized && waits.name === "nas" && waits.ip === ip && waits.until === last && !nas.authorized && nas.ignored && !nas.until);
    await v.sees("Put out and ignored (3)");
    // Escape takes it back, and one that nobody has heard of is expected.
    const next = "zyxwvtsrqpnmkjhg";
    await v.click("More about nas");
    await v.click("Replace the key of nas");
    await v.key(...ESCAPE);
    await v.lacks("The old key loses the network now");
    await v.click("Replace the key of nas");
    await v.type("Address of the new machine", next.toUpperCase());
    await v.click("Replace it");
    await until("it is expected", () => n.members.some(x => x.address === next && x.expected && x.ip === ip && x.name === "nas" && x.until === last));
    await v.sees("Not here yet");
    await m.close();
    const o = await startMock({}), w = await visit(o, "/console/");
    await signIn(w, "viewer");
    await w.click("office");
    await w.click("More about nas");
    await w.sees("Round trip");
    await w.lacks("Replace the key");
    await o.close();
    const x = await startMock({ old: true, access: "full" }), u = await visit(x, "/console/");
    await signIn(u, "admin");
    await u.click("office");
    await u.click("More about nas");
    await u.sees("Put out");
    await u.lacks("Replace the key");
    await x.close();
  });

  /** What the page says for a moment, below everything else. */
  const notes = (v, what) => until(`the page says "${what}"`, async () => (await v.eval("document.getElementById('note').innerText")).includes(what)).catch(async e => { throw new Error(`${e.message}. It shows:\n${await v.text()}`); });
  side("console: copies are made for a public key, downloaded, and put back on a node without networks", async () => {
    const m = await startMock({}), v = await visit(m, "/console/");
    await signIn(v, "admin");
    await v.sees("No copies are made.");
    // Whoever names the key can read the copies, so the page only says how the owner does it.
    await v.sees("docker compose exec node vein copy key age1…");
    assert.equal(await v.eval("[...document.querySelectorAll('input')].some(e => e.id.startsWith('copy-'))"), false);
    assert.equal(await v.eval(`fetch("/api/controller/copy", { method: "POST", headers: { "Content-Type": "application/json", "X-Vein-Console": "1" }, body: '{"key":"age1x"}' }).then(r => r.status)`), 403);
    await look(v, "console-copies-none");
    m.state.copies.key = `age1${"q".repeat(58)}`;
    await v.sees("Encrypted for", 20000);
    await v.lacks("docker compose exec node vein copy key");
    await v.click("Another key, or no more copies");
    await v.sees("docker compose exec node vein copy key off");
    await v.type("Hours between copies", "0");
    await v.click("Save");
    await v.sees("Type a number of hours, from 1 to 8760.");
    await v.type("Hours between copies", "12");
    await v.click("Save");
    await v.sees("None yet");
    assert.deepEqual([m.state.copies.key, m.state.copies.hours], [`age1${"q".repeat(58)}`, 12]);
    await v.click("Make a copy now");
    await v.click("Download the last copy");
    await notes(v, "The copy is in your downloads.");
    await v.lacks("Put a copy back");
    await look(v, "console-copies");
    await m.close();
    // A node that controls nothing, such as a new one.
    const o = await startMock({}), w = await visit(o, "/console/"), key = `AGE-SECRET-KEY-1${"Q".repeat(58)}`;
    o.state.networks.length = 0; o.state.secret = key;
    await signIn(w, "admin");
    await w.click("Put a copy back");
    await w.type("Secret key", key);
    await w.click("Put it back");
    await w.sees("Choose the file with the copy.");
    await w.eval(`(() => { const t = new DataTransfer(); t.items.add(new File(["x".repeat(300000)], "vein.age")); document.getElementById("restore-file").files = t.files; })()`);
    await w.click("Put it back");
    await notes(w, "This node becomes controller 0123456789abcdef in a moment, with 2 networks");
    await notes(w, "The old machine was on 1 network itself.");
    assert.equal(o.state.sent, "x".repeat(300000));
    await look(w, "console-restore");
    await o.close();
    // Neither a viewer nor an older node has any of this.
    const p = await startMock({}), x = await visit(p, "/console/");
    await signIn(x, "viewer");
    await x.sees("office");
    await x.lacks("Copies of this controller");
    await p.close();
  });

  side("console: a network can have machines stop that hear nothing", async () => {
    const m = await startMock({}), v = await visit(m, "/console/"), n = m.state.networks[0];
    await signIn(v, "admin");
    await v.click("office");
    await v.settings();
    await v.sees("Stay on the network");
    await v.settings("Machines out of touch");
    const shown = () => v.eval(`(s => s.selectedOptions[0]?.innerText)(document.getElementById("limit-${n.id}"))`);
    assert.equal(await shown(), "Never");
    await v.eval(`(() => { const s = document.getElementById("limit-${n.id}"); typeInto(s, "168", "change"); })()`);
    await notes(v, "A machine that hears nothing for 7 days leaves the network until it does.");
    assert.equal(n.limitHours, 168);
    assert.equal(await shown(), "7 days");
    await v.sees("Leave the network after 7 days");
    await look(v, "console-limit");
    await m.close();
  });

  side("console: machines can be hidden from each other unless one may reach the other, and one that may take over gets the whole list", async () => {
    const m = await startMock(), n = m.state.networks[0], at = name => n.members.find(x => x.name === name), rule = "accept tcp from @laptops to @servers dport 443";
    const [ada, nas, yard, printer] = ["laptop of Ada", "nas", "camera yard", "print server"].map(at);
    for (const x of n.members) { x.on = x.authorized; x.groups = x === ada ? ["laptops"] : x === nas || x === printer ? ["servers"] : []; }
    n.groups = ["laptops", "servers"]; n.handoverKey = "k".repeat(52);
    const v = await visit(m, `/console/hosted/${n.id}`), row = what => v.eval(`document.getElementById(${JSON.stringify(what)}).closest("li").innerText`), more = async x => {
      await v.people();
      await v.sees(x.address);
      if (!await v.eval(`document.getElementById("more-${n.id}-${x.address}").getAttribute("aria-expanded") === "true"`)) await v.click(`More about ${x.name}`);
    };
    await signIn(v, "admin");
    // Where everybody sees everybody nothing is said about it.
    await more(ada);
    await v.lacks("Sees");
    await v.lacks("Can take over");
    await v.settings();
    assert.match(await row("hide"), /Every machine sees all others/);
    assert.doesNotMatch(await row("hide"), /need not know/);
    // It is worth a thought once only what a rule allows passes.
    n.rules = [rule, "drop"]; n.revision++;
    await until("it says so", async () => /Machines that may not reach each other need not see each other either/.test(await row("hide")));
    assert.doesNotMatch(await row("lost"), /none could take over/);
    await v.settings("Who sees whom");
    await v.click("Hide machines from each other unless one may reach the other");
    await notes(v, "Two machines see each other only if one of them may reach the other now.");
    assert.equal(n.hides, true);
    await until("the row says it", async () => /Two machines see each other only if one of them may reach the other/.test(await row("hide")));
    await look(v, "console-hide");
    assert.match(await row("lost"), /No member has the whole list of members, so none could take over\./);
    // Whom one machine sees, and why.
    await more(ada);
    await v.click("Show which");
    await v.sees(`nas, because of ${rule}`);
    await v.sees(`print server, because of ${rule}`);
    await look(v, "console-sees");
    // The button is the same one, so a keyboard or a screen reader stays where it is.
    const button = JSON.stringify(`sees-${n.id}-${ada.address}`), is = () => v.eval(`(b => [document.activeElement === b, b.getAttribute("aria-expanded"), b.getAttribute("aria-label")].join())(document.getElementById(${button}))`);
    assert.equal(await is(), "true,true,Close the list of machines laptop of Ada sees");
    await more(nas);
    await v.click("Show which machines nas sees");
    await v.sees(`laptop of Ada, which may reach it because of ${rule}`);
    await more(yard);
    await v.sees("Nobody. No rule lets it reach another machine, or another one reach it");
    // What is open goes with the network, and its number with it.
    const other = "accept icmp from @laptops to @servers", facts = () => v.eval(`document.getElementById(${button}).closest("dd").innerText.replace(/\\s+/g, " ")`);
    n.rules = [other, "drop"]; printer.groups = []; n.revision++;
    await until("the open list is the new one", async () => (await facts()) === `1 machine Close nas, because of ${other}`);
    n.rules = ["drop from @servers to @laptops", "drop"]; n.revision++;
    await until("nobody is left in it", async () => (await facts()) === "Nobody. No rule lets it reach another machine, or another one reach it Close");
    assert(!await v.eval(`document.body.innerText.includes("because of")`));
    await v.click("Close the list of machines laptop of Ada sees");
    await until("it is closed, and the keyboard is still in the row", () => v.eval(`!document.getElementById(${button}) && document.activeElement.id === ${JSON.stringify(`more-${n.id}-${ada.address}`)}`));
    n.rules = [rule, "drop"]; printer.groups = ["servers"]; n.revision++;
    // One that may be the controller one day, once it has the list.
    yard.on = false;
    await v.click("Can take over the network");
    await notes(v, "camera yard gets the whole list of members now.");
    assert.equal(yard.whole, true);
    await v.sees("Gets the whole list");
    await until("the settings say that it has yet to come", async () => (await v.settings(), /camera yard gets the whole list of members as soon as it is there\. Until then none could take over\./.test(await row("lost"))));
    yard.on = true; n.revision++;
    await until("and that it has", async () => !/none could take over/.test(await row("lost")));
    await v.settings("If the controller is lost");
    await v.sees("pick a member that has the whole list, and run this there");
    // Only those who knew somebody are waited for.
    printer.on = false; m.state.peers.delete(printer.address); printer.has = 1; yard.on = false; m.state.peers.delete(yard.address); yard.has = 1; n.revision++;
    await more(ada);
    await v.click("Put out laptop of Ada");
    await v.click("Put it out");
    await v.sees("laptop of Ada is out, but one machine may still talk to it: print server (");
    // Whoever missed that has not missed later ones, since it may not have known those. So the first is said for as long as it is true.
    for (const name of ["first", "second", "third"]) n.putOut.push({ address: `${name}0000000000`.slice(0, 16), name, revision: n.revision, time: Date.now(), knew: [yard.address] });
    n.revision++;
    await v.sees("third is out, but one machine may still talk to it: camera yard (");
    await v.sees("laptop of Ada is out, but one machine may still talk to it: print server (");
    // When the rules hide nobody it says that too.
    n.rules = []; n.revision++;
    await v.settings("Who sees whom");
    await v.sees("The rules let everybody reach everybody now, so nobody is hidden.");
    await v.click("Hide machines from each other unless one may reach the other");
    await notes(v, "Every machine sees all others now.");
    assert.equal(n.hides, false);
    // A new network that is closed begins with it.
    await v.eval(`location.assign("/console/hosted")`);
    await v.sees("The networks of this controller");
    await v.type("Name", "quiet");
    await v.click("Nobody reaches anybody until a rule allows it");
    await v.sees("Two machines see each other only if a rule lets one of them reach the other.");
    await v.click("Make the network");
    await until("it is there", () => m.state.networks.some(x => x.name === "quiet"));
    assert.equal(m.state.networks.at(-1).hides, true);
    await m.close();
    // A viewer reads all of it and changes nothing, and an older node knows nothing of it.
    const o = await startMock({}), w = o.state.networks[0], u = await visit(o, `/console/hosted/${w.id}`);
    w.hides = true; w.rules = ["drop"]; w.members[0].whole = true; w.revision++;
    await signIn(u, "viewer");
    await u.click(`More about ${w.members[0].name}`);
    await u.sees("It has the whole list of members");
    w.members[0].on = false; w.revision++;
    await u.sees("Not yet. It gets the whole list of members as soon as it is there");
    await u.lacks("Can take over the network");
    await o.close();
    const x = await startMock({ old: true, access: "full" }), y = await visit(x, `/console/hosted/${x.state.networks[0].id}`);
    await signIn(y, "admin");
    await y.settings();
    await y.sees("Broadcasts");
    await y.lacks("Who sees whom");
    await x.close();
  });

  side("console: what somebody has chosen does not go back for a moment after it is saved, and the last choice counts", async () => {
    const m = await startMock({ quick: true }), v = await visit(m, "/console/"), n = m.state.networks[0];
    await signIn(v, "admin");
    await v.click("office");
    await v.settings("Machines out of touch", "Connections");
    const limit = `limit-${n.id}`, links = `ask-links-${n.id}`, pick = hours => v.eval(`typeInto(${field(limit)}, "${hours}", "change")`), tick = times => v.eval(`for (let i = 0; i < ${times}; i++) ${field(links)}.click()`);
    const says = what => until(`the page says "${what}"`, () => v.eval(`document.querySelector(".settings").innerText.includes(${JSON.stringify(what)})`));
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
    await says("Leave the network after 7 days");
    assert.deepEqual(await v.eval("saw.limit"), ["0", "168"]);
    // Three times, before the first is saved.
    await tick(3);
    await until("the node has the last one", () => n.askLinks);
    await says("Members are asked how they reach each other");
    assert.equal(n.askLinks, true);
    assert.deepEqual(await v.eval("saw.links"), [false, true]);
    // One that is refused goes back to the one that was saved before it, also when the page has not heard of that yet.
    await v.eval("saw.limit.length = 0; look()");
    await pick(24);
    await until("the node has a day", () => n.limitHours === 24);
    await pick(720);
    await says("Not that long.");
    await says("Leave the network after 1 day");
    assert.deepEqual(await v.eval("saw.limit"), ["168", "24", "720", "24"]);
    await m.close();
  });

  side("console: a choice that waits for the one before it is not sent any more once somebody has signed out", async () => {
    const m = await startMock({ quick: true }), v = await visit(m, "/console/"), n = m.state.networks[0];
    await signIn(v, "admin");
    await v.click("office");
    await v.settings("Machines out of touch");
    await v.eval(`(() => { const real = window.fetch; window.sent = []; window.fetch = async (path, o) => {
      const hours = o?.body?.includes("limitHours") && JSON.parse(o.body).limitHours, r = await real(path, o);
      if (hours) { sent.push(hours); if (hours === 168) { await new Promise(r => { window.release = r; }); window.answered = true; } }
      return r;
    }; })()`);
    for (const hours of [168, 24]) await v.eval(`typeInto(${field(`limit-${n.id}`)}, "${hours}", "change")`);
    await until("the node has the first", () => n.limitHours === 168);
    await v.click("Sign out");
    await v.sees("You are signed out.");
    await signIn(v, "admin");
    await v.sees("Leave the network after 7 days");
    // What is chosen now has nothing to do with the choices of before, whose answer is still on its way.
    await v.settings("Machines out of touch");
    await v.eval(`typeInto(${field(`limit-${n.id}`)}, "720", "change")`);
    assert.equal(n.limitHours, 168);
    await v.eval("release()");
    await until("the first is answered", () => v.eval("window.answered"));
    await until("the node has what was chosen after signing in again", () => n.limitHours === 720);
    await v.sees("Leave the network after 30 days");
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
    await v.click("More about laptop");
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
    await v.click("More about laptop");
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
    const v = await visit(m, "/console/"), note = what => v.eval(`(id => document.getElementById(id)${what})([...document.querySelectorAll("label")].find(x => x.innerText === "Private note")?.htmlFor)`);
    const more = async net => { await v.to(`/console/hosted/${net.id}`); await until(net.name, () => v.eval(`document.querySelector("h1")?.innerText.includes("${net.name}")`)); const shown = await until("its row", () => v.eval(`document.querySelector('[aria-label="More about laptop"]')?.ariaExpanded`)); if (shown === "false") await v.click("More about laptop"); await v.sees("Private note"); };
    await signIn(v, "admin");
    await v.sees("shed");
    await more(one);
    await v.type("Private note", "only in the shed");
    await more(two);
    assert.equal(await note(".value"), "");
    await v.type("Private note", "only in the barn");
    await v.click("Save note");
    await until("the note", () => there.description === "only in the barn");
    assert.equal(here.description, "");
    await more(one);
    assert.equal(await note(".value"), "only in the shed", "it is still there");
    await m.close();
  });

  side("console: a controller that another one has overtaken says what differs, and goes on with either", async () => {
    const m = await startMock({}), v = await visit(m, "/console/"), n = m.state.networks[0];
    n.rival = { revision: 9e12, signed: Date.now() - 3600000, known: true, changes: ["Let <b>carol</b> in, as 10.77.0.3"] }; n.copiedAt = Date.now() - 86400000;
    await signIn(v, "admin");
    await v.click("office");
    await v.sees("has signed something newer.");
    await v.sees("Let <b>carol</b> in, as 10.77.0.3");
    await v.sees("That was 1 h ago");
    await v.lacks("comes from a copy");
    await v.lacks("[object");
    await look(v, "console-rival");
    // Who comes to change a setting has to hear why that is not possible.
    await v.settings();
    await v.sees("Nothing can be changed here until an admin of all networks says how to go on");
    await look(v, "console-rival-settings");
    await v.eval("document.querySelector('p.notice a').click()");
    await v.sees("That was 1 h ago");
    await v.click("Go on with what the other one has");
    await v.sees("This controller takes over all of it.");
    await v.click("Yes, go on");
    await notes(v, "This controller goes on, with all that the other one had.");
    assert.equal(n.wentOn, "theirs");
    await v.sees("comes from a copy that was made");
    await v.lacks("[object");
    await m.close();
  });

  side("console: a network says what happens when its controller is stolen, how to name a handover key, and shows who has not followed", async () => {
    const m = await startMock({}), v = await visit(m, "/console/"), n = m.state.networks[0];
    await signIn(v, "admin");
    await v.click("office");
    await v.settings();
    await v.sees("No handover key");
    await v.sees("Every machine would have to join a new network");
    assert.deepEqual(await v.eval("[...document.querySelectorAll('.settings .state')].map(e => e.className)"), ["state bad"], "all else is well, so nothing else is red");
    await v.settings("If the controller is lost");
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
    await v.lacks("No handover key");
    await v.lacks("vein net handover");
    await v.lacks("Handed over");
    // This controller has taken it over, and one member is off.
    n.handovers = 1; n.members[0].notFollowed = true; n.revision++;
    await v.sees("Handed over once");
    await v.people();
    await v.sees("1 member has not followed yet.");
    await v.sees("Has not followed yet");
    await look(v, "console-to-follow");
    // And another one went the other way. The page asks for that when it starts.
    m.state.handed = [{ id: "0123456789abcdefgh00", name: "attic", controller: "zyxwvtsrqpnmkjhg" }];
    const fresh = await visit(m, "/console/");
    await signIn(fresh, "admin");
    await fresh.sees("Another node controls these now.");
    await fresh.sees("zyxwvtsrqpnmkjhg");
    await look(fresh, "console-handed-over");
    await m.close();
    // A viewer reads it, and an older node does not have it.
    const o = await startMock({}), w = await visit(o, "/console/");
    await signIn(w, "viewer");
    await w.click("office");
    await w.settings();
    await w.sees("No handover key");
    await w.sees("Whoever runs the machine of the controller can make one.");
    await w.lacks("vein net handover");
    await o.close();
    const x = await startMock({ old: true, access: "full" }), u = await visit(x, "/console/");
    await signIn(u, "admin");
    await u.click("office");
    await u.settings();
    await u.sees("Delete the network");
    await u.lacks("handover key");
    await x.close();
  });

  side("console: an open network says how long a silent stranger stays, and a private one does not", async () => {
    const m = await startMock({}), v = await visit(m, "/console/"), n = m.state.networks.find(x => x.name === "cameras"), guest = n.members[0];
    await signIn(v, "admin");
    await v.click("office");
    await v.settings("Who gets in");
    await v.sees("Machines you approve");
    await v.lacks("Keep the place of a silent machine");
    await v.to(`/console/hosted/${n.id}/settings`);
    await v.sees("cameras");
    await v.settings("Who gets in");
    await v.sees("Keep the place of a silent machine");
    const pick = `document.getElementById("stay-${n.id}")`, choose = x => v.eval(`(e => { typeInto(e, "${x}", "change"); })(${pick})`);
    assert.deepEqual(await v.eval(`[...${pick}.options].map(o => o.textContent)`), ["For 1 day", "For 7 days", "For 30 days", "For 90 days", "For 365 days", "For ever"]);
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
    await until("36 hours", async () => await v.eval(`${pick}.value`) === "36" && (await v.eval(`${pick}.options[0].textContent`)) === "For 36 hours");
    await v.people();
    await v.click(`More about ${guest.address}`);
    await v.sees("The network was open when it came");
    await m.close();
  });

  side("console: groups, a network that closes, and trying a rule out before it is saved", async () => {
    const m = await startMock({}), n = m.addNetwork("shed", "10.55.0.0/24"), box = "Rules, one on each line", text = () => v.eval(`${field(`text-${n.id}`)}.value`);
    const [laptop, nas] = ["laptop", "nas"].map((name, i) => m.addMember(n, { name, authorized: true, ip: n.range.at + 2 + i, on: true }));
    const v = await visit(m, "/console/");
    await signIn(v, "admin");
    await v.click("shed");
    await v.settings("Groups");
    for (const name of ["laptops", "servers"]) { await v.type("New group", name); await v.click("Add group"); await until(name, () => n.groups?.includes(name)); }
    await v.people();
    await v.click("More about laptop");
    await v.click("@laptops");
    await until("a laptop", () => laptop.groups?.includes("laptops"));
    await v.click("More about laptop");
    await v.click("More about nas");
    await v.click("@servers");
    await until("a server", () => nas.groups?.includes("servers"));
    await v.click("More about nas");
    await v.settings("Rules");
    // The choice writes the last line, and nothing is saved by it.
    await v.click("Nobody reaches anybody until a rule allows it");
    assert.deepEqual([await text(), n.rules], ["drop", []]);
    await v.type(box, "# ssh\n\naccept tcp from @laptops to @servers dport 22\ndrop");
    const attempt = async (from, to, port) => { await v.type("From machine", from); await v.type("To machine", to); await v.type("Port", port); await v.click("Try it"); };
    await v.sees("which are not saved yet");
    await attempt("laptop", "nas", "22");
    await v.sees("Line 3 decides: accept tcp from @laptops to @servers dport 22");
    await look(v, "console-groups");
    await attempt("nas", "laptop", "22");
    await v.sees("Line 4 decides: drop");
    await v.lacks("Line 3 decides");
    await attempt("nobody", "laptop", "22");
    await v.sees("No member has this name or address.");
    assert.deepEqual(n.rules, []);
    await v.click("Save rules");
    await until("the rules", () => n.rules.length === 2);
    await v.sees("Nobody reaches anybody, except for 1 rule");
    // The first line that fits everything counts, and what comes after it does nothing.
    const { rules } = n;
    for (const [now, says] of [[["drop udp", "accept", "drop"], "Everybody reaches everybody, except for 1 rule"], [["drop"], "Nobody reaches anybody"], [[], "Everybody reaches everybody"], [["accept"], "Everybody reaches everybody"], [["accept tcp dport 443"], "Everybody reaches everybody"], [["accept tcp dport 443", "drop udp", "drop"], "Nobody reaches anybody, except for 1 rule"]]) {
      n.rules = now; n.revision++;
      await until(says, async () => (await v.eval("document.getElementById('rules').nextElementSibling.innerText")).trim() === says);
    }
    n.rules = rules; n.revision++;
    await v.sees("Nobody reaches anybody, except for 1 rule");
    // Another name goes into the rules too. One that a rule names stays.
    await v.click("@servers, change the name of the group servers");
    await v.type("The name of the group servers", "machines");
    await v.key(...ENTER);
    await until("the name", () => n.rules[0].includes("@machines") && nas.groups[0] === "machines");
    await v.click("Remove the group machines");
    await v.sees("1 machine is in @machines, and loses it.");
    await v.click("Remove the group");
    await v.sees("A rule names this group");
    await v.click("Everybody reaches everybody");
    assert.equal(await text(), "accept tcp from @laptops to @machines dport 22");
    // Without the last line the answer has to pass by itself.
    await v.type(box, "drop tcp sport 22");
    await attempt("laptop", "nas", "22");
    await v.sees("It arrives, but no answer comes back");
    await v.click("Networks");
    await v.type("Name", "vault");
    await v.click("Nobody reaches anybody until a rule allows it");
    await v.click("Make the network");
    await until("the closed network", () => m.state.networks.some(x => x.name === "vault" && x.rules.length === 1 && x.rules[0] === "drop"));
    await m.close();
  });

  side("console: a change that a member is too old for names it first, and is made only when somebody insists", async () => {
    const m = await startMock({}), n = m.addNetwork("shed", "10.55.0.0/24"), box = "Rules, one on each line";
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
    await v.click("Leave them behind");
    await until("the rules", () => n.rules.length === 1);
    await v.lacks("would lose the network");
    await v.people();
    await v.sees("Its Vein is too old");
    n.rules = []; n.revision++;
    await v.lacks("Its Vein is too old");
    await v.settings();
    await v.type(box, "drop tcp dport 22");
    await v.click("Save rules");
    await v.sees("would lose the network");
    assert.deepEqual(n.rules, []);
    await m.close();
  });

  side("console: what somebody else saves meanwhile is shown, and not replaced without a question", async () => {
    const m = await startMock({}), n = m.state.networks[0], nas = n.members[0], v = await visit(m, "/console/"), change = f => { f(); n.revision++; };
    await signIn(v, "admin");
    await v.click("office");
    await v.settings("Rules", "Name", "Names", "Routes");
    await v.type("Rules, one on each line", "accept tcp dport 443");
    change(() => { n.rules = ["drop tcp dport 22", "drop udp dport 53"]; });
    await v.sees("Somebody else has changed this while you were typing.");
    await v.sees("drop udp dport 53");
    await look(v, "console-meanwhile");
    await v.click("Save rules");
    await v.sees("This is not saved yet.");
    assert.deepEqual(n.rules, ["drop tcp dport 22", "drop udp dport 53"]);
    await v.click("Take the new one");
    await v.lacks("Somebody else has changed this");
    assert.equal(await v.eval(`${field(`text-${n.id}`)}.value`), "drop tcp dport 22\ndrop udp dport 53");
    // Right before the save, when the page cannot know of it yet.
    await v.type("Rules, one on each line", "accept tcp dport 443");
    n.rules = ["drop tcp dport 25"];
    await v.click("Save rules");
    await v.sees("This is not saved yet.");
    assert.deepEqual(n.rules, ["drop tcp dport 25"]);
    await v.click("Replace it with mine");
    await until("the rules", () => n.rules[0] === "accept tcp dport 443");
    await v.lacks("Somebody else has changed this");
    // The same for the other forms. What is not changed in a form is not sent.
    await v.type("Description", "mine");
    change(() => { n.description = "theirs"; n.mtu = 1400; });
    await v.sees("theirs");
    await v.click("Replace it with mine");
    await until("the description", () => n.description === "mine");
    assert.equal(n.mtu, 1400);
    await v.type("Domain", "mine.example");
    await v.type("Name servers", "10.77.0.2");
    change(() => { n.dns = { domain: "theirs.example", servers: ["10.77.0.3"] }; });
    await v.sees("theirs.example");
    await v.click("Take the new one");
    assert.equal(await v.eval(`${field(`domain-${n.id}`)}.value`), "theirs.example");
    // A route is added to those that are there now.
    await v.type("To", "192.168.60.0/24");
    n.routes = [{ target: "192.168.50.0/24", via: "10.77.0.2" }];
    await v.key(...ENTER);
    await until("both routes", () => n.routes.map(r => r.target).join() === "192.168.50.0/24,192.168.60.0/24");
    n.routes.push({ target: "192.168.70.0/24", via: null });
    await v.click("Remove the route to 192.168.50.0/24");
    await until("only that one is gone", () => n.routes.map(r => r.target).join() === "192.168.60.0/24,192.168.70.0/24");
    // A name where it stands, and a note.
    await v.people();
    await v.click("nas, change the name");
    await v.send("Input.insertText", { text: "mine" });
    change(() => { nas.name = "theirs"; });
    await v.sees("Somebody else has changed it to “theirs”.");
    await look(v, "console-meanwhile-name");
    await v.key(...ENTER);
    await v.sees("Yours is not saved.");
    assert.equal(nas.name, "theirs");
    await v.click("Replace it");
    await until("the name", () => nas.name === "mine");
    await v.click("mine, change the name");
    await v.send("Input.insertText", { text: "other" });
    nas.name = "third";
    await v.key(...ENTER);
    await v.click("Take the new one");
    await v.sees("third");
    assert.equal(nas.name, "third");
    await v.click("More about third");
    await v.type("Private note", "mine");
    nas.description = "theirs";
    await v.click("Save note");
    await v.sees("This is not saved yet.");
    await v.click("Take the new one");
    assert.equal(nas.description, "theirs");
    await v.click("Name");
    await m.close();
  });

  side("console: what was typed is not lost without a word", async () => {
    const m = await startMock({}), n = m.state.networks[0], nas = n.members[0], v = await visit(m, "/console/");
    await signIn(v, "admin");
    await v.click("office");
    await v.settings("Rules");
    await v.type("Rules, one on each line", "drop tcp dport 23");
    v.stay = true;
    await v.eval("location.reload()");
    await until("the browser asks", () => v.asked === 1);
    assert.equal(await v.eval(`${field(`text-${n.id}`)}.value`), "drop tcp dport 23");
    v.stay = false;
    await v.click("Sign out");
    await v.sees("You have typed something that is not saved.");
    await look(v, "console-sign-out");
    await v.click("Cancel");
    assert.equal(m.state.sessions.size, 1);
    // The Back button leaves a field without a word.
    await v.people();
    await v.click("nas, change the name");
    await v.send("Input.insertText", { text: "storage" });
    await v.eval("history.back()");
    await v.sees("Machines out of touch");
    await until("the name is saved", () => nas.name === "storage");
    await v.click("Networks");
    await v.click("office");
    await v.click("storage, change the name");
    await v.send("Input.insertText", { text: "x".repeat(64) });
    await v.eval("history.back()");
    await v.sees("The networks of this controller");
    await until("it says that it is not", async () => /^Not done: A name has 1 to 63 bytes/.test(await v.eval("document.getElementById('note').innerText")));
    await v.click("office");
    await v.sees("A name has 1 to 63 bytes");
    assert.equal(await v.eval(`${field(`name-${n.id}-${nas.address}`)}.value.length`), 64, "it is still there, with what is wrong");
    await v.type("The name", "in the attic");
    await v.settings();
    await until("that one is saved", () => nas.name === "in the attic");
    // Somebody makes a viewer of this admin, who then clicks.
    const at = await v.spot("Save rules");
    m.state.users.get("admin").role = "viewer";
    await sleep(600);
    // Once: the button is gone when the answer comes.
    await v.press(at);
    await v.sees("You are a viewer now.");
    await v.sees("drop tcp dport 23");
    await v.sees("Rules, office");
    await v.lacks("Save rules");
    assert.deepEqual(n.rules, []);
    await look(v, "console-demoted");
    await v.eval("navigator.clipboard.writeText = async text => { window.copied = text; }");
    await v.click("Copy the text of Rules, office");
    assert.equal(await v.eval("window.copied"), "drop tcp dport 23");
    await v.click("Close this notice");
    await v.lacks("You are a viewer now.");
    const asked = v.asked;
    await v.eval("location.reload()");
    await v.sees("Signed in as admin");
    assert.equal(v.asked, asked, "nothing is unsaved, so the browser asks nothing");
    await v.click("Sign out");
    await v.sees("You are signed out.");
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
    await v.click("Delete… the network");
    await v.type("ID of the network to delete", "");
    await v.click("Delete it for good");
    await v.sees("Type the ID of this network first.");
    await v.type("ID of the network to delete", blank.id);
    await v.click("Delete it for good");
    await until("it is deleted", () => !m.state.networks.includes(blank));
    await v.click("office");
    await v.click(`More about ${"W".repeat(63)}`);
    await v.click("Put out and ignored (2)");
    await v.click(`Forget ${"M".repeat(63)}`);
    assert(await v.eval(`${field(`more-${n.id}-${n.members[1].address}`)}.getAttribute("aria-label") === "More about ${n.members[1].address}"`));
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
    await v.settings("Name", "Who gets in", "Groups", "Routes", "Names", "IPv4 range", "Broadcasts and MTU", "Connections", "Machines out of touch", "If the controller is lost", "Changes", "Rules");
    await v.type("Rules, one on each line", "accept tcp");
    n.rules = [`drop ${"tcp ".repeat(200).trim()}`]; n.revision++;
    await v.sees("Somebody else has changed this");
    await narrow();
    await look(v, "console-long-settings");
    await v.click("Take the new one");
    // Lines stay lines: in what is shown, in the field, and in what is saved.
    await v.type("Description", "first line\nsecond line");
    await v.click("Save");
    await until("two lines", () => n.description === "first line\nsecond line");
    await until("they are shown", async () => (await v.eval("document.querySelector('.settings .lines').innerText")) === "first line\nsecond line");
    assert.equal(await v.eval(`${field(`about-${n.id}`)}.value`), "first line\nsecond line");
    await v.people();
    await until("they are shown there too", async () => (await v.eval("document.querySelector('.head .lines').innerText")) === "first line\nsecond line");
    await v.click("All networks");
    await v.sees("Make a network");
    assert(!(await v.text()).includes("\ufffd"));
    await m.close();
  });

  side("the page of one's own in CONSOLE.md works when it is copied as it is", async () => {
    const text = readFileSync(join(import.meta.dirname, "../../../docs/CONSOLE.md"), "utf8"), part = text.slice(text.indexOf("## Your own page"));
    const block = kind => new RegExp("```" + kind + "\n([^]*?)```").exec(part)[1], dir = mkdtempSync(join(tmpdir(), "vein-own-"));
    try {
      writeFileSync(join(dir, "index.html"), block("html"));
      writeFileSync(join(dir, "app.js"), block("js"));
      const own = await startMock({ ui: dir });
      for (const path of ["/", "/some/place"]) {
        const u = await visit(own, path);
        await u.sees("Sign in to the console");
        await signIn(u, "viewer");
        await until("the networks", async () => (await u.eval("document.body.innerText")).includes("office: 12 in, 2 waiting"));
        assert.equal(await u.path(), path);
      }
      await own.close();
    } finally { rmSync(dir, { recursive: true }); }
  });

  side("the example of a UI of one's own", async () => {
    const own = await startMock({ quick: true, ui: join(import.meta.dirname, "../../example") }), n = own.state.networks[0];
    const u = await visit(own, "/");
    await u.sees("Sign in to the console");
    assert.equal(await u.path(), "/console/login?to=%2F");
    await signIn(u, "admin");
    const text = what => until(what, async () => (await u.eval("document.body.innerText")).includes(what));
    await text("office");
    assert.equal(await u.path(), "/");
    await u.click("office");
    const wait = n.members.find(m => !m.authorized && !m.ignored && !m.ip);
    await text(wait.address);
    await look(u, "example");
    await u.click(`Allow ${wait.address}`);
    await until("it is in", () => wait.authorized);
    await u.click("Put out laptop of Ada");
    await until("it is out", () => !n.members.find(m => m.name === "laptop of Ada").authorized);
    await text("<img src=x onerror=alert(1)>");
    assert.equal(await u.eval("document.images.length"), 0);
    // One click for each, also when it was meant as two. The next row has moved up by then.
    n.members.push({ ...wait, address: own.state.word(16), authorized: false, ip: 0, name: "one" }, { ...wait, address: own.state.word(16), authorized: false, ip: 0, name: "two" });
    await text("two");
    await u.twice("Allow one");
    await until("it is in", () => n.members.find(m => m.name === "one").authorized);
    assert.equal(n.members.find(m => m.name === "two").authorized, false);
    // Its message goes when what it says is over.
    own.state.down = true;
    await text("the node does not answer");
    own.state.down = false;
    await until("the message goes", async () => await u.eval("document.getElementById('message').textContent") === "");
    own.state.sessions.clear();
    await u.sees("Sign in to the console", 15000);
    assert.equal(await u.path(), `/console/login?to=${encodeURIComponent(`/#${n.id}`)}`);
    await signIn(u, "viewer");
    await until("it is back at the same network", async () => await u.path() === `/#${n.id}`);
    await u.click("Put out nas");
    await text("a viewer changes nothing");
    // A link to a place in it, for somebody who has to log in first.
    for (const place of [`/#${n.id}`, "/networks/x?tab=members#y"]) {
      const v = await visit(own, place);
      await v.sees("Sign in to the console");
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
    await v.sees("These are the first 200 of 1000.");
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
    await v.click("machine 500, change the name");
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
    await v.sees("These are the first 200 of 10000.");
    // With so many something is always new, and the list is long. So the page takes its time to ask for it, but for what it has changed itself.
    const lists = () => v.requests.filter(r => r.url.endsWith(`/controller/network/${n.id}/member`)).length;
    asked = lists();
    for (let i = 0; i < 6; i++) { n.revision++; await sleep(1000); }
    assert(lists() <= asked + 1, "not every time");
    asked = lists();
    await v.click("machine 100, change the name");
    // It comes first by its name, so it stays among those that are shown.
    await v.send("Input.insertText", { text: "a laptop" });
    await v.key(...ENTER);
    await v.sees("a laptop");
    assert(lists() > asked, "and now at once");
    await v.click("Show 2000");
    await v.sees("These are the first 2000 of 10000. For another one, type a part of its name or address above.");
    await until("the first new row has the focus", () => v.eval("document.querySelectorAll('.people .m-name')[200].closest('tr').contains(document.activeElement)"));
    assert.equal(await v.eval("document.querySelectorAll('.people .m-name').length"), 2000);
    await v.eval(`typeInto(${field(`find-${n.id}`)}, "machine 9876")`);
    await v.sees("1 of 10000");
    assert.equal(await v.eval("document.querySelectorAll('.people .m-name').length"), 1);
    // Another range changes the address of each of them. What few there are of comes first, and all can be read before anybody goes on.
    n.dns.servers = [ipText(n.members[3].ip)];
    await v.settings("IPv4 range");
    await v.type("IPv4 range", "10.128.0.0/16");
    await v.click("See what changes");
    await v.sees("What 10.128.0.0/16 changes");
    assert((await v.eval("document.querySelector('.look tbody tr').innerText")).startsWith("Name server"), "not behind ten thousand machines");
    const all = n.members.filter(m => m.ip).length + 1, last = n.members[9999], line = `${last.name}: ${ipText(last.ip)} \u2192 ${ipText(ipNumber("10.128.0.0") + last.ip - n.range.at)}`;
    await v.click(`All ${all} as text`);
    const text = await until("the text", () => v.eval("document.querySelector('.look pre')?.innerText"));
    assert.equal(text.trim().split("\n").length, all);
    assert(text.includes(line), line);
    await v.click("Show 2000");
    await v.sees(`These are the first 2000 of ${all}.`);
    assert.equal(await v.eval("document.activeElement.id"), `range-look-${n.id}`, "nothing in these rows takes the focus, so it is at their heading");
    await big.close();
  });
  done();
}
