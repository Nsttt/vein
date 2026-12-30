"""Drives the app as a person does, against two real nodes. test.sh runs this as root in a container. A stand-in for the tray of a
desktop reads the icon and the menu over D-Bus and clicks. The windows are read and used the way a screen reader does that."""

import json
import multiprocessing
import os
import pwd
import re
import signal
import subprocess
import sys
import time
import traceback
import warnings
from collections import namedtuple

import gi

gi.require_version("Atspi", "2.0")
from gi.repository import Atspi, Gio, GLib

USER = "ann"
APP = os.environ.get("APP", "/usr/bin/vein-app")
VEIN = os.environ.get("VEIN_PROGRAM", "/usr/bin/vein")
SHOTS = os.environ.get("SHOTS")
WORK = "/srv/vein"
HOME = f"/home/{USER}"
WATCHER = "org.kde.StatusNotifierWatcher"
ITEM = "org.kde.StatusNotifierItem"
MENU = "com.canonical.dbusmenu"
children = []
passed = 0
# The old names for reading windows are the only ones that Debian 12 has.
warnings.simplefilter("ignore")


def until(what, ask, seconds=20):
    """Waits for `ask` to give something, and lets the stand-ins answer meanwhile."""
    end = time.monotonic() + seconds
    why = None
    while True:
        while GLib.MainContext.default().iteration(False):
            pass
        try:
            got = ask()
            if got:
                return got
            why = None
        except (GLib.Error, AssertionError, LookupError) as e:
            why = e
        if time.monotonic() > end:
            raise AssertionError(f"waited for: {what}" + (f": {why}" if why else ""))
        time.sleep(0.05)


def check(name):
    def run(f):
        global passed
        start = time.monotonic()
        f()
        passed += 1
        print(f"ok    {name} ({time.monotonic() - start:.1f} s)", flush=True)
    return run


class Administrator:
    """The nodes and their administrator are root, and everything else here is the person at the desk. So this stays behind in a
    process of its own before the rest gives up its rights."""

    def __init__(self):
        self.nodes = {}
        self.here, there = multiprocessing.Pipe()
        if os.fork() == 0:
            self.here.close()
            while True:
                try:
                    what, words = there.recv()
                except EOFError:
                    for node in self.nodes.values():
                        node.kill()
                    os._exit(0)
                try:
                    there.send((True, getattr(self, "do_" + what)(*words)))
                except Exception as e:
                    there.send((False, f"{what} {words}: {e}"))
        there.close()

    def __getattr__(self, what):
        def ask(*words):
            self.here.send((what, words))
            good, answer = self.here.recv()
            assert good, answer
            return answer
        return ask

    def do_vein(self, where, *words):
        ran = subprocess.run([VEIN, "--dir", f"{WORK}/{where}", *words], capture_output=True, text=True, timeout=30, cwd=WORK)
        if ran.returncode:
            raise RuntimeError(ran.stderr)
        return ran.stdout.strip()

    def do_start(self, where, *words):
        os.makedirs(WORK, exist_ok=True)
        log = open(f"/tmp/{where}.log", "a+")
        node = self.nodes[where] = subprocess.Popen([VEIN, "--dir", f"{WORK}/{where}", "up", "--port", "0", *words], stderr=log, stdout=log)
        for _ in range(200):
            if node.poll() is not None:
                break
            if subprocess.run([VEIN, "--dir", f"{WORK}/{where}", "status"], capture_output=True).returncode == 0:
                return
            time.sleep(0.05)
        raise RuntimeError(open(log.name).read())

    def do_kill(self, where):
        self.nodes[where].kill()
        self.nodes[where].wait()

    def do_port(self, where):
        return open(f"{WORK}/{where}/port").read().strip()

    def do_move(self, file, to):
        os.rename(file, to)

    def do_use_artery(self, of):
        os.rename(f"{WORK}/{of}.artery", f"{WORK}/ctl/arteries.d/{of}.artery")


# What a screen reader can say of something that is on the screen.
Thing = namedtuple("Thing", "role name text checked focused")


class Eyes:
    """Reads and uses the windows as a screen reader does. The library for that is not to be trusted for longer than one look on Debian 12: it crashes now and
    then when it is told to forget what it has seen, and when it is not, it may never see a window that has just opened. So each look is a process of its own,
    which has seen nothing yet. They come from one that was split off before anything here had threads or a bus."""

    def __init__(self):
        self.here, there = multiprocessing.Pipe()
        if os.fork() == 0:
            self.here.close()
            while True:
                try:
                    what, words = there.recv()
                except EOFError:
                    os._exit(0)
                look = os.fork()
                if look == 0:
                    try:
                        Atspi.init()
                        answer = True, getattr(self, "do_" + what)(*words)
                    except Exception as e:
                        answer = False, str(e)
                    there.send(answer)
                    os._exit(0)
                how = os.waitpid(look, 0)[1]
                if how:
                    there.send((False, f"the look for {what} {words} ended with {os.waitstatus_to_exitcode(how)}"))
        there.close()

    def __getattr__(self, what):
        def ask(*words):
            self.here.send((what, words))
            good, answer = self.here.recv()
            if not good:
                raise LookupError(answer)
            return answer
        return ask

    def do_windows(self):
        return len(list(tops()))

    def do_things(self):
        found = []
        for node in on_screen():
            states, text = node.get_state_set(), node.get_text_iface()
            found.append(Thing(node.get_role_name(), node.get_name() or "", Atspi.Text.get_text(text, 0, -1) if text else None,
                               states.contains(Atspi.StateType.CHECKED), states.contains(Atspi.StateType.FOCUSED)))
        return found

    def do_place(self, role, name):
        at = self.node(role, name).get_component_iface().get_extents(Atspi.CoordType.WINDOW)
        return at.x, at.y, at.width, at.height

    def do_press(self, role, name):
        self.node(role, name).get_action_iface().do_action(0)

    def do_write(self, role, text):
        self.node(role).get_editable_text_iface().set_text_contents(text)

    def node(self, role, name=None):
        for node in on_screen():
            if node.get_role_name() in role and (name is None or node.get_name() == name):
                return node
        raise LookupError(f"no {role[0]} {name}")


class Desktop:
    """A tray that somebody else could have written: it keeps the list, and takes everything from the item and its menu."""

    XML = f"""<node><interface name="{WATCHER}"><method name="RegisterStatusNotifierItem"><arg type="s" direction="in"/></method>
      <property name="IsStatusNotifierHostRegistered" type="b" access="read"/><property name="ProtocolVersion" type="i" access="read"/>
      <signal name="StatusNotifierHostRegistered"/></interface></node>"""

    def __init__(self, bus):
        self.bus, self.items, self.signals, self.host = bus, [], [], True
        self.id = self.name = 0
        bus.signal_subscribe(None, None, None, None, None, Gio.DBusSignalFlags.NONE, self.heard)

    def heard(self, bus, sender, path, interface, signal, words):
        if interface in (ITEM, MENU):
            self.signals.append(signal)

    def start(self, host=True):
        self.items, self.host = [], host
        self.id = self.bus.register_object("/StatusNotifierWatcher", Gio.DBusNodeInfo.new_for_xml(self.XML).interfaces[0], self.call, self.get, None)
        self.name = Gio.bus_own_name_on_connection(self.bus, WATCHER, Gio.BusNameOwnerFlags.NONE, None, None)

    def stop(self):
        Gio.bus_unown_name(self.name)
        self.bus.unregister_object(self.id)
        self.items = []

    def draw(self):
        self.host = True
        self.bus.emit_signal(None, "/StatusNotifierWatcher", WATCHER, "StatusNotifierHostRegistered", None)

    def call(self, bus, sender, path, interface, method, words, call):
        self.items.append(words.unpack()[0])
        call.return_value(None)

    def get(self, bus, sender, path, interface, name):
        return GLib.Variant("b", self.host) if name.startswith("Is") else GLib.Variant("i", 0)

    def ask(self, path, interface, method, words, back):
        return self.bus.call_sync(self.items[-1], path, interface, method, words, GLib.VariantType(back), Gio.DBusCallFlags.NONE, 5000, None).unpack()

    @property
    def item(self):
        return self.ask("/StatusNotifierItem", "org.freedesktop.DBus.Properties", "GetAll", GLib.Variant("(s)", (ITEM,)), "(a{sv})")[0]

    @property
    def menu(self):
        """Every entry as {"path / to / it": (number, properties)}, with the label as a person sees it."""
        found = {}

        def walk(entry, above):
            number, facts, below = entry
            name = above + re.sub("_(.)", r"\1", facts.get("label", ""))
            if number and facts.get("type") != "separator":
                found[name] = (number, facts)
            for each in below:
                walk(each, name + " / " if number else "")
        walk(self.ask(self.item["Menu"], MENU, "GetLayout", GLib.Variant("(iias)", (0, -1, [])), "(u(ia{sv}av))")[1], "")
        return found

    def click(self, entry):
        number, facts = self.menu[entry]
        assert facts.get("enabled", True), f"{entry} cannot be clicked"
        self.ask(self.item["Menu"], MENU, "Event", GLib.Variant("(isvu)", (number, "clicked", GLib.Variant("i", 0), 0)), "()")


class Portal:
    """Says whether the desktop is dark, as GNOME, Plasma and others do."""

    NAME, PATH, SETTINGS = "org.freedesktop.portal.Desktop", "/org/freedesktop/portal/desktop", "org.freedesktop.portal.Settings"
    XML = f"""<node><interface name="{SETTINGS}"><method name="Read"><arg type="s" direction="in"/><arg type="s" direction="in"/><arg type="v" direction="out"/></method>
      <method name="ReadAll"><arg type="as" direction="in"/><arg type="a{{sa{{sv}}}}" direction="out"/></method>
      <property name="version" type="u" access="read"/><signal name="SettingChanged"><arg type="s"/><arg type="s"/><arg type="v"/></signal></interface></node>"""
    WHERE = ("org.freedesktop.appearance", "color-scheme")

    def __init__(self, bus, scheme):
        self.bus, self.scheme = bus, scheme
        self.id = bus.register_object(self.PATH, Gio.DBusNodeInfo.new_for_xml(self.XML).interfaces[0], self.call, lambda *_: GLib.Variant("u", 1), None)
        self.name = Gio.bus_own_name_on_connection(bus, self.NAME, Gio.BusNameOwnerFlags.NONE, None, None)

    def call(self, bus, sender, path, interface, method, words, call):
        value = GLib.Variant("u", self.scheme)
        if method == "ReadAll":
            call.return_value(GLib.Variant("(a{sa{sv}})", ({self.WHERE[0]: {self.WHERE[1]: value}},)))
        elif words.unpack() == self.WHERE:
            # The first portals wrapped it twice, and Read still does.
            call.return_value(GLib.Variant("(v)", (GLib.Variant("v", value),)))
        else:
            call.return_error_literal(Gio.dbus_error_quark(), Gio.DBusError.FAILED, "nothing there")

    def change(self, scheme):
        self.scheme = scheme
        self.bus.emit_signal(None, self.PATH, self.SETTINGS, "SettingChanged", GLib.Variant("(ssv)", (*self.WHERE, GLib.Variant("u", scheme))))

    def stop(self):
        Gio.bus_unown_name(self.name)
        self.bus.unregister_object(self.id)


def brightness():
    """Of the whole screen, which is black but for the window."""
    subprocess.run(["import", "-window", "root", "/tmp/screen.png"], check=True)
    return float(subprocess.run(["convert", "/tmp/screen.png", "-format", "%[fx:mean]", "info:"], capture_output=True, text=True).stdout)


def contrast(text=None):
    """How well text can be read, as WCAG counts it: 1 is not at all, and text needs 4.5. That of the label `text`, or without one of what is
    red. This looks into the window in front, without its title and the icon there, so nothing else is red."""
    front = subprocess.run(["xdotool", "getactivewindow"], capture_output=True, text=True, check=True).stdout.strip()
    subprocess.run(["import", "-window", front, "/tmp/screen.png"], check=True)
    only = []
    if text:
        x, y, width, height = eyes.place(("label",), text)
        assert width > 0 and height > 0, "the text is nowhere"
        only = ["-crop", f"{width}x{height}+{x}+{y}", "+repage"]
    said = subprocess.run(["convert", "/tmp/screen.png", *only, "-alpha", "off", "-depth", "8", "-format", "%c", "histogram:info:-"], capture_output=True, text=True, check=True).stdout
    colours = {tuple(bytes.fromhex(c)): int(n) for n, c in re.findall(r"(\d+): .*?#([0-9A-F]{6})", said)}
    light = lambda c: sum(share * (v / 3294.6 if v <= 10 else ((v / 255 + 0.055) / 1.055) ** 2.4) for share, v in zip((0.2126, 0.7152, 0.0722), c)) + 0.05
    behind = light(max(colours, key=colours.get))
    letters = [light(c) for c in colours if text or c[0] > max(c[1:]) + 60]
    assert letters, "nothing is red"
    # The edges of letters are paler than the letters.
    return max(max(behind, r) / min(behind, r) for r in letters)


# These four look by themselves, so only Eyes may call them.

def tree(node, depth=0):
    if node is None:
        return
    yield node
    for i in range(node.get_child_count() if depth < 30 else 0):
        try:
            yield from tree(node.get_child_at_index(i), depth + 1)
        except GLib.Error:
            pass


def visible(node):
    return node.get_state_set().contains(Atspi.StateType.VISIBLE)


def tops():
    """The windows of the app."""
    desktop = Atspi.get_desktop(0)
    for i in range(desktop.get_child_count()):
        app = desktop.get_child_at_index(i)
        if app and "vein" in (app.get_name() or "").lower():
            yield from (w for w in (app.get_child_at_index(k) for k in range(app.get_child_count())) if w and visible(w))


def on_screen():
    """All that a screen reader can get at."""
    for window in tops():
        yield from (node for node in tree(window) if visible(node))


def windows():
    return eyes.windows()


def words():
    return "\n".join(w for thing in eyes.things() for w in (thing.name, thing.text) if w is not None)


def find(role, name=None):
    things = eyes.things()
    for thing in things:
        if thing.role in role and (name is None or thing.name == name):
            return thing
    raise LookupError(f"no {role[0]} {name} in:\n" + "\n".join(f"{thing.role} {thing.name}" for thing in things))


BUTTON, CHECK, FIELD = ("button", "push button"), ("check box",), ("text", "entry", "editable text")


def press(name, role=BUTTON):
    until(f"the button {name}", lambda: find(role, name))
    eyes.press(role, name)


def space(name):
    """Goes to a field with the Tab key alone, and presses the space bar."""
    for _ in range(60):
        if any(thing.name == name and thing.focused for thing in eyes.things()):
            key("space")
            return
        key("Tab")
        time.sleep(0.05)
    raise AssertionError(f"Tab does not lead to {name}")


def says(text):
    return until(f"the window says {text!r}", lambda: text in words() or (_ for _ in ()).throw(AssertionError(words())))


def write(text):
    until("a field", lambda: find(FIELD))
    eyes.write(FIELD, text)


def key(*names):
    subprocess.run(["xdotool", "key", *names], check=True)


def shot(name):
    if SHOTS:
        time.sleep(0.6)
        subprocess.run(["import", "-window", "root", f"{SHOTS}/{name}.png"])


def clipboard():
    return subprocess.run(["timeout", "2", "xclip", "-o", "-selection", "clipboard"], capture_output=True, text=True).stdout


def put_clipboard(text):
    subprocess.run(["xclip", "-i", "-selection", "clipboard"], input=text, text=True, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def app(*words, program=VEIN):
    # Its log is only of interest when something fails.
    log = open("/tmp/app.log", "a")
    child = subprocess.Popen([APP, *words], env={**os.environ, "VEIN": program, "VEIN_DIR": f"{WORK}/node", "GTK_A11Y": "atspi"}, stdout=log, stderr=log)
    children.append(child)
    return child


def stand_in(name, said, rest=""):
    """A program in the place of `vein`: `watch` says `said` once and stays, and for all else it runs `rest`."""
    with open(f"/tmp/{name}.json", "w") as f:
        f.write(json.dumps({"state": "on", "line": "Connected", "networks": [], **said}) + "\n")
    with open(f"/tmp/{name}", "w") as f:
        f.write(f"""#!/bin/sh
[ "$1" != watch ] || {{ cat /tmp/{name}.json; exec sleep 30; }}
{rest}""")
    os.chmod(f"/tmp/{name}", 0o755)
    return f"/tmp/{name}"


def ends(child, seconds=10):
    until("the app ends", lambda: child.poll() is not None, seconds)
    return child.returncode


def stop(child):
    if child.poll() is None:
        child.send_signal(signal.SIGTERM)
        assert ends(child) == 0


# A name that is markup, a format string, the mark for a key in a menu, and long.
NAME = "<b>lab_1</b> %s {0} & friends of the house"


def main():
    global eyes
    root = Administrator()
    who = pwd.getpwnam(USER)
    os.setgroups([])
    os.setgid(who.pw_gid)
    os.setuid(who.pw_uid)
    os.environ.update(HOME=HOME, USER=USER)
    eyes = Eyes()
    vein = root.vein
    root.start("ctl", "--serve-heart")
    me = vein("ctl", "id").split()[1]
    home, lab = vein("ctl", "net", "new", "home", "10.77.0.0/24"), vein("ctl", "net", "new", NAME, "10.78.0.0/24", "open")
    vein("ctl", "artery", "init", f"127.0.0.1:{root.port('ctl')}")
    vein("ctl", "artery", "sign", "artery.json")
    root.use_artery(me)
    vein("ctl", "graft", me)
    invites = {n["name"]: n["invite"] for n in json.loads(vein("ctl", "net", "list", "--json"))}
    root.start("node")
    address = vein("node", "id").split()[1]

    @check("a program that is missing, old or hangs, and lines that make no sense")
    def _():
        sys.path.insert(0, os.path.dirname(os.path.realpath(APP)))
        import node as part

        part.SILENCE, part.PAUSE, part.COMMAND_LIMIT = 1, 1, 1

        def fake(script):
            with open("/tmp/fake", "w") as f:
                f.write("#!/bin/sh\n" + script)
            os.chmod("/tmp/fake", 0o755)
            heard = []
            node = part.Node("/tmp/fake", heard.append)
            node.watch(True)
            return node, lambda: [h.line for h in heard]

        one, heard = fake('echo x >>/tmp/starts; printf "%s\\n" \'{"state":"on","line":"Con\\u202e\\nnected","new":[1]}\'; echo nonsense; echo "[]"; exec sleep 30')
        until("it is killed and started again", lambda: os.path.exists("/tmp/starts") and len(open("/tmp/starts").readlines()) >= 3)
        assert heard() == ["Con? nected"], heard()
        one.watch(False)
        for script, line in (("exit 2", "Vein does not answer"), ("exec sleep 30", "Vein does not answer")):
            one, heard = fake(script)
            until("it says so", lambda: heard() == [line])
            one.watch(False)
        missing, said = part.Node("/nowhere/vein", lambda s: said.append(s.line)), []
        missing.watch(True)
        assert said == ["Vein is not installed"]
        missing.watch(False)
        for script, why in (("echo 'vein: no permission\n' >&2; exit 1", "No permission"), ("exit 1", "Vein did not say what went wrong."), ("exec sleep 30", "Vein did not answer in time. Try again."), ("exit 0", None)):
            one, _ = fake(script)
            one.watch(False)
            said = []
            one.run(["join", "x"], said.append)
            until("an answer", lambda: said)
            assert said == [why], said
        one, _ = fake('[ "$2" = "a b;\\$(id)" ] || exit 1')
        one.watch(False)
        said = []
        one.run(["join", "a b;$(id)"], said.append)
        assert until("an answer", lambda: said) == [None]

    bus = Gio.bus_get_sync(Gio.BusType.SESSION)
    desk = Desktop(bus)
    entry = lambda name: until(f"the menu has {name}", lambda: name in desk.menu)
    icon = lambda name, line: until(f"the icon is {name} and says {line}", lambda: (desk.item["IconName"], desk.item["ToolTip"][2]) == (name, line) or (_ for _ in ()).throw(AssertionError(str(desk.item["IconName"]) + str(desk.item["ToolTip"][2:]))))

    @check("at login somebody who may not use Vein sees nothing")
    def _():
        desk.start()
        child = app("--at-login")
        assert ends(child) == 0 and not desk.items and windows() == 0
        desk.stop()

    @check("a member that is reached through a heart is in the menu and in the window, with the reason")
    def _():
        why = "Both routers change ports: every place sees another one, so neither side knows where to send."
        slow = [{"name": "nas", "line": "nas\u202e is reached through a heart", "help": why, "later": 1}, {"line": "<b>eve</b>"}]
        desk.start()
        child = app(program=stand_in("slow", {"slow": slow}))
        entry("nas? is reached through a heart")
        entry("<b>eve</b>")
        assert " ".join(e.split(" / ")[1] for e in desk.menu if e.startswith("nas? is reached through a heart / ")) == why, list(desk.menu)
        says("nas? is reached through a heart")
        says(why)
        # Slower is not broken.
        icon("vein.App", "Vein: Connected")
        shot("slow")
        stop(child)
        desk.stop()

    @check("machines that were saved are woken from the menu and from the window, and it says what came of it")
    def _():
        wake = stand_in("wake", {"machines": ["desk", "shed"]}, """echo "$*" >>/tmp/woken
[ "$2" != desk ] || { echo "nas sent the packet on its LAN."; echo "The machine takes a moment to start."; exit 0; }
echo "vein: nas does not answer, so nothing was sent" >&2
exit 1
""")
        desk.start()
        child = app(program=wake)
        entry("Wake a machine / shed")
        desk.click("Wake a machine / desk")
        says("“desk” should wake up now")
        says("nas sent the packet on its LAN. The machine takes a moment to start.")
        shot("woken")
        press("Close")
        until("only the main window", lambda: windows() == 1)
        press("Wake shed")
        says("Could not wake “shed”")
        says("Nas does not answer, so nothing was sent")
        press("Close")
        assert open("/tmp/woken").read() == "wake desk\nwake shed\n"
        shot("machines")
        stop(child)
        desk.stop()

    @check("a network of a Vein that cannot turn it off has no such entry, and one that stays on keeps its mark")
    def _():
        known = {"id": home, "name": "old", "state": "ok", "line": "Connected", "addresses": ["10.9.0.1"], "allowManaged": True}
        networks = [known, {**known, "id": home[:-1] + "z", "name": "new", "on": True}]
        desk.start()
        child = app(program=stand_in("old", {"networks": networks}, "echo 'vein: the disk is full' >&2\nexit 1\n"))
        entry("new: 10.9.0.1 / On")
        assert "old: 10.9.0.1 / On" not in desk.menu and "old: 10.9.0.1 / Leave…" in desk.menu
        marks = lambda: [thing for thing in eyes.things() if thing.role in CHECK and thing.name.endswith(": On")]
        assert [thing.name for thing in until("the window has it", marks)] == ["new: On"]
        space("new: On")
        says("The disk is full")
        press("Close")
        until("the mark is back", lambda: marks()[0].checked)
        stop(child)
        desk.stop()

    @check("started by hand it says why, also without a tray, and closing the window ends it")
    def _():
        child = app()
        says("You are not allowed to use Vein yet")
        says(f"sudo vein app allow {USER}")
        shot("denied")
        key("ctrl+w")
        assert ends(child) == 0

    @check("it is dark when the desktop is, and follows that")
    def _():
        portal = Portal(bus, 1)
        child = app()
        says("You are not allowed to use Vein yet")
        until("dark", lambda: 0.02 < brightness() < 0.12)
        shot("denied-dark")
        press("Join a network…")
        until("the join window", lambda: find(FIELD, "Invite or network ID"))
        write("--nonsense")
        press("Join")
        says("This is neither an invite nor the ID of a network")

        def can_be_read():
            found = contrast()
            assert found >= 4.5, f"the contrast of what went wrong is {found:.1f}"
            return True

        until("the error can be read", can_be_read, 5)
        shot("error-dark")
        portal.change(2)
        until("light", lambda: brightness() > 0.2)
        until("the error can be read in light too", can_be_read, 5)
        shot("error-light")
        portal.change(1)
        until("dark again", lambda: brightness() < 0.2)
        until("the error can still be read", can_be_read, 5)
        stop(child)
        portal.stop()

    @check("the grey texts that explain something can be read, and are paler than the rest")
    def _():
        off = "Nothing is sent or received, and nobody on the network sees this machine. Its settings are kept."
        shed = {"id": home, "name": "shed", "state": "off", "line": "Off", "help": off, "addresses": [], "on": False}
        portal = Portal(bus, 2)
        child = app(program=stand_in("grey", {"networks": [shed]}))
        says(off)

        def can_be_read():
            grey, name = contrast(off), contrast("shed")
            assert 4.5 <= grey < name, f"the contrast of the grey is {grey:.1f}, and that of the name {name:.1f}"
            return True

        until("the grey can be read in light", can_be_read, 5)
        shot("grey-light")
        portal.change(1)
        until("dark", lambda: brightness() < 0.2)
        until("the grey can be read in dark", can_be_read, 5)
        shot("grey-dark")
        stop(child)
        portal.stop()

    vein("node", "app", "allow", USER)

    run = None

    @check("at login it waits for a tray, and for one that draws it")
    def _():
        nonlocal run
        run = app("--at-login")
        time.sleep(1)
        assert run.poll() is None and windows() == 0
        desk.start(host=False)
        until("it comes", lambda: desk.items)
        desk.draw()
        icon("vein.App-off", "Vein: Not on a network yet")
        assert desk.item["Status"] == "Active" and desk.item["ItemIsMenu"] and "Not on a network" in desk.item["IconAccessibleDesc"]
        assert list(desk.menu)[0] == "Not on a network yet" and list(desk.menu)[-4:] == ["Join a network…", "Copy this machine's address", "Open the console", "Quit"]
        assert windows() == 0

    @check("a second start opens the window of the first, and one at login does not")
    def _():
        assert ends(app("--at-login")) == 0
        time.sleep(0.5)
        assert windows() == 0
        assert ends(app()) == 0
        says("Not on a network yet")
        says(f"This machine's address: {address}")
        assert windows() == 1
        key("ctrl+w")
        until("it closes", lambda: windows() == 0)
        assert run.poll() is None

    @check("a bad invite: the window says so and keeps the text. A good one is there already, and Enter joins")
    def _():
        desk.click("Join a network…")
        until("the join window", lambda: find(FIELD, "Invite or network ID"))
        write("vein1/nonsense")
        press("Join")
        says("A part of this invite is missing")
        assert "vein1/nonsense" in words()
        write("--dir /tmp")
        press("Join")
        says("This is neither an invite nor the ID of a network")
        shot("join-error")
        key("Escape")
        until("Escape closes it", lambda: windows() == 0)
        put_clipboard(f"  {invites['home']}\n")
        desk.click("Join a network…")
        says(invites["home"])
        desk.click("Join a network…")
        time.sleep(0.5)
        assert windows() == 1
        shot("join")
        key("Return")
        says("Waiting for approval")
        until("only the main window", lambda: windows() == 1)
        icon("vein.App-attention", "Vein: Connected")
        assert desk.item["ToolTip"][3] == "One network needs attention"
        shot("waiting")
        top = f"{home}: Waiting for approval"
        assert any(address in e for e in desk.menu if e.startswith(top + " / "))

    @check("once approved, it is connected, and copies its addresses")
    def _():
        vein("ctl", "net", "approve", "home", address)
        entry("home: 10.77.0.1")
        icon("vein.App", "Vein: Connected")
        assert desk.item["ToolTip"][3] == ""
        put_clipboard("else")
        desk.click("home: 10.77.0.1 / Copy 10.77.0.1")
        until("it is copied", lambda: clipboard() == "10.77.0.1")
        desk.click("Copy this machine's address")
        until("it is copied", lambda: clipboard() == address)
        until("the window has a button", lambda: find(BUTTON, "Copy 10.77.0.1"))
        press("Copy 10.77.0.1")
        until("it is copied", lambda: clipboard() == "10.77.0.1")
        shot("connected")

    allowed = lambda setting: vein("node", "get", home, setting)
    before = "home: 10.77.0.1 / "

    @check("a network is turned off and on again, from the menu and from the window, without a question")
    def _():
        off = "Nothing is sent or received, and nobody on the network sees this machine. Its settings are kept."
        labels = ["Assign an address and private routes", "Use public IP ranges", "Send all internet traffic through the network", "Use the network's DNS names"]
        inside = lambda above: [e.removeprefix(above) for e in desk.menu if e.startswith(above)]
        marked = lambda: find(CHECK, "home: On").checked
        assert inside(before)[:3] == ["Connected", "On", "Copy 10.77.0.1"], inside(before)
        assert desk.menu[before + "On"][1]["toggle-state"] == 1 and until("the mark", marked)
        desk.click(before + "On")
        entry("home: Off / On")
        assert allowed("on") == "0" and windows() == 1
        lines = inside("home: Off / ")
        assert lines[0] == "Off" and " ".join(lines[1:-6]) == off and lines[-6:] == ["On", *labels, "Leave…"], lines
        assert desk.menu["home: Off / On"][1]["toggle-state"] == 0 and desk.menu["home: Off / " + labels[0]][1]["toggle-state"] == 1
        # Whoever turned it off knows, so the icon asks for nothing.
        icon("vein.App", "Vein: Connected")
        assert desk.item["ToolTip"][3] == ""
        says(off)
        until("the mark goes", lambda: not marked())
        assert "10.77.0.1" not in words()
        shot("off-network")
        space("home: On")
        entry(before + "On")
        until("the mark is back", marked)
        says("10.77.0.1")
        assert allowed("on") == "1"
        space("home: On")
        entry("home: Off / On")
        desk.click("home: Off / On")
        entry(before + "Copy 10.77.0.1")

    @check("the settings, from the menu: the two that let others at the traffic ask first")
    def _():
        desk.signals.clear()
        for setting, label, start in (("allowDNS", "Use the network's DNS names", 0), ("allowGlobal", "Use public IP ranges", 0), ("allowDefault", "Send all internet traffic through the network", 0), ("allowManaged", "Assign an address and private routes", 1)):
            assert desk.menu[before + label][1]["toggle-state"] == start, label
            desk.click(before + label)
            if setting in ("allowGlobal", "allowDefault"):
                says("This applies to everybody who uses this machine.")
                until("a question", lambda: windows() == 2)
                if setting == "allowDefault":
                    shot("question")
                key("Escape")
                until("no question", lambda: windows() == 1)
                assert desk.menu[before + label][1]["toggle-state"] == 0 and allowed(setting) in ("0", "false", f"{setting}=0")
                desk.click(before + label)
                press("Allow" if setting == "allowGlobal" else "Send all traffic")
            if setting == "allowManaged":
                # It keeps the IPv6 address that it made itself.
                other = until("the IPv4 address goes", lambda: [e for e in desk.menu if e.startswith("home: fd") and e.endswith(label)])[0]
                desk.click(other)
                entry("home: 10.77.0.1")
            else:
                until(f"{label} is on", lambda: desk.menu[before + label][1]["toggle-state"] == 1)
        assert "ItemsPropertiesUpdated" in desk.signals
        # Turning them off asks nothing.
        desk.click(before + "Send all internet traffic through the network")
        until("it is off", lambda: desk.menu[before + "Send all internet traffic through the network"][1]["toggle-state"] == 0)

    @check("the settings, from the window")
    def _():
        space("Permissions on this machine")
        label = "Send all internet traffic through the network"
        space(label)
        shot("settings-question")
        press("Cancel")
        checked = lambda: until("the mark", lambda: find(CHECK, label)).checked
        until("the mark goes back", lambda: not checked())
        space("Use the network's DNS names")
        until("it is off", lambda: desk.menu[before + "Use the network's DNS names"][1]["toggle-state"] == 0)
        shot("settings")

    @check("the name of a network is text and nothing else")
    def _():
        desk.click("Join a network…")
        until("the join window", lambda: find(FIELD, "Invite or network ID"))
        write(lab)
        press("Join")
        shown = NAME[:39].rstrip() + "…"
        entry(f"{shown}: 10.78.0.1")
        says(shown)
        shot("two-networks")
        desk.click(f"{shown}: 10.78.0.1 / Leave…")
        says(f"Leave “{shown}”?")
        shot("leave")
        press("Cancel")
        until("only the main window", lambda: windows() == 1)
        assert f"{shown}: 10.78.0.1" in desk.menu
        press(f"Leave {shown}…")
        press("Leave")
        until("it is gone", lambda: not any(e.startswith(shown) for e in desk.menu))

    @check("the console: asks once, takes no other kind of address, and can be changed")
    def _():
        assert "Change the console address…" not in desk.menu
        desk.click("Open the console")
        says("Where is your console?")
        # GTK before 4.20 does not tell a screen reader's library what is in a field of one line, so this one is used by keys.
        def typed():
            key("ctrl+a", "ctrl+c")
            time.sleep(0.1)
            return clipboard()

        def write(text):
            key("ctrl+a")
            subprocess.run(["xdotool", "type", "--delay", "1", text], check=True)

        until("it suggests one", lambda: typed() == "http://localhost:9798")
        for bad in ("file:///etc/passwd", "localhost:9798", "javascript:alert(1)", "http://", "http://a b/"):
            # In a window of its own each time. GTK presses the button a quarter of a second after Enter, and then the text is selected. With
            # what the window said about the last address still there, we would type the next one while that happens.
            key("Escape")
            until("only the main window", lambda: windows() == 1)
            desk.click("Open the console")
            until("it suggests one again", lambda: typed() == "http://localhost:9798")
            write(bad)
            key("Return")
            says("It has to start with http:// or https://")
            until("the text stays", lambda: typed() == bad)
        shot("page")
        write("http://localhost:9798/first")
        key("Return")
        opened = lambda: open(f"{HOME}/opened").read().split() if os.path.exists(f"{HOME}/opened") else []
        until("only the main window", lambda: windows() == 1)
        until("the browser opens it", lambda: opened() == ["http://localhost:9798/first"])
        desk.click("Open the console")
        until("and again", lambda: len(opened()) == 2)
        desk.click("Change the console address…")
        until("it knows the one from before", lambda: typed() == "http://localhost:9798/first")
        write("https://vein.example/")
        press("Save")
        until("it is kept", lambda: open(f"{HOME}/.config/vein-app/page").read() == "https://vein.example/\n")
        until("only the main window", lambda: windows() == 1)

    @check("the node stops and comes back")
    def _():
        root.kill("node")
        icon("vein.App-off", "Vein: Vein is not running")
        says("sudo vein service start")
        shot("off")
        desk.click("Join a network…")
        until("the join window", lambda: find(FIELD, "Invite or network ID"))
        write(home)
        press("Join")
        until("it says why", lambda: "node" in words())
        key("Escape")
        root.start("node")
        entry("home: 10.77.0.1")
        icon("vein.App", "Vein: Connected")

    @check("a watch that dies is started again, without a word")
    def _():
        desk.signals.clear()
        old = subprocess.run(["pgrep", "-u", USER, "-f", "watch"], capture_output=True, text=True).stdout.split()
        assert len(old) == 1, old
        os.kill(int(old[0]), signal.SIGKILL)
        until("another", lambda: subprocess.run(["pgrep", "-u", USER, "-f", "watch"], capture_output=True, text=True).stdout.split() not in ([], old))
        time.sleep(0.5)
        assert not desk.signals, desk.signals

    @check("the panel restarts: the icon comes back. Without a tray, closing the window ends it")
    def _():
        desk.stop()
        time.sleep(0.3)
        desk.start()
        icon("vein.App", "Vein: Connected")
        desk.stop()
        time.sleep(0.5)
        assert run.poll() is None
        key("ctrl+w")
        assert ends(run) == 0

    @check("Quit ends it, and the machine stays on its network. Nobody asks the node any more")
    def _():
        desk.start()
        child = app("--at-login")
        until("it comes", lambda: desk.items)
        icon("vein.App", "Vein: Connected")
        desk.click("Quit")
        assert ends(child) == 0
        assert "10.77.0.1" in vein("node", "networks")
        until("no watch", lambda: not subprocess.run(["pgrep", "-u", USER, "-f", "watch"], capture_output=True).stdout)

    @check("who is no longer allowed sees that in the tray")
    def _():
        child = app("--at-login")
        until("it comes", lambda: desk.items)
        icon("vein.App", "Vein: Connected")
        vein("node", "app", "forbid", USER)
        icon("vein.App-off", "Vein: You are not allowed to use Vein yet")
        stop(child)

    @check("it ends when somebody uninstalls it, and an update is no reason to")
    def _():
        vein("node", "app", "allow", USER)
        child, file = app("--at-login"), os.path.realpath(APP)
        icon("vein.App", "Vein: Connected")
        root.move(file, file + ".away")
        time.sleep(1)
        root.move(file + ".away", file)
        time.sleep(11)
        assert child.poll() is None
        root.move(file, file + ".away")
        try:
            assert ends(child, 15) == 0
        finally:
            root.move(file + ".away", file)

    said = open("/tmp/app.log").read()
    bad = [l for l in said.splitlines() if re.search("Traceback|Error|CRITICAL|WARNING", l)]
    assert not bad, said
    print(f"{passed} passed", flush=True)


try:
    main()
    code = 0
except BaseException as e:
    shot("failed")
    print(f"FAIL  {type(e).__name__}: {e}\n--- what the app said:\n{open('/tmp/app.log').read()[-3000:] if os.path.exists('/tmp/app.log') else ''}", flush=True)
    traceback.print_exc()
    code = 1
for c in children:
    if c.poll() is None:
        c.kill()
os._exit(code)
