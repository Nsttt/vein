// The menu of the icon.
import AppKit

/// One item, as it should be.
struct Entry {
    var title = ""
    /// Below the title, in small letters.
    var subtitle = ""
    /// For what is only there to be read: a headline or the text below it. Choosing it does nothing, but it is not turned off either,
    /// since that would make it pale and hard to read, and the arrow keys would skip it.
    var text: NSFont?
    var checked = false
    var isLine = false
    var submenu: [Entry]?
    var run: (() -> Void)?

    static let line = Entry(isLine: true)
    static func headline(_ text: String) -> Entry { Entry(title: text, text: .boldSystemFont(ofSize: NSFont.systemFontSize)) }
    /// `text` on as many lines as it takes, since a menu does not wrap. None for an empty one.
    static func note(_ text: String) -> [Entry] { text.isEmpty ? [] : [Entry(title: wrapped(plain(text, 800)), text: .systemFont(ofSize: NSFont.smallSystemFontSize))] }

    static func wrapped(_ text: String, at most: Int = 48) -> String {
        var lines = [""]
        for word in text.split(separator: " ") {
            if lines[lines.count - 1].isEmpty { lines[lines.count - 1] = String(word) }
            else if lines[lines.count - 1].count + word.count < most { lines[lines.count - 1] += " " + word }
            else { lines.append(String(word)) }
        }
        return lines.joined(separator: "\n")
    }
}

/// What an item does when it is chosen.
private final class Deed: NSObject {
    let run: () -> Void
    init(_ run: @escaping () -> Void) { self.run = run }
    @objc func fire() { run() }
}

extension NSMenuItem {
    fileprivate func become(_ e: Entry) {
        title = e.title
        subtitle = e.subtitle.isEmpty ? nil : e.subtitle
        attributedTitle = e.text.map { NSAttributedString(string: e.title, attributes: [.font: $0, .foregroundColor: NSColor.labelColor]) }
        state = e.checked ? .on : .off
        let deed = e.run.map(Deed.init)
        // An item does not keep its target alive, but this it does.
        representedObject = deed
        target = deed
        action = deed == nil ? nil : #selector(Deed.fire)
        isEnabled = e.run != nil || e.submenu != nil || e.text != nil
        if let list = e.submenu {
            let menu = submenu ?? NSMenu()
            menu.fill(list)
            submenu = menu
        } else { submenu = nil }
    }
}

extension NSMenu {
    /// Makes the items those of `list`. Items that are there already are changed and not replaced, so that this works while the menu
    /// is open.
    func fill(_ list: [Entry]) {
        autoenablesItems = false
        for (i, e) in list.enumerated() {
            if i < numberOfItems, items[i].isSeparatorItem != e.isLine { removeItem(at: i); insertItem(e.isLine ? .separator() : NSMenuItem(), at: i) }
            else if i == numberOfItems { addItem(e.isLine ? .separator() : NSMenuItem()) }
            if !e.isLine { items[i].become(e) }
        }
        while numberOfItems > list.count { removeItem(at: numberOfItems - 1) }
    }
}

extension App {
    func entries() -> [Entry] {
        var list = [Entry.headline(plain(status.line, 80))] + Entry.note(status.help)
        for p in status.problems { list += Entry.note(p) }
        list.append(.line)
        for n in status.networks { list.append(Entry(title: plain(n.name), subtitle: plain(n.line, 60), submenu: entries(of: n))) }
        if !status.networks.isEmpty { list.append(.line) }
        for s in status.slow { list.append(Entry(title: plain(s.line, 80), submenu: s.help.isEmpty ? nil : Entry.note(s.help))) }
        if !status.slow.isEmpty { list.append(.line) }
        let address = status.address, page = UserDefaults.standard.string(forKey: Self.pageKey)
        if !status.machines.isEmpty { list.append(Entry(title: "Wake a machine", submenu: status.machines.map { name in Entry(title: plain(name, 63), run: { self.wake(name) }) })) }
        list.append(Entry(title: "Join a network…", run: { self.join.show() }))
        list.append(Entry(title: "Copy the address of this machine", run: address.isEmpty ? nil : { putOnClipboard(address) }))
        list.append(Entry(title: page == nil ? "Open the page of your networks…" : "Open the page of your networks", run: { self.openPage() }))
        if page != nil { list.append(Entry(title: "Change the address of that page…", run: { self.askPage() })) }
        list.append(.line)
        list.append(Entry(title: "Quit", run: { NSApp.terminate(nil) }))
        return list
    }

    private func entries(of n: Status.Network) -> [Entry] {
        var list = [Entry.headline(plain(n.line, 80))] + Entry.note(n.help)
        list.append(.line)
        if let on = n.on { list += [Entry(title: "On", checked: on, run: { self.turn(n, on: !on) }), .line] }
        for a in n.addresses { list.append(Entry(title: "Copy \(plain(a, 60))", run: { putOnClipboard(a) })) }
        if !n.addresses.isEmpty { list.append(.line) }
        for s in Setting.all {
            let on = n.settings[s.name] ?? false
            list.append(Entry(title: s.label, checked: on, run: { self.change(s, of: n, to: !on) }))
        }
        list += [.line, Entry(title: "Leave…", run: { self.leave(n) })]
        return list
    }
}

#if TESTING
/// Not the clipboard of whoever runs the tests.
let clipboard = NSPasteboard(name: .init("vein.app.test"))
#else
let clipboard = NSPasteboard.general
#endif

func putOnClipboard(_ text: String) {
    clipboard.clearContents()
    clipboard.setString(text, forType: .string)
}
