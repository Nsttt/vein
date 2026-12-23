"""The icon in the tray, and its menu.

A tray on Linux is two D-Bus interfaces. The app offers org.kde.StatusNotifierItem, tells org.kde.StatusNotifierWatcher about it,
and whatever draws the tray reads the icon from there and the menu from com.canonical.dbusmenu. This speaks both itself. The
library for it, libappindicator, needs GTK 3, which cannot be in one process with GTK 4."""

import os
from dataclasses import dataclass
from typing import Callable, Optional

from gi.repository import Gio, GLib

WATCHER = "org.kde.StatusNotifierWatcher"
WATCHER_PATH = "/StatusNotifierWatcher"
ITEM = "org.kde.StatusNotifierItem"
ITEM_PATH = "/StatusNotifierItem"
MENU = "com.canonical.dbusmenu"
MENU_PATH = "/MenuBar"

XML = f"""<node>
<interface name="{ITEM}">
  <property name="Category" type="s" access="read"/><property name="Id" type="s" access="read"/>
  <property name="Title" type="s" access="read"/><property name="Status" type="s" access="read"/>
  <property name="WindowId" type="i" access="read"/><property name="IconThemePath" type="s" access="read"/>
  <property name="Menu" type="o" access="read"/><property name="ItemIsMenu" type="b" access="read"/>
  <property name="IconName" type="s" access="read"/><property name="IconPixmap" type="a(iiay)" access="read"/>
  <property name="OverlayIconName" type="s" access="read"/><property name="OverlayIconPixmap" type="a(iiay)" access="read"/>
  <property name="AttentionIconName" type="s" access="read"/><property name="AttentionIconPixmap" type="a(iiay)" access="read"/>
  <property name="AttentionMovieName" type="s" access="read"/><property name="ToolTip" type="(sa(iiay)ss)" access="read"/>
  <property name="IconAccessibleDesc" type="s" access="read"/><property name="AttentionAccessibleDesc" type="s" access="read"/>
  <method name="ContextMenu"><arg type="i" direction="in"/><arg type="i" direction="in"/></method>
  <method name="Activate"><arg type="i" direction="in"/><arg type="i" direction="in"/></method>
  <method name="SecondaryActivate"><arg type="i" direction="in"/><arg type="i" direction="in"/></method>
  <method name="Scroll"><arg type="i" direction="in"/><arg type="s" direction="in"/></method>
  <method name="ProvideXdgActivationToken"><arg type="s" direction="in"/></method>
  <signal name="NewTitle"/><signal name="NewIcon"/><signal name="NewAttentionIcon"/><signal name="NewOverlayIcon"/>
  <signal name="NewToolTip"/><signal name="NewStatus"><arg type="s"/></signal>
</interface>
<interface name="{MENU}">
  <property name="Version" type="u" access="read"/><property name="TextDirection" type="s" access="read"/>
  <property name="Status" type="s" access="read"/><property name="IconThemePath" type="as" access="read"/>
  <method name="GetLayout"><arg type="i" direction="in"/><arg type="i" direction="in"/><arg type="as" direction="in"/>
    <arg type="u" direction="out"/><arg type="(ia{{sv}}av)" direction="out"/></method>
  <method name="GetGroupProperties"><arg type="ai" direction="in"/><arg type="as" direction="in"/>
    <arg type="a(ia{{sv}})" direction="out"/></method>
  <method name="GetProperty"><arg type="i" direction="in"/><arg type="s" direction="in"/><arg type="v" direction="out"/></method>
  <method name="Event"><arg type="i" direction="in"/><arg type="s" direction="in"/><arg type="v" direction="in"/>
    <arg type="u" direction="in"/></method>
  <method name="EventGroup"><arg type="a(isvu)" direction="in"/><arg type="ai" direction="out"/></method>
  <method name="AboutToShow"><arg type="i" direction="in"/><arg type="b" direction="out"/></method>
  <method name="AboutToShowGroup"><arg type="ai" direction="in"/><arg type="ai" direction="out"/><arg type="ai" direction="out"/></method>
  <signal name="ItemsPropertiesUpdated"><arg type="a(ia{{sv}})"/><arg type="a(ias)"/></signal>
  <signal name="LayoutUpdated"><arg type="u"/><arg type="i"/></signal>
  <signal name="ItemActivationRequested"><arg type="i"/><arg type="u"/></signal>
</interface></node>"""


@dataclass
class Item:
    """An entry of the menu. `key` says which one it is from one state to the next, so a click on an old menu does what the
    entry said, or nothing. One without a label is a line between others."""

    key: str
    label: str = ""
    action: Optional[Callable] = None
    checked: Optional[bool] = None
    children: tuple = ()

    def properties(self):
        if not self.label:
            return {"type": GLib.Variant("s", "separator")}
        # An underscore marks the key for an entry, and two are one that is meant.
        found = {"label": GLib.Variant("s", self.label.replace("_", "__")), "enabled": GLib.Variant("b", bool(self.action or self.children))}
        if self.checked is not None:
            found["toggle-type"] = GLib.Variant("s", "checkmark")
            found["toggle-state"] = GLib.Variant("i", self.checked)
        if self.children:
            found["children-display"] = GLib.Variant("s", "submenu")
        return found


class Tray:
    """`shown` says whether there is a tray, and `changed()` hears when one comes or goes. `opened()` is for desktops that do not
    open the menu, and `token(text)` gets what lets our next window come to the front on Wayland."""

    def __init__(self, bus, icons, changed, opened, token):
        self.bus = bus
        self.changed = changed
        self.opened = opened
        self.token = token
        self.shown = False
        self.name = f"{ITEM}-{os.getpid()}-1"
        self.revision = 1
        self.numbers = {}
        self.items = {0: Item("root", "Vein")}
        self.children = {0: []}
        self.facts = {
            "Category": GLib.Variant("s", "SystemServices"), "Id": GLib.Variant("s", "vein"), "Title": GLib.Variant("s", "Vein"),
            "Status": GLib.Variant("s", "Active"), "WindowId": GLib.Variant("i", 0), "IconThemePath": GLib.Variant("s", icons),
            "Menu": GLib.Variant("o", MENU_PATH), "ItemIsMenu": GLib.Variant("b", True), "Version": GLib.Variant("u", 3), "TextDirection": GLib.Variant("s", "ltr"),
            **{name: GLib.Variant("s", "") for name in ("OverlayIconName", "AttentionIconName", "AttentionMovieName", "AttentionAccessibleDesc")},
            **{name: GLib.Variant("a(iiay)", []) for name in ("IconPixmap", "OverlayIconPixmap", "AttentionIconPixmap")},
        }
        interfaces = Gio.DBusNodeInfo.new_for_xml(XML)
        for path, name in ((ITEM_PATH, ITEM), (MENU_PATH, MENU)):
            bus.register_object(path, interfaces.lookup_interface(name), self._call, self._get, None)
        # The watcher takes the name of a service, so that has to be ours before it hears of it.
        Gio.bus_own_name_on_connection(bus, self.name, Gio.BusNameOwnerFlags.NONE, self._named, None)
        bus.signal_subscribe(WATCHER, WATCHER, None, WATCHER_PATH, None, Gio.DBusSignalFlags.NONE, self._watcher_said)

    # The tray of the desktop comes and goes, for example when a panel restarts.

    def _named(self, bus, name):
        Gio.bus_watch_name_on_connection(bus, WATCHER, Gio.BusNameWatcherFlags.NONE, self._watcher_came, self._watcher_went)

    def _watcher_came(self, bus, name, owner):
        bus.call(WATCHER, WATCHER_PATH, WATCHER, "RegisterStatusNotifierItem", GLib.Variant("(s)", (self.name,)), None,
                 Gio.DBusCallFlags.NONE, -1, None, self._registered)

    def _registered(self, bus, result):
        try:
            bus.call_finish(result)
        except GLib.Error:
            return
        self._ask_for_host()

    def _watcher_said(self, bus, sender, path, interface, signal, words):
        if signal in ("StatusNotifierHostRegistered", "StatusNotifierHostUnregistered"):
            self._ask_for_host()

    def _ask_for_host(self):
        # A watcher only keeps the list. Without a host nobody draws it.
        self.bus.call(WATCHER, WATCHER_PATH, "org.freedesktop.DBus.Properties", "Get",
                      GLib.Variant("(ss)", (WATCHER, "IsStatusNotifierHostRegistered")), GLib.VariantType("(v)"),
                      Gio.DBusCallFlags.NONE, -1, None, self._host_told)

    def _host_told(self, bus, result):
        try:
            self._show(bool(bus.call_finish(result).unpack()[0]))
        except GLib.Error:
            self._show(False)

    def _watcher_went(self, bus, name):
        self._show(False)

    def _show(self, shown):
        if shown != self.shown:
            self.shown = shown
            self.changed()

    # What it shows.

    def update(self, icon, line, more, items):
        """Shows `icon`, with `line` and `more` for the pointer and for screen readers, and the entries `items`. It never says that
        it needs attention: some trays blink then, or put a red box behind the icon, and to wait for approval is no alarm."""
        # Whoever draws the tooltip takes the second text for markup.
        escaped = GLib.markup_escape_text(more)
        spoken = ". ".join(t for t in (f"Vein: {line}", more) if t)
        new = {
            "IconName": GLib.Variant("s", icon), "IconAccessibleDesc": GLib.Variant("s", spoken),
            "ToolTip": GLib.Variant("(sa(iiay)ss)", (icon, [], f"Vein: {line}", escaped)),
        }
        if any(not self.facts.get(k) or not self.facts[k].equal(v) for k, v in new.items()):
            self.facts.update(new)
            for signal in ("NewIcon", "NewToolTip"):
                self._emit(ITEM_PATH, ITEM, signal, None)
        self._update_menu(items)

    def _update_menu(self, items):
        before, was = self.items, self.children
        self.items, self.children = {0: before[0]}, {}
        self._number(0, items)
        if self.children != was:
            self.revision += 1
            self._emit(MENU_PATH, MENU, "LayoutUpdated", GLib.Variant("(ui)", (self.revision, 0)))
        # Some that draw menus read no labels again when the order changes.
        self._send_items([n for n, item in self.items.items() if n and (n not in before or item.properties() != before[n].properties())])

    def _send_items(self, numbers):
        if numbers:
            self._emit(MENU_PATH, MENU, "ItemsPropertiesUpdated", GLib.Variant("(a(ia{sv})a(ias))", ([(n, self.items[n].properties()) for n in numbers], [])))

    def _number(self, parent, items):
        found = self.children[parent] = []
        for item in items:
            number = self.numbers.setdefault(item.key, len(self.numbers) + 1)
            self.items[number] = item
            found.append(number)
            if item.children:
                self._number(number, item.children)

    def _emit(self, path, interface, signal, words):
        try:
            self.bus.emit_signal(None, path, interface, signal, words)
        except GLib.Error:
            pass

    # What the desktop asks.

    def _get(self, bus, sender, path, interface, name):
        if interface == MENU and name in ("Status", "IconThemePath"):
            return GLib.Variant("s", "normal") if name == "Status" else GLib.Variant("as", [])
        return self.facts[name]

    def _layout(self, number, depth, names):
        below = [GLib.Variant("(ia{sv}av)", self._layout(n, depth - 1, names)) for n in self.children.get(number, ())] if depth else []
        return number, self._properties(number, names), below

    def _properties(self, number, names):
        found = self.items[number].properties() if number else {"children-display": GLib.Variant("s", "submenu")}
        return {k: v for k, v in found.items() if not names or k in names}

    def _call(self, bus, sender, path, interface, method, words, call):
        words = words.unpack()
        reply = None
        if interface == ITEM:
            if method == "ProvideXdgActivationToken":
                self.token(words[0])
            elif method != "Scroll":
                self.opened()
        elif method in ("GetLayout", "GetProperty") and words[0] not in self.items:
            call.return_error_literal(Gio.dbus_error_quark(), Gio.DBusError.INVALID_ARGS, "There is no such entry")
            return
        elif method == "GetLayout":
            reply = GLib.Variant("(u(ia{sv}av))", (self.revision, self._layout(*words)))
            if words[1] == 1:
                # Plasma reads one level at a time, and a menu within the menu only when it is open already. It is then where an
                # empty one would fit, which can be outside the screen. This makes it read them before.
                for number in self.children.get(words[0], ()):
                    if number in self.children:
                        GLib.idle_add(lambda n=number: self._emit(MENU_PATH, MENU, "LayoutUpdated", GLib.Variant("(ui)", (self.revision, n))))
        elif method == "GetGroupProperties":
            reply = GLib.Variant("(a(ia{sv}))", ([(n, self._properties(n, words[1])) for n in words[0] or self.items if n in self.items],))
        elif method == "GetProperty":
            value = self._properties(words[0], ()).get(words[1])
            reply = GLib.Variant("(v)", (value or GLib.Variant("s", ""),))
        elif method == "Event":
            self._event(words[0], words[1])
        elif method == "EventGroup":
            for number, event, _, _ in words[0]:
                self._event(number, event)
            reply = GLib.Variant("(ai)", ([e[0] for e in words[0] if e[0] not in self.items],))
        elif method == "AboutToShow":
            reply = GLib.Variant("(b)", (False,))
        elif method == "AboutToShowGroup":
            reply = GLib.Variant("(aiai)", ([], [n for n in words[0] if n not in self.items]))
        call.return_value(reply)

    def _event(self, number, event):
        item = self.items.get(number)
        if event != "clicked" or not item or not item.action:
            return
        if item.checked is not None:
            # The desktop may have set the mark already. It says what is so, and that changes when the node says it.
            self._send_items([number])
        # After the answer to the desktop, which holds its menu open until then.
        GLib.idle_add(lambda: item.action() and False)
