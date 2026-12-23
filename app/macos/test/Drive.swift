// Lets app/macos/test/drive.mjs use the app without a mouse: a line of JSON on the standard input says what to do, and each gets one
// line back. Only `TESTING=1 app/macos/build.sh` puts this in, so an installed app has none of it.
import AppKit

final class Drive {
    /// The pages that the app would have opened. The browser of whoever runs the tests is no part of them.
    static var browsed: [String] = []
    private let app: App
    private var opened: NSMenu?
    init(_ app: App) { self.app = app }

    private struct Order: Decodable { let what: String; var path: [String]?; var text: String? }

    func start() {
        let input = FileHandle.standardInput
        nonisolated(unsafe) var part = Data()
        input.readabilityHandler = { @Sendable handle in
            let data = handle.availableData
            // Whoever drives is gone, and an app that nobody drives should not stay.
            if data.isEmpty { exit(0) }
            part.append(data)
            while let end = part.firstIndex(of: 10) {
                let line = Data(part[..<end])
                part = Data(part[(end + 1)...])
                DispatchQueue.main.async { self.obey(try! JSONDecoder().decode(Order.self, from: line)) }
            }
        }
    }

    private func obey(_ o: Order) {
        switch o.what {
        case "look": answer(look())
        case "choose":
            var menu = app.menu
            menu.fill(app.entries())
            for title in o.path!.dropLast() { guard let next = menu.items.first(where: { $0.title == title })?.submenu else { return answer(["error": "no \(title)"]) }; menu = next }
            guard let i = menu.items.firstIndex(where: { $0.title == o.path!.last! }), menu.items[i].isEnabled else { return answer(["error": "no \(o.path!.last!)"]) }
            later { menu.performActionForItem(at: i) }
        case "press":
            guard let b = front().flatMap({ all(NSButton.self, in: $0.contentView!) })?.first(where: { $0.title == o.text }), b.isEnabled else { return answer(["error": "no button \(o.text!)"]) }
            later { b.performClick(nil) }
        case "type":
            // Through the keyboard's way in, so that a field that does not take keys fails here.
            guard let field = front()?.firstResponder as? NSTextView else { return answer(["error": "nothing takes text"]) }
            field.selectAll(nil)
            field.insertText(o.text!, replacementRange: field.selectedRange())
            answer([:])
        case "key":
            let code: (UInt16, String) = ["return": (36, "\r"), "escape": (53, "\u{1b}"), "tab": (48, "\t")][o.text!]!
            guard let w = front(), let e = NSEvent.keyEvent(with: .keyDown, location: .zero, modifierFlags: [], timestamp: 0, windowNumber: w.windowNumber, context: nil,
                characters: code.1, charactersIgnoringModifiers: code.1, isARepeat: false, keyCode: code.0) else { return answer(["error": "no window"]) }
            later { if !w.performKeyEquivalent(with: e) { w.sendEvent(e) } }
        case "copy": putOnClipboard(o.text!); answer([:])
        case "again": answer(["handled": app.applicationShouldHandleReopen(NSApp, hasVisibleWindows: false)])
        case "appearance": NSApp.appearance = NSAppearance(named: o.text == "dark" ? .darkAqua : .aqua); app.menu.appearance = NSApp.appearance; answer([:])
        case "icons": icons(o.text!); answer([:])
        case "open menu": later { self.app.icon!.button!.performClick(nil) }
        case "open submenu":
            // Such a menu opens only under a pointer. On its own it looks the same.
            let menu = app.menu.items.first { $0.title == o.text }!.submenu!
            menu.appearance = NSApp.appearance
            opened = menu
            later { menu.popUp(positioning: nil, at: NSPoint(x: 200, y: 600), in: nil) }
        case "close menu": (opened ?? app.menu).cancelTracking(); opened = nil; answer([:])
        case "shoot": answer(["files": shoot(o.text!)])
        default: answer(["error": "what is \(o.what)?"])
        }
    }

    private func answer(_ what: [String: Any]) {
        FileHandle.standardOutput.write(try! JSONSerialization.data(withJSONObject: what, options: [.withoutEscapingSlashes]) + Data([10]))
    }

    /// Does what may wait for an answer. Not in a block of the main queue, which would keep all other blocks waiting too.
    private func later(_ f: @escaping @MainActor @Sendable () -> Void) {
        answer([:])
        RunLoop.main.perform(inModes: [.common]) { MainActor.assumeIsolated(f) }
    }

    private func front() -> NSWindow? { NSApp.modalWindow ?? windows().first }
    private func windows() -> [NSWindow] { NSApp.windows.filter { $0.isVisible && $0.styleMask.contains(.titled) } }

    private func all<V: NSView>(_: V.Type, in view: NSView) -> [V] {
        if view.isHidden { return [] }
        return (view as? V).map { [$0] } ?? view.subviews.flatMap { all(V.self, in: $0) }
    }

    private func look() -> [String: Any] {
        func tree(_ m: NSMenu) -> [[String: Any]] {
            m.items.map { i in
                if i.isSeparatorItem { return ["title": "-"] }
                var d: [String: Any] = ["title": i.title, "enabled": i.isEnabled, "on": i.state == .on]
                if let s = i.subtitle { d["subtitle"] = s }
                if let s = i.submenu { d["items"] = tree(s) }
                return d
            }
        }
        // As the menu is when somebody opens it.
        if app.menu.highlightedItem == nil { app.menu.fill(app.entries()) }
        var d: [String: Any] = ["icon": app.icon == nil ? "none" : app.look.rawValue, "words": app.icon?.button?.toolTip ?? "", "label": app.icon?.button?.accessibilityLabel() ?? "", "menu": tree(app.menu)]
        d["clipboard"] = clipboard.string(forType: .string) ?? ""
        d["browsed"] = Self.browsed
        d["modal"] = NSApp.modalWindow != nil
        if let w = front() {
            d["number"] = w.windowNumber
            d["window"] = ["title": w.title, "texts": all(NSTextField.self, in: w.contentView!).map(\.stringValue).filter { !$0.isEmpty },
                           "field": all(NSTextView.self, in: w.contentView!).first?.string ?? "", "focus": (w.firstResponder as? NSView)?.accessibilityLabel() ?? "",
                           "buttons": all(NSButton.self, in: w.contentView!).filter(\.isEnabled).map(\.title)]
        }
        return d
    }

    /// Has each window of this app draw itself into a picture. The system would not give one without a permission. What the system
    /// adds behind a window, such as glass and shadow, is not in it, so the colour of a window stands in for that.
    private func shoot(_ base: String) -> [String] {
        var files: [String] = []
        for w in NSApp.windows where w.isVisible && w.frame.width > 60 && w.frame.height > 30 {
            guard let v = w.contentView?.superview ?? w.contentView, let bitmap = v.bitmapImageRepForCachingDisplay(in: v.bounds) else { continue }
            v.cacheDisplay(in: v.bounds, to: bitmap)
            let size = v.bounds.size
            let back = picture(bitmap.pixelsWide, bitmap.pixelsHigh)
            back.size = size
            NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: back)
            w.effectiveAppearance.performAsCurrentDrawingAppearance {
                NSColor.windowBackgroundColor.setFill()
                NSRect(origin: .zero, size: size).fill()
                bitmap.draw(in: NSRect(origin: .zero, size: size), from: .zero, operation: .sourceOver, fraction: 1, respectFlipped: true, hints: nil)
            }
            let file = files.isEmpty ? "\(base).png" : "\(base)-\(files.count + 1).png"
            try! back.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: file))
            files.append(file)
        }
        return files
    }

    private func picture(_ w: Int, _ h: Int) -> NSBitmapImageRep {
        NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: w, pixelsHigh: h, bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false,
                         colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
    }

    /// The three looks on a light and a dark bar, at 1x and 2x, and large to see the details.
    private func icons(_ file: String) {
        let looks: [Look] = [.connected, .attention, .away], sizes: [(CGFloat, CGFloat)] = [(16, 1), (18, 1), (22, 1), (16, 2), (18, 2), (22, 2), (128, 1)]
        let sheet = picture(1240, 320)
        for (row, dark) in [false, true].enumerated() {
            NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: sheet)
            NSColor(white: dark ? 0.12 : 0.93, alpha: 1).setFill()
            NSRect(x: 0, y: row * 160, width: 1240, height: 160).fill()
            var x: CGFloat = 12
            for look in looks { for (side, scale) in sizes {
                let px = Int(side * scale)
                let one = picture(px, px)
                NSGraphicsContext.saveGraphicsState()
                NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: one)
                app.shape.image(look).draw(in: NSRect(x: 0, y: 0, width: px, height: px))
                NSColor(white: dark ? 1 : 0, alpha: 0.85).setFill()
                NSRect(x: 0, y: 0, width: px, height: px).fill(using: .sourceAtop)
                NSGraphicsContext.restoreGraphicsState()
                one.draw(in: NSRect(x: x, y: CGFloat(row * 160) + 16, width: CGFloat(px), height: CGFloat(px)), from: .zero, operation: .sourceOver, fraction: 1, respectFlipped: false, hints: nil)
                x += CGFloat(px) + 12
            } }
        }
        try! sheet.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: file))
    }
}
