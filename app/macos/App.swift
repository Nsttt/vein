// The Vein app: an icon in the menu bar that shows how this machine is. https://vein.nstlopez.com/docs/machine/app/ says what it does. It has no rights and no
// network access of its own, and does all it does by running `vein`.
import AppKit

final class App: NSObject, NSApplicationDelegate, NSMenuDelegate {
    static let pageKey = "page"
    /// Asks the copy that runs already to show itself.
    static let showYourself = Notification.Name("\(Bundle.main.bundleIdentifier ?? "vein.app").show")

    let atLogin: Bool
    private(set) var status = Status(state: "off", line: "Asking Vein…", help: "")
    private(set) var look = Look.away
    private(set) var icon: NSStatusItem?
    let menu = NSMenu()
    let join = JoinWindow()
    let shape: VeinShape
    private lazy var watcher = Watcher { [unowned self] in follow($0) }
    private var heard = false
    /// What waits to be said, as titles and texts.
    private var untold: [(String, String)] = []

    init(atLogin: Bool, shape: VeinShape) { self.atLogin = atLogin; self.shape = shape }

    func applicationDidFinishLaunching(_: Notification) {
        NSApp.mainMenu = keys()
        menu.delegate = self
        DistributedNotificationCenter.default().addObserver(forName: Self.showYourself, object: nil, queue: .main) { _ in MainActor.assumeIsolated { self.join.show() } }
        // At login it waits for the first word from `vein`, since it may turn out that this person has no use for it.
        if !atLogin { draw() }
        watcher.start()
    }

    func applicationWillTerminate(_: Notification) { watcher.stop() }

    /// Somebody opened the app while it runs. The icon may be hidden behind the notch, so this has to show more than that.
    func applicationShouldHandleReopen(_: NSApplication, hasVisibleWindows: Bool) -> Bool { join.show(); return false }

    private func follow(_ s: Status) {
        status = s
        let first = !heard
        heard = true
        if first && atLogin && s.state == "denied" { return NSApp.terminate(nil) }
        join.follow(s)
        draw()
        if first && !atLogin && s.state != "on" { join.show() }
    }

    private func draw() {
        look = status.state != "on" ? .away : status.problems.isEmpty && status.networks.allSatisfy { $0.state == "ok" || $0.state == "off" } ? .connected : .attention
        if icon == nil {
            icon = NSStatusBar.system.statusItem(withLength: NSStatusItem.squareLength)
            icon!.menu = menu
        }
        let words = ["Vein: \(plain(status.line, 80))"] + status.networks.prefix(8).map { "\(plain($0.name)): \(plain($0.line, 60))" }
        icon!.button?.image = shape.image(look)
        icon!.button?.toolTip = words.joined(separator: "\n")
        icon!.button?.setAccessibilityLabel(words.joined(separator: ". "))
        // Under the pointer nothing moves: a click has to do what it said there.
        if menu.highlightedItem == nil { menu.fill(entries()) }
    }

    func menuNeedsUpdate(_: NSMenu) { menu.fill(entries()) }
    /// Catches up with what came while the pointer was on an item.
    func menu(_: NSMenu, willHighlight item: NSMenuItem?) {
        guard item == nil else { return }
        DispatchQueue.main.async { if self.menu.highlightedItem == nil { self.menu.fill(self.entries()) } }
    }

    // ---- What the menu does ----

    func change(_ s: Setting, of n: Status.Network, to on: Bool) {
        let name = "“\(plain(n.name))”"
        if on && !s.question.isEmpty {
            guard ask(s.question.replacing("NAME", with: name), "\(s.meaning) This applies to everybody who uses this machine.", yes: "Turn on") else { return }
        }
        tellVein(["set", n.id, "\(s.name)=\(on ? 1 : 0)"], or: "Could not change the setting of \(name)")
    }

    /// Turns it off without leaving it, or on again. Nothing is lost that way, so this asks nothing.
    func turn(_ n: Status.Network, on: Bool) {
        tellVein(["set", n.id, "on=\(on ? 1 : 0)"], or: "Could not turn \(on ? "on" : "off") “\(plain(n.name))”")
    }

    func leave(_ n: Status.Network) {
        let name = "“\(plain(n.name))”"
        guard ask("Leave \(name)?", "This machine is then no longer on the network, for everybody who uses it. To come back, join again with an invite or the network ID: \(plain(n.id))", yes: "Leave") else { return }
        tellVein(["leave", n.id], or: "Could not leave \(name)")
    }

    private func tellVein(_ words: [String], or title: String) {
        Task {
            guard let wrong = await runVein(words).wrong else { return }
            tell(title, wrong)
        }
    }

    /// Wakes a machine, and says what came of it either way: nothing on the screen would show that otherwise.
    func wake(_ name: String) {
        Task {
            let o = await runVein(["wake", name])
            tell(o.good ? "“\(plain(name))” should wake up now" : "Could not wake “\(plain(name))”", o.text)
        }
    }

    private func tell(_ title: String, _ text: String) {
        // Not from here: what waits for the main queue, such as news from `vein`, would wait for the answer to this too.
        RunLoop.main.perform(inModes: [.common]) { MainActor.assumeIsolated { self.untold.append((title, plain(text, 800))); self.tellNext() } }
    }

    /// Says what waits to be said, unless there is a question on the screen. The end of that one comes back here.
    private func tellNext() {
        guard NSApp.modalWindow == nil, !untold.isEmpty else { return }
        let (title, text) = untold.removeFirst()
        _ = ask(title, text, yes: "OK", no: nil)
    }

    func openPage() {
        if let text = UserDefaults.standard.string(forKey: Self.pageKey), let url = pageURL(text) { browse(url) } else { askPage() }
    }

    /// Asks where the page is, and opens it.
    func askPage() {
        let field = NSTextField(string: UserDefaults.standard.string(forKey: Self.pageKey) ?? "http://localhost:9798")
        field.frame = NSRect(x: 0, y: 0, width: 300, height: 24)
        field.setAccessibilityLabel("Console address")
        var about = "The console is the web page where you manage your networks. Enter its address as you would in a browser."
        while ask("Where is your console?", about, yes: "Open", field: field) {
            if let url = pageURL(field.stringValue) {
                UserDefaults.standard.set(url.absoluteString, forKey: Self.pageKey)
                browse(url)
                return
            }
            about = "This is not a web address. It has to start with http:// or https://, such as http://localhost:9798."
        }
    }

    private func browse(_ url: URL) {
#if TESTING
        Drive.browsed.append(url.absoluteString)
#else
        NSWorkspace.shared.open(url)
#endif
    }

    /// Asks one question and waits. False also when there is another question already, which comes to the front.
    private func ask(_ title: String, _ text: String, yes: String, no: String? = "Cancel", field: NSTextField? = nil) -> Bool {
        if let other = NSApp.modalWindow { present(other); return false }
        let a = NSAlert()
        a.messageText = title
        a.informativeText = text
        a.addButton(withTitle: yes)
        if let no { a.addButton(withTitle: no) }
        a.accessoryView = field
        // Return in the field means the first button, whatever has the keyboard otherwise.
        field?.target = a.buttons[0]
        field?.action = #selector(NSButton.performClick(_:))
        field?.cell?.sendsActionOnEndEditing = false
        a.window.initialFirstResponder = field
        a.window.collectionBehavior = .moveToActiveSpace
        present(a.window)
        let yes = a.runModal() == .alertFirstButtonReturn
        // After what the answer leads to, which may be another question.
        RunLoop.main.perform(inModes: [.common]) { MainActor.assumeIsolated { self.tellNext() } }
        return yes
    }

    /// An app without a menu of its own still needs one for the keys that cut, copy, paste and close.
    private func keys() -> NSMenu {
        let edit = NSMenu(title: "Edit")
        for (title, what, key) in [("Undo", "undo:", "z"), ("Redo", "redo:", "Z"), ("Cut", "cut:", "x"), ("Copy", "copy:", "c"), ("Paste", "paste:", "v"),
                                   ("Select All", "selectAll:", "a"), ("Close", "performClose:", "w"), ("Quit", "terminate:", "q")] {
            edit.addItem(withTitle: title, action: Selector((what)), keyEquivalent: key)
        }
        let all = NSMenu()
        for m in [NSMenu(title: "Vein"), edit] { let i = NSMenuItem(); i.submenu = m; all.addItem(i) }
        return all
    }
}

/// Brings `window` to the front with the keyboard in it.
func present(_ window: NSWindow) {
#if TESTING
    // Whoever works at the machine that runs the tests keeps the keyboard, and sees nothing.
    window.alphaValue = 0
    window.ignoresMouseEvents = true
#else
    // The newer call without the word "regardless" may do nothing, and all windows here follow something that the person just did.
    NSApp.activate(ignoringOtherApps: true)
    window.makeKeyAndOrderFront(nil)
#endif
    // The system may keep another app in front. The window should be seen all the same.
    window.orderFrontRegardless()
}

/// `text` as the address of a page, or nil for anything that is not http or https.
func pageURL(_ text: String) -> URL? {
    guard let c = URLComponents(string: text.trimmingCharacters(in: .whitespacesAndNewlines)), ["http", "https"].contains(c.scheme?.lowercased()), !(c.host ?? "").isEmpty else { return nil }
    return c.url
}
