"""What the app knows about the node, and what it can do with it: all of that goes through the `vein` program. The app never
reads a token and never opens a connection."""

import json
import os
import unicodedata
from dataclasses import dataclass, field

from gi.repository import Gio, GLib

# `vein watch` says something at least every 15 seconds. One that is silent for longer than this hangs.
SILENCE = 40
# How long to wait before starting it again.
PAUSE = 3
# Longer than `vein` itself waits for the node.
COMMAND_LIMIT = 60


def clean(text, most=2000):
    """`text` without characters that nobody can see, or that turn the text around them. Names come from other machines."""
    if not isinstance(text, str):
        return ""
    text = "".join("?" if unicodedata.category(c) in ("Cc", "Cf", "Co", "Cs") else c for c in " ".join(text.split()))
    return text if len(text) <= most else text[: most - 1].rstrip() + "…"


def texts(value):
    return [clean(v) for v in value if isinstance(v, str)] if isinstance(value, list) else []


@dataclass(frozen=True)
class Network:
    id: str
    name: str
    state: str
    line: str
    help: str
    addresses: tuple
    settings: dict = field(hash=False)
    # Whether the user has it on here, or None from a `vein` that cannot turn a network off.
    on: bool | None = None


@dataclass(frozen=True)
class Slow:
    """A member that is reached through a heart, and why."""

    line: str
    help: str


@dataclass(frozen=True)
class State:
    """One line of `vein watch`."""

    state: str
    line: str
    help: str = ""
    address: str = ""
    problems: tuple = ()
    slow: tuple = ()
    networks: tuple = ()
    # The names of machines that `vein wake` can wake.
    machines: tuple = ()

    @property
    def look(self):
        """`on`, `attention` or `off`: which of the three icons."""
        if self.state in ("on", "new"):
            return "attention" if self.problems or self.waiting else "on" if self.state == "on" else "off"
        return "off"

    @property
    def waiting(self):
        """How many networks do not work as they should."""
        return sum(n.state not in ("ok", "off") for n in self.networks)


def read_state(line):
    """Reads one line of `vein watch`, or answers None. Fields that it does not know are fine: `vein` may be newer."""
    try:
        said = json.loads(line)
        networks = [
            Network(
                id=clean(n["id"]), name=clean(n.get("name"), 40) or clean(n["id"]), state=n.get("state", "wait"), line=clean(n.get("line")),
                help=clean(n.get("help")), addresses=tuple(texts(n.get("addresses"))),
                settings={s: n.get(s) is True for s in ("allowManaged", "allowGlobal", "allowDefault", "allowDNS")},
                on=n["on"] if isinstance(n.get("on"), bool) else None,
            )
            for n in said.get("networks", [])
        ]
        return State(
            state=said["state"], line=clean(said.get("line")), help=clean(said.get("help")), address=clean(said.get("address")),
            problems=tuple(texts(said.get("problems"))), slow=tuple(Slow(clean(s.get("line"), 80), clean(s.get("help"))) for s in said.get("slow", [])), networks=tuple(networks),
            machines=tuple(texts(said.get("machines"))),
        )
    except (ValueError, KeyError, TypeError, AttributeError):
        return None


class Node:
    """The node of this machine, as `vein watch` shows it. `changed(state)` hears of each new state."""

    def __init__(self, program, changed):
        self.program = program
        self.changed = changed
        self.state = None
        self.wanted = False
        self.child = None
        self.spoke = False
        self.timer = 0

    def watch(self, wanted):
        """Follows the node from now on, or stops doing that. Nobody has to ask the node while nobody looks."""
        if wanted == self.wanted:
            return
        self.wanted = wanted
        if wanted and not self.child:
            self._start()
        elif not wanted:
            self._wait(0, None)
            if self.child:
                self.child.force_exit()

    def _wait(self, seconds, then):
        if self.timer:
            GLib.source_remove(self.timer)
        self.timer = GLib.timeout_add_seconds(seconds, self._late, then) if then else 0

    def _late(self, then):
        self.timer = 0
        then()
        return GLib.SOURCE_REMOVE

    def _start(self):
        self.spoke = False
        try:
            self.child = Gio.Subprocess.new([self.program, "watch"], Gio.SubprocessFlags.STDOUT_PIPE | Gio.SubprocessFlags.STDERR_SILENCE)
        except GLib.Error:
            self._say(State("off", "Vein is not installed", f"There is no program {clean(self.program)}. Install Vein again."))
            self._wait(PAUSE, self._start)
            return
        self._wait(SILENCE, self.child.force_exit)
        self._read(self.child, Gio.DataInputStream.new(self.child.get_stdout_pipe()))

    def _read(self, child, lines):
        lines.read_line_async(GLib.PRIORITY_DEFAULT, None, self._heard, child)

    def _heard(self, lines, result, child):
        try:
            line, _ = lines.read_line_finish(result)
        except GLib.Error:
            line = None
        # Nothing is the end, and no line of `vein watch` is empty. Some versions of GObject for Python say b"" there and others None.
        if not line:
            self._ended(child)
            return
        if self.wanted:
            self._wait(SILENCE, child.force_exit)
            state = read_state(bytes(line).decode("utf-8", "replace"))
            if state:
                self.spoke = True
                self._say(state)
        self._read(child, lines)

    def _ended(self, child):
        # It has closed its output, so there is nothing more to hear from it.
        child.force_exit()
        self.child = None
        if not self.wanted:
            return
        # One that worked until now is started again without a word. One that never said anything will not do so the next time.
        if not self.spoke:
            self._say(State("off", "Vein does not answer", "It may be older than this app. Update Vein, or restart the machine."))
        self._wait(PAUSE, self._start)

    def _say(self, state):
        if state != self.state:
            self.state = state
            self.changed(state)

    def run(self, words, done, told=None):
        """Runs `vein` with `words`, and calls `done` with what went wrong, or with None. `told` gets what it printed when all went well."""
        try:
            child = Gio.Subprocess.new([self.program, *words], Gio.SubprocessFlags.STDOUT_PIPE | Gio.SubprocessFlags.STDERR_PIPE)
        except GLib.Error as e:
            done(f"Vein cannot run: {clean(e.message)}")
            return
        late = []

        def stop():
            late.append(True)
            child.force_exit()
            return GLib.SOURCE_REMOVE

        timer = GLib.timeout_add_seconds(COMMAND_LIMIT, stop)

        def ended(child, result):
            if not late:
                GLib.source_remove(timer)
            try:
                _, printed, said = child.communicate_finish(result)
                printed, said = (bytes(b.get_data() or b"").decode("utf-8", "replace") if b else "" for b in (printed, said))
            except GLib.Error as e:
                printed, said = "", e.message
            if late:
                done("Vein did not answer in time. Try again.")
            elif child.get_successful():
                if told:
                    told(clean(printed, 600))
                done(None)
            else:
                said = clean(said.strip().removeprefix("vein: "), 600)
                done(said[:1].upper() + said[1:] or "Vein stopped without saying why.")

        child.communicate_async(None, None, ended)


def program_path(here):
    """The `vein` that was installed along with the app, whose files are in `here`: PREFIX/share/vein-app. It is never one from
    PATH, where a user may have put another. The variable VEIN names one for tests."""
    named = os.environ.get("VEIN")
    return os.path.abspath(named) if named else os.path.normpath(os.path.join(here, "../../bin/vein"))
