// What tools/page_test.mjs checks of the page as `vein console` serves it. The console is played by mock_console.mjs, so
// this is about the page alone: node/console_tests.blood and node/api_tests.blood have the other side.
import { join } from "node:path";
import assert from "node:assert/strict";
import { startMock } from "./mock_console.mjs";

const PASSWORD = "open sesame";
const TAB = ["Tab", 9], ENTER = ["Enter", 13], ESCAPE = ["Escape", 27];

export async function consoleTests({ b, tab, look, test, until, sleep, AUDIT }) {
  const mock = await startMock({}), { state } = mock;
  const tabs = [];
  const visit = async (m, path) => { const t = await tab(b, `${m.url}${path}`); tabs.push(t); return t; };
  const signIn = async (t, user, password = PASSWORD) => { await t.type("Name", user); await t.type("Password", password); await t.key(...ENTER); };
  const office = () => state.networks.find(n => n.name === "office");
  const member = name => office().members.find(m => m.name === name);
  const field = id => `document.getElementById(${JSON.stringify(id)})`;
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
    assert.equal(await t.path(), "/console/");
  });

  await test("console: after a login it goes back only to a place on this site", async () => {
    const places = { "/": "/console/", "/console/#users": "/console/#users", "//example.com/": "/console/", "/\\example.com": "/console/", "https://example.com/": "/console/", "/%09/example.com": "/console/", "/a/..//example.com/": "", "javascript:alert(1)": "/console/", "/\t/example.com": "/console/" };
    for (const [to, there] of Object.entries(places)) {
      const v = await visit(mock, `/console/login?to=${encodeURIComponent(to)}`);
      await v.sees("Sign in to the console");
      await signIn(v, "viewer");
      await until(`to ${to}`, async () => { const at = await v.eval("location.href").catch(() => ""); return at.startsWith(mock.url) && !at.includes("/login"); });
      if (there) { await v.sees("Signed in as viewer"); assert.equal(await v.path(), there, to); }
      assert(v.requests.every(r => r.url.startsWith(mock.url)), `${to} leads nowhere else`);
    }
  });

  await test("console: a token for the controller only sees that, and never asks for more", async () => {
    await t.sees("office");
    const nav = await t.eval("[...document.querySelectorAll('nav a')].map(a => a.innerText.split('\\n')[0])");
    assert.deepEqual(nav, ["Networks", "Peers", "The controller", "Users", "Your account"]);
    assert(state.asked.length > 0 && state.asked.every(a => /^GET \/(status|peer|controller\/network)/.test(a)), state.asked.join());
    await t.go(`${mock.url}/console/#arteries`);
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
    await t.sees("Tell it how to find this controller.");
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
    for (const word of ["Direct", "Through a heart", "Online", "Offline", "Bridge", "In the cellar, second shelf", "198.51.100.1:40000"]) await t.sees(word);
    assert.match(await t.text(), /Offline, (\d+ (min|h)|1 day|\d+ days) ago/);
    assert.equal(await t.eval("[...document.images].filter(i => !i.src.endsWith('/icon.svg')).length"), 0, "a name is text");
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
    await t.click(`Allow ${first.address}`);
    await t.sees("One machine waits for approval");
    assert.equal(first.authorized, true);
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
    await t.click("Put out and ignored (1)");
  });

  await test("console: a name is changed where it stands, by Enter or by leaving it", async () => {
    const nas = member("nas"), print = member("print server");
    await t.click("nas, change the name");
    assert.deepEqual(await t.eval("(e => [e.id, e.value, e.selectionStart, e.selectionEnd])(document.activeElement)"), [`name-${nas.address}`, "nas", 0, 3]);
    await t.send("Input.insertText", { text: "storage" });
    await t.key(...ENTER);
    await until("it is saved", () => nas.name === "storage");
    await until("the focus is on the name again", async () => await t.eval("document.activeElement.id") === `name-${nas.address}-show`);
    await t.click("print server, change the name");
    await t.send("Input.insertText", { text: "printer" });
    await t.key(...TAB);
    await until("leaving saves it", () => print.name === "printer");
    await t.click("printer, change the name");
    await t.send("Input.insertText", { text: "nonsense" });
    await t.key(...ESCAPE);
    await t.lacks("nonsense");
    assert.equal(await t.eval("document.activeElement.id"), `name-${print.address}-show`);
    assert.equal(print.name, "printer");
    // An error stays with its row, also when the person has gone on to another one.
    await t.click("printer, change the name");
    await t.send("Input.insertText", { text: "x".repeat(64) });
    await t.click("storage, change the name");
    await t.sees("A name has 1 to 63 bytes");
    assert.equal(await t.eval("document.activeElement.id"), `name-${nas.address}`);
    assert.equal(await t.eval(`${field(`name-${print.address}`)}.value.length`), 64);
    await look(t, "console-in-place");
    await t.key(...ESCAPE);
    await t.eval(`${field(`name-${print.address}`)}.focus()`);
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
    await t.go(`${mock.url}/console/#hosted/${office().id}`);
    await t.sees("laptop of Ada");
    assert.equal(await t.eval("document.querySelector('[aria-sort]').innerText"), "Status");
    await t.type("Find a member", "ATTIC");
    await t.sees("2 of 15");
    assert.deepEqual((await names(t)).sort(), ["router attic", "storage"]);
    await t.type("Find a member", "nobody");
    await t.sees("No member has that");
    await t.type("Find a member", "");
    await t.eval(`${field(`find-${office().id}`)}.value = "", ${field(`find-${office().id}`)}.dispatchEvent(new Event("input"))`);
    await t.click("Address");
    await t.click("Name");
  });

  await test("console: how to add a machine, for each system", async () => {
    const id = office().id, artery = state.arteries[0];
    await t.click("Add a machine");
    await t.sees(`sudo vein graft ${artery.id} ${artery.seeds[0]}`);
    await t.sees(`sudo vein join ${id}`);
    await t.eval("navigator.clipboard.writeText = async text => { window.copied = text; }");
    await t.eval(`document.getElementById("copy-graft-${artery.id}").click()`);
    assert.equal(await t.eval("window.copied"), `sudo vein graft ${artery.id} ${artery.seeds[0]}`);
    // Over plain HTTP from another machine there is no clipboard for scripts.
    await t.eval("Object.defineProperty(navigator, 'clipboard', { value: undefined }); document.execCommand = what => { window.copied = what + ' ' + document.activeElement.value; return true; }");
    await t.eval("document.getElementById('copy-join').click()");
    assert.equal(await t.eval("window.copied"), `copy sudo vein join ${id}`);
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
    state.arteries = [{ id: good[0].id, seeds: ["$(reboot)@192.0.2.1:1", `${state.key}@192.0.2.1:9797;reboot`] }, { id: "x; reboot", seeds: good[0].seeds }];
    await t.go("about:blank");
    await t.go(`${mock.url}/console/#hosted/${id}`);
    await t.click("Add a machine");
    await t.sees("This controller is on no artery");
    assert(!(await t.text()).includes("reboot"));
    await look(t, "console-no-artery");
    state.arteries = good;
  });

  await test("console: the settings of a network", async () => {
    const n = office();
    await t.type("Description", "Ask Grace");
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
    await t.click("Anyone with the network ID");
    await until("they are saved", () => !n.enableBroadcast && !n.private);
    await t.click("Machines you approve");
    await until("it is private", () => n.private);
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

  await test("console: a login that ends takes nothing of what was typed", async () => {
    const n = office();
    await t.type("Description", "half a tho");
    await t.click("printer, change the name");
    await t.send("Input.insertText", { text: "half a na" });
    state.sessions.clear();
    await t.sees("Your login has ended.");
    assert.equal(await t.eval("document.querySelectorAll('.people, nav').length"), 0);
    assert.equal(await t.eval(`${field("login-user")}.value`), "admin");
    await look(t, "console-login-again");
    await t.type("Password", PASSWORD);
    await t.key(...ENTER);
    await t.sees("Access and name");
    const print = member("printer");
    assert.deepEqual(await t.eval(`[${field(`about-${n.id}`)}.value, ${field(`name-${print.address}`)}.value]`), ["half a tho", "half a na"]);
    // And when it ends just before something is sent.
    await t.eval(`${field(`name-${print.address}`)}.focus()`);
    state.sessions.clear();
    await t.key(...ENTER);
    await t.sees("Your login has ended.");
    assert.equal(print.name, "printer");
    await t.type("Password", PASSWORD);
    await t.key(...ENTER);
    await t.sees("Your login had ended, so this was not done.");
    await t.eval(`${field(`name-${print.address}`)}.focus()`);
    await t.key(...ENTER);
    await until("it is saved now", () => print.name === "half a na");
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
    await t.click("Suggest one");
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
    await t.type("Password you have now", "wrong");
    await t.type("New password", "new and longer");
    await t.type("New password again", "new and langer");
    await t.click("Change the password");
    await t.sees("The two new passwords are not the same.");
    await t.type("New password again", "new and longer");
    await t.key(...ENTER);
    await t.sees("The current password is wrong.");
    await look(t, "console-account");
    await t.type("Password you have now", PASSWORD);
    await t.key(...ENTER);
    await until("it is changed", () => state.users.get("admin").password === "new and longer");
    await t.sees("You are signed in as admin");
    await until("the fields are empty", async () => await t.eval(`${field("own-now")}.value + ${field("own-next")}.value`) === "");
    await t.click("Sign out");
    await t.sees("You are signed out.");
    assert.equal(state.sessions.size > 0 && [...state.sessions.values()].includes("admin"), false);
  });

  await test("console: a viewer sees everything and can change nothing", async () => {
    await signIn(t, "viewer");
    await t.sees("Signed in as viewer");
    await t.lacks("Make a network");
    assert(!(await t.eval("document.querySelector('nav').innerText")).includes("Users"));
    office().members.push({ ...office().members[0], address: state.word(16), name: "", ip: 0, authorized: false });
    await t.click("Networks");
    await t.click("office");
    await t.sees("One machine waits for approval");
    await t.sees("drop tcp dport 23");
    await t.sees("office.example");
    await t.click("More about storage");
    await t.sees("Moved to the attic");
    await t.click("Put out and ignored (1)");
    await look(t, "console-viewer");
    const controls = await t.eval("[...document.querySelectorAll('main button, main input, main textarea, main select')].map(e => e.getAttribute('aria-label') || (e.localName === 'select' ? e.id : e.innerText || e.id))");
    for (const c of controls) assert(/^(Copy |More about |Add a machine|Name$|Address$|IPv4 address$|Status$|sort-by|find-|Less)/.test(c), `a viewer has "${c}"`);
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
    await t.click("Anyone with the network ID");
    await t.click("Machines you approve");
    await t.sees("A viewer changes nothing.");
    await t.lacks("Delete this network");
  });

  await test("console: when the node is off, and when the console is", async () => {
    state.down = true;
    await t.sees("The node does not answer.");
    await look(t, "console-node-off");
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

  await test("console: a node from before all this", async () => {
    const old = await startMock({ old: true, access: "full" });
    const o = await visit(old, "/console/");
    await signIn(o, "admin");
    await o.sees("Arteries");
    await o.click("office");
    await o.sees("2 machines wait for approval");
    await o.sees("Dismiss");
    await o.sees("Tell it how to find").catch(() => o.click("Add a machine"));
    await o.sees(`sudo vein graft ${old.state.arteries[0].id} ${old.state.arteries[0].seeds[0]}`);
    const text = await o.text();
    for (const word of ["undefined", "NaN", "null", "MTU", "before it asks", "Private note"]) assert(!text.includes(word), word);
    await o.click("nas, change the name");
    await o.send("Input.insertText", { text: "store" });
    await o.key(...ENTER);
    await until("the name", () => old.state.networks[0].members[0].name === "store");
    await o.type("Name of the network", "bureau");
    await o.key(...ENTER);
    await until("the name of the network", () => old.state.networks[0].name === "bureau");
    await o.sees("bureau");
    await look(o, "console-old-node");
    await o.go(`${old.url}/console/#networks`);
    await o.sees("Networks the controller has joined itself.");
    await old.close();
  });

  await test("console: a thousand members, and only what is new is drawn", async () => {
    const big = await startMock({ members: 1000 }), n = big.state.networks[0];
    const v = await visit(big, "/console/");
    await signIn(v, "admin");
    await v.click("office");
    await v.sees("These are the first 200 of 1000.");
    const count = () => v.eval("new Promise(done => { let n = 0; const o = new MutationObserver(l => { n += l.length; }); o.observe(document.getElementById('app'), { subtree: true, childList: true, attributes: true, characterData: true }); setTimeout(() => { o.disconnect(); done(n); }, 5000); })");
    // How long the page is busy after a key, up to the next picture.
    const key = () => v.eval(`(async () => { const f = ${field(`find-${n.id}`)}, all = []; for (const word of ["m", "ma", "machine 9", "machine 99", "", "x", ""]) { f.value = word; const at = performance.now(); f.dispatchEvent(new Event("input")); all.push(performance.now() - at); await new Promise(r => requestAnimationFrame(() => setTimeout(r))); } return Math.max(...all); })()`);
    const some = { mutations: await count(), key: await key() };
    await v.click("Show all");
    await until("all of them", () => v.eval("document.querySelectorAll('.people .m-name').length === 1000"));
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

  await test("the example of a UI of one's own", async () => {
    const own = await startMock({ ui: join(import.meta.dirname, "../examples/ui") }), n = own.state.networks[0];
    const u = await visit(own, "/");
    await u.sees("Sign in to the console");
    assert.equal(await u.path(), "/console/login");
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
    own.state.sessions.clear();
    await u.sees("Sign in to the console", 15000);
    assert.equal(await u.path(), "/console/login?to=/");
    await signIn(u, "viewer");
    await u.click("office");
    await u.click("Put out nas");
    await text("a viewer changes nothing");
    await own.close();
  });

  for (const x of tabs) assert.deepEqual(x.complaints, [], "the browser complains about nothing");
}
