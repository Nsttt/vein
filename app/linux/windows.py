"""The windows of the app. Everything the menu in the tray does is here too, since many desktops have no tray."""

from gi.repository import Gdk, Gio, GLib, GObject, Gtk, Pango

# The four settings, in the words of the guide. The first is on after joining.
SETTINGS = (
    ("allowManaged", "Set an address and routes in private ranges"),
    ("allowGlobal", "Also use ranges on the public internet"),
    ("allowDefault", "Send all internet traffic through the network"),
    ("allowDNS", "Look up names of the network"),
)
EVERYBODY = "This counts for everybody who uses this machine."
# What to ask before these are turned on: the question, what it means, and the button.
RISKS = {
    "allowGlobal": ("Let “{}” use ranges on the public internet?", "Whoever runs this network can then draw in traffic for public addresses that they pick.", "Allow"),
    "allowDefault": ("Send all internet traffic through “{}”?", "The machine at the other end then sees where the traffic of this machine goes.", "Send all traffic"),
}
NAME = "vein.App"
# Texts that explain something are paler than the rest. GTK makes them so pale that they are hard to read, above all on light.
STYLE = "label.dim-label { opacity: 0.75; }"
# What went wrong, on dark. The red of GTK is the same in both schemes there, and only good to read on light.
DARK_STYLE = STYLE + " label.error { color: #ff8593; }"


def follow_colours():
    """Makes the windows dark when the desktop is. GTK 4 does that by itself only from 4.20 on, and not under X11."""
    settings = Gtk.Settings.get_default()
    asked = ("org.freedesktop.portal.Desktop", "/org/freedesktop/portal/desktop", "org.freedesktop.portal.Settings")
    known = {"scheme": 0}
    # What the settings of GTK say. A theme of the desktop with such a name says the same.
    own = settings.props.gtk_application_prefer_dark_theme
    style = Gtk.CssProvider()
    Gtk.StyleContext.add_provider_for_display(Gdk.Display.get_default(), style, Gtk.STYLE_PROVIDER_PRIORITY_APPLICATION)

    def dress(css):
        # GTK before 4.12, as in Debian 12, has only the other one, and takes bytes there.
        if hasattr(style, "load_from_string"):
            style.load_from_string(css)
        else:
            style.load_from_data(css.encode())

    def apply(*_):
        # 1 is dark and 2 is light.
        dark = known["scheme"] == 1 or (known["scheme"] == 0 and (own or (settings.props.gtk_theme_name or "").lower().endswith("-dark")))
        dress(DARK_STYLE if dark else STYLE)
        if not hasattr(settings.props, "gtk_interface_color_scheme"):
            settings.props.gtk_application_prefer_dark_theme = dark
        elif dark:
            settings.props.gtk_interface_color_scheme = Gtk.InterfaceColorScheme.DARK
        else:
            settings.reset_property("gtk-interface-color-scheme")

    def told(value):
        # Older portals wrap it once more.
        while isinstance(value, GLib.Variant):
            value = value.unpack()
        known["scheme"] = value if isinstance(value, int) else 0
        apply()

    def answered(bus, result):
        try:
            told(bus.call_finish(result).unpack()[0])
        except GLib.Error:
            apply()

    def changed(bus, sender, path, interface, signal, words):
        space, key, value = words.unpack()
        if (space, key) == ("org.freedesktop.appearance", "color-scheme"):
            told(value)

    settings.connect("notify::gtk-theme-name", apply)
    try:
        bus = Gio.bus_get_sync(Gio.BusType.SESSION)
    except GLib.Error:
        apply()
        return
    bus.signal_subscribe(asked[0], asked[2], "SettingChanged", asked[1], None, Gio.DBusSignalFlags.NONE, changed)
    bus.call(*asked, "Read", GLib.Variant("(ss)", ("org.freedesktop.appearance", "color-scheme")), None, Gio.DBusCallFlags.NONE, 3000, None, answered)


def label(text="", *styles, **more):
    """A piece of text. It is never markup, since some of it comes from other machines."""
    # Long words break too, as those in a command or a key.
    made = Gtk.Label(label=text, wrap=True, wrap_mode=Pango.WrapMode.WORD_CHAR, xalign=0, **more)
    for s in styles:
        made.add_css_class(s)
    return made


def box(*children, across=False, gap=6, **more):
    made = Gtk.Box(orientation=Gtk.Orientation.HORIZONTAL if across else Gtk.Orientation.VERTICAL, spacing=gap, **more)
    for c in children:
        made.append(c)
    return made


def margins(widget, size):
    for side in ("top", "bottom", "start", "end"):
        setattr(widget.props, f"margin_{side}", size)
    return widget


def button(text, action, *styles, name=None):
    made = Gtk.Button(label=text)
    made.connect("clicked", lambda _: action())
    for s in styles:
        made.add_css_class(s)
    if name:
        # The text on it would go first.
        made.reset_relation(Gtk.AccessibleRelation.LABELLED_BY)
        made.update_property([Gtk.AccessibleProperty.LABEL], [name])
    return made


class Dialog(Gtk.Window):
    """A small window with a question. `act(self)` does what the button says, and closes the window or calls `failed`."""

    def __init__(self, app, title, text, confirm, act, body=None, style="suggested-action", refused=None):
        super().__init__(application=app, title="Vein", resizable=body is not None, icon_name=NAME)
        self.act, self.refused, self.confirm = act, refused, confirm
        if body:
            self.set_default_size(460, -1)
        self.error = label("", "error", visible=False, selectable=True, accessible_role=Gtk.AccessibleRole.ALERT)
        self.ok = button(confirm, self.go, style)
        buttons = box(across=True, gap=8, halign=Gtk.Align.END, homogeneous=True)
        if act:
            self.no = button("Cancel", self.close)
            buttons.append(self.no)
        buttons.append(self.ok)
        parts = [label(title, "title-4", max_width_chars=44), label(text, max_width_chars=52), body, self.error, buttons]
        self.set_child(margins(box(*(p for p in parts if p), gap=12), 18))
        self.set_default_widget(self.ok)
        keys = Gtk.EventControllerKey(propagation_phase=Gtk.PropagationPhase.CAPTURE)
        keys.connect("key-pressed", self.pressed)
        self.add_controller(keys)
        self.connect("close-request", self.closing)
        if not body:
            self.set_focus(self.ok if not act else self.no)

    def pressed(self, keys, value, code, state):
        if value == Gdk.KEY_Escape:
            self.close()
            return True
        return False

    def go(self):
        self.refused = None
        if self.act:
            self.act(self)
        else:
            self.close()

    def closing(self, _):
        if self.refused:
            self.refused()
        return False

    def busy(self, text):
        self.ok.set_sensitive(False)
        self.ok.set_label(text)
        self.error.set_visible(False)

    def failed(self, why):
        self.ok.set_sensitive(True)
        self.ok.set_label(self.confirm)
        self.error.set_label(why)
        self.error.set_visible(True)


class Join(Dialog):
    def __init__(self, app, join):
        self.field = Gtk.TextView(wrap_mode=Gtk.WrapMode.CHAR, monospace=True, accepts_tab=False, top_margin=8, bottom_margin=8, left_margin=8, right_margin=8)
        # A long invite goes over several lines. Hyphens there would look like a part of it.
        text = self.field.get_buffer()
        plain = text.create_tag(None, insert_hyphens=False)
        text.connect("changed", lambda b: b.apply_tag(plain, *b.get_bounds()))
        name = "Invite, or the ID of a network"
        title = label(name, mnemonic_widget=self.field)
        around = Gtk.ScrolledWindow(child=self.field, min_content_height=92, vexpand=True, has_frame=True, hscrollbar_policy=Gtk.PolicyType.NEVER)
        text = "The network picks the address of this machine there. A private network also has to let this machine in."
        super().__init__(app, "Join a network", text, "Join", lambda _: join(self), box(title, around))
        self.set_focus(self.field)
        # Wayland shows what was copied only to the window in front, and tells it a moment after it came there.
        self.pasted = False
        clipboard = self.get_clipboard()
        heard = clipboard.connect("changed", self.look)
        self.connect("notify::is-active", self.look)
        self.connect("destroy", lambda _: clipboard.disconnect(heard))

    @property
    def text(self):
        return self.field.get_buffer().props.text.strip()

    def look(self, *_):
        if self.is_active() and not self.pasted:
            self.get_clipboard().read_text_async(None, self.paste)

    def paste(self, clipboard, result):
        try:
            text = (clipboard.read_text_finish(result) or "").strip()
        except GLib.Error:
            return
        if text.startswith("vein1/") and len(text) < 2000 and not self.text and not self.pasted:
            self.pasted = True
            self.field.get_buffer().set_text(text)

    def pressed(self, keys, value, code, state):
        # An invite is one line, so Enter in the field joins.
        if value in (Gdk.KEY_Return, Gdk.KEY_KP_Enter) and self.field.has_focus() and not state & Gdk.ModifierType.SHIFT_MASK:
            if self.ok.get_sensitive():
                self.go()
            return True
        return super().pressed(keys, value, code, state)

    def failed(self, why):
        super().failed(why)
        self.field.update_property([Gtk.AccessibleProperty.DESCRIPTION], [why])
        self.field.grab_focus()


class Page(Dialog):
    """Asks where the page of the container is."""

    def __init__(self, app, address, confirm, act):
        self.field = Gtk.Entry(text=address, activates_default=True, input_purpose=Gtk.InputPurpose.URL)
        name = "Address of the page"
        text = "It is the page of the container where you manage your networks. It can be on this machine or on another one."
        super().__init__(app, "Where is the page of your networks?", text, confirm, lambda _: act(self), box(label(name, mnemonic_widget=self.field), self.field))
        self.set_focus(self.field)

    def failed(self, why):
        super().failed(why)
        self.field.update_property([Gtk.AccessibleProperty.DESCRIPTION], [why])
        self.field.grab_focus()


class Address(Dialog):
    """Shows an address with a button that copies it. Wayland lets a program copy only right after a click or a key in one of its own
    windows, and the menu of the tray is none of ours. It refuses without a word, so this does not claim to have copied before."""

    def __init__(self, app, title, address):
        def take(_):
            put(self, address)
            self.close()

        super().__init__(app, title, address, "Copy", take)
        self.set_focus(self.ok)


def put(widget, text):
    widget.get_clipboard().set_content(Gdk.ContentProvider.new_for_value(text))


def copy_row(text, name, before=""):
    """`text` with a button that copies it. `name` says to a screen reader what that is."""
    def copy():
        put(take, text)
        take.set_label("Copied")
        GLib.timeout_add(1500, lambda: take.set_label("Copy") and False)

    take = button("Copy", copy, name=f"Copy {name}")
    return box(label(before + text, selectable=True, hexpand=True), take, across=True, gap=12)


class Card(Gtk.Frame):
    """One network in the main window."""

    def __init__(self, app, network):
        super().__init__()
        self.app = app
        self.network = None
        self.quiet = False
        self.name = label("", "heading", hexpand=True)
        self.line = label("", valign=Gtk.Align.START)
        # A long name breaks, and this does not.
        self.line.set_wrap(False)
        self.help = label("", "dim-label", selectable=True)
        self.on = Gtk.CheckButton(label="On", halign=Gtk.Align.START)
        # The text on it would go first.
        self.on.reset_relation(Gtk.AccessibleRelation.LABELLED_BY)
        self.on.connect("toggled", self.toggled, "on")
        self.places = box()
        self.boxes = {}
        rights = box()
        for setting, text in SETTINGS:
            check = Gtk.CheckButton(label=text)
            check.get_last_child().props.wrap = True
            check.connect("toggled", self.toggled, setting)
            self.boxes[setting] = check
            rights.append(check)
        rights.append(label(EVERYBODY, "dim-label", "caption"))
        self.id = label("", "dim-label", "caption", selectable=True)
        rights.append(self.id)
        self.leave = button("Leave…", lambda: app.leave(self.network), name=f"Leave {network.name}…")
        self.leave.set_halign(Gtk.Align.END)
        self.rights = Gtk.Expander(label="What it may do to this machine", child=margins(rights, 6))
        # GTK takes the child out of the window while it is closed, but the Tab key still asks it for the focus, with a complaint in the log.
        self.rights.bind_property("expanded", rights, "visible", GObject.BindingFlags.SYNC_CREATE)
        self.rights.update_property([Gtk.AccessibleProperty.LABEL], [self.rights.get_label()])
        self.set_child(margins(box(box(self.name, self.line, across=True, gap=12), self.help, self.on, self.places, self.rights, self.leave, gap=8), 12))
        self.update(network)

    def update(self, network):
        before, self.network = self.network, network
        self.name.set_label(network.name)
        self.update_property([Gtk.AccessibleProperty.LABEL], [network.name])
        self.line.set_label(network.line)
        self.help.set_label(network.help)
        self.help.set_visible(bool(network.help))
        self.on.set_visible(network.on is not None)
        self.on.update_property([Gtk.AccessibleProperty.LABEL], [f"{network.name}: On"])
        self.id.set_label(f"The ID of this network is {network.id}.")
        self.leave.update_property([Gtk.AccessibleProperty.LABEL], [f"Leave {network.name}…"])
        self.sync()
        if not before or before.addresses != network.addresses:
            while self.places.get_first_child():
                self.places.remove(self.places.get_first_child())
            for a in network.addresses:
                self.places.append(copy_row(a, a))

    def sync(self):
        """Sets the marks to what the node says."""
        self.quiet = True
        self.on.set_active(bool(self.network.on))
        for setting, check in self.boxes.items():
            check.set_active(self.network.settings[setting])
        self.quiet = False

    def toggled(self, check, setting):
        if not self.quiet:
            self.app.change(self.network, setting, check.get_active(), self.sync)


class Main(Gtk.ApplicationWindow):
    def __init__(self, app):
        super().__init__(application=app, title="Vein", icon_name=NAME, default_width=480, default_height=560)
        self.app = app
        self.cards = {}
        self.picture = Gtk.Image(pixel_size=48, valign=Gtk.Align.START, accessible_role=Gtk.AccessibleRole.PRESENTATION)
        self.line = label("Asking Vein…", "title-2")
        self.help = label("", selectable=True, visible=False)
        self.problems = box()
        self.address = box()
        self.list = box(gap=12)
        self.slow = box(gap=12)
        self.machines = box(gap=6)
        words = box(self.line, self.help, self.problems, self.address, hexpand=True, valign=Gtk.Align.CENTER)
        top = box(self.picture, words, across=True, gap=14)
        inside = margins(box(top, self.list, self.slow, self.machines, gap=18), 18)
        scrolled = Gtk.ScrolledWindow(child=inside, vexpand=True, hscrollbar_policy=Gtk.PolicyType.NEVER)
        self.join = button("Join a network…", app.join, "suggested-action")
        self.edit = Gtk.Button(icon_name="document-edit-symbolic", tooltip_text="Change the address of the page")
        self.edit.update_property([Gtk.AccessibleProperty.LABEL], ["Change the address of the page"])
        self.edit.connect("clicked", lambda _: app.ask_page(False))
        page = button("Open the page of your networks", app.open_page)
        foot = margins(box(self.join, box(page, self.edit, across=True, halign=Gtk.Align.END, hexpand=True), across=True), 12)
        self.set_child(box(scrolled, Gtk.Separator(), foot, gap=0))
        self.set_focus(self.join)

    def update(self, state, look):
        self.edit.set_visible(bool(self.app.page))
        self.picture.set_from_icon_name(look)
        if not state:
            return
        self.line.set_label(state.line)
        self.help.set_label(state.help)
        self.help.set_visible(bool(state.help))
        self.refill(self.problems, state.problems, lambda p: label(p, "warning", selectable=True))
        self.refill(self.address, [state.address] if state.address else [], lambda a: copy_row(a, "the address of this machine", "This machine is "))
        self.refill(self.slow, state.slow, lambda s: box(label(s.line, "heading", selectable=True), label(s.help, "dim-label", selectable=True)))
        self.refill(self.machines, state.machines, lambda m: box(label(m, hexpand=True, valign=Gtk.Align.CENTER), button("Wake", lambda: self.app.wake(m), name=f"Wake {m}"), across=True))
        ids = [n.id for n in state.networks]
        if ids != list(self.cards):
            for card in self.cards.values():
                self.list.remove(card)
            self.cards = {n.id: self.cards.get(n.id) or Card(self.app, n) for n in state.networks}
            for card in self.cards.values():
                self.list.append(card)
        for n in state.networks:
            if self.cards[n.id].network != n:
                self.cards[n.id].update(n)

    def refill(self, place, now, make):
        """Makes new rows only when they differ, so nobody loses their place on the screen."""
        now = list(now)
        if getattr(place, "holds", None) == now:
            return
        place.holds = now
        while place.get_first_child():
            place.remove(place.get_first_child())
        for each in now:
            place.append(make(each))
