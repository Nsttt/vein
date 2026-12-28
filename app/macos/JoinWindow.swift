// The window that takes an invite.
import AppKit

final class JoinWindow: NSObject, NSTextViewDelegate {
    // A panel, since that gets the keys also when the system does not make this app the active one, which it never promises.
    private let window = NSPanel(contentRect: NSRect(x: 0, y: 0, width: 440, height: 240), styleMask: [.titled, .closable, .nonactivatingPanel], backing: .buffered, defer: true)
    private let notice = words(""), noticeHelp = words("", small: true), trouble = words("")
    private let troubleRow = NSStackView()
    private let field = NSTextView(frame: NSRect(x: 0, y: 0, width: 400, height: 80))
    private let joinButton = NSButton(title: "Join", target: nil, action: nil), cancelButton = NSButton(title: "Cancel", target: nil, action: nil)
    private let spinner = NSProgressIndicator()
    /// Whether `vein join` runs now.
    private var busy = false
    private var deaf = false

    override init() {
        super.init()
        window.title = "Join a network"
        window.isReleasedWhenClosed = false
        window.isRestorable = false
        window.hidesOnDeactivate = false
        window.becomesKeyOnlyIfNeeded = false
        // An app without a Dock icon has no other way back to a window that is on another space.
        window.collectionBehavior = .moveToActiveSpace

        let label = words("Invite or network ID")
        field.isRichText = false
        field.font = .monospacedSystemFont(ofSize: 12, weight: .regular)
        field.textContainerInset = NSSize(width: 3, height: 5)
        field.isVerticallyResizable = true
        field.autoresizingMask = .width
        field.allowsUndo = true
        // An invite is not prose. Any help with writing would only break it.
        field.isAutomaticQuoteSubstitutionEnabled = false
        field.isAutomaticDashSubstitutionEnabled = false
        field.isAutomaticTextReplacementEnabled = false
        field.isAutomaticSpellingCorrectionEnabled = false
        field.isContinuousSpellCheckingEnabled = false
        field.isAutomaticLinkDetectionEnabled = false
        field.isAutomaticDataDetectionEnabled = false
        field.delegate = self
        field.setAccessibilityLabel(label.stringValue)
        let scroll = NSScrollView()
        scroll.documentView = field
        scroll.hasVerticalScroller = true
        scroll.borderType = .bezelBorder

        let about = words("The network gives this machine an IP address. If the network is private, whoever runs it has to approve this machine first.", small: true)
        let sign = NSImageView(image: NSImage(systemSymbolName: "exclamationmark.triangle.fill", accessibilityDescription: "Error")!)
        sign.contentTintColor = .systemRed
        sign.setContentHuggingPriority(.required, for: .horizontal)
        troubleRow.setViews([sign, trouble], in: .leading)
        troubleRow.alignment = .firstBaseline
        spinner.style = .spinning
        spinner.controlSize = .small
        spinner.isDisplayedWhenStopped = false

        joinButton.target = self
        joinButton.action = #selector(go)
        joinButton.keyEquivalent = "\r"
        cancelButton.target = self
        cancelButton.action = #selector(cancel)
        cancelButton.keyEquivalent = "\u{1b}"
        let buttons = NSStackView()
        buttons.setViews([spinner, cancelButton, joinButton], in: .trailing)

        let all = NSStackView(views: [notice, noticeHelp, label, scroll, troubleRow, about, buttons])
        notice.font = .boldSystemFont(ofSize: NSFont.systemFontSize)
        all.orientation = .vertical
        all.alignment = .leading
        all.spacing = 8
        all.setCustomSpacing(16, after: noticeHelp)
        all.setCustomSpacing(12, after: troubleRow)
        all.setCustomSpacing(16, after: about)
        // The window is as high as what is in it, and no higher.
        for stack in [all, troubleRow, buttons] { stack.setHuggingPriority(.required, for: .vertical) }
        all.edgeInsets = NSEdgeInsets(top: 16, left: 20, bottom: 20, right: 20)
        all.translatesAutoresizingMaskIntoConstraints = false
        let content = window.contentView!
        content.addSubview(all)
        NSLayoutConstraint.activate([
            all.topAnchor.constraint(equalTo: content.topAnchor), all.bottomAnchor.constraint(equalTo: content.bottomAnchor),
            all.leadingAnchor.constraint(equalTo: content.leadingAnchor), all.trailingAnchor.constraint(equalTo: content.trailingAnchor),
            all.widthAnchor.constraint(equalToConstant: 440), scroll.heightAnchor.constraint(equalToConstant: 84),
            joinButton.widthAnchor.constraint(greaterThanOrEqualToConstant: 76), cancelButton.widthAnchor.constraint(greaterThanOrEqualToConstant: 76),
        ] + all.arrangedSubviews.map { $0.widthAnchor.constraint(equalTo: all.widthAnchor, constant: -40) })
        window.initialFirstResponder = field
        say(nil)
    }

    /// Brings it up. An invite that was copied just now is there already.
    func show() {
        if !window.isVisible {
            // The text comes first, since the button goes by it.
            if !busy { if let invite = copiedInvite() { field.string = invite }; say(nil) }
            window.layoutIfNeeded()
            window.center()
        }
        present(window)
        field.selectAll(nil)
    }

    /// Says at the top when the node cannot be asked now, and why.
    func follow(_ s: Status) {
        deaf = s.isDeaf
        notice.stringValue = plain(s.line, 80)
        noticeHelp.stringValue = plain(s.help, 800)
        notice.isHidden = !deaf
        noticeHelp.isHidden = !deaf || s.help.isEmpty
        update()
    }

    private func update() {
        joinButton.isEnabled = !busy && !deaf && !field.string.allSatisfy(\.isWhitespace)
        field.isEditable = !busy
        if busy { spinner.startAnimation(nil) } else { spinner.stopAnimation(nil) }
    }

    /// Shows `text` below the field, or takes away what is there. It is read out too, since the focus stays where it is.
    private func say(_ text: String?) {
        trouble.stringValue = text.map { plain($0, 800) } ?? ""
        troubleRow.isHidden = text == nil
        update()
        guard let text else { return }
        NSAccessibility.post(element: window, notification: .announcementRequested, userInfo: [.announcement: text, .priority: NSAccessibilityPriorityLevel.high.rawValue])
    }

    @objc private func go() {
        guard joinButton.isEnabled else { return }
        busy = true
        say(nil)
        let text = field.string.trimmingCharacters(in: .whitespacesAndNewlines)
        Task {
            let wrong = await runVein(["join", text]).wrong
            busy = false
            say(wrong)
            if wrong == nil { field.string = ""; window.close() } else { window.makeFirstResponder(field) }
        }
    }

    @objc private func cancel() { window.close() }

    func textDidChange(_: Notification) { if troubleRow.isHidden { update() } else { say(nil) } }

    /// Return joins and Tab goes on, as in a field of one line. A line break makes no sense in an invite.
    func textView(_: NSTextView, doCommandBy what: Selector) -> Bool {
        switch what {
        case #selector(NSResponder.insertNewline): go()
        case #selector(NSResponder.insertTab): window.selectNextKeyView(nil)
        case #selector(NSResponder.insertBacktab): window.selectPreviousKeyView(nil)
        case #selector(NSResponder.cancelOperation): cancel()
        default: return false
        }
        return true
    }
}

/// The invite on the clipboard, or nil. macOS may ask the person before an app reads what they copied, and that question would come up
/// for anything on the clipboard and not only for an invite. So this looks only where there is no question. Pasting always works.
private func copiedInvite() -> String? {
    if #available(macOS 15.4, *), clipboard.accessBehavior != .alwaysAllow { return nil }
    guard let text = clipboard.string(forType: .string)?.trimmingCharacters(in: .whitespacesAndNewlines), text.range(of: "^vein[12](-secret)?/", options: .regularExpression) != nil, text.utf8.count < 4096 else { return nil }
    return text
}

/// Text to read, which can be selected and copied too.
private func words(_ text: String, small: Bool = false) -> NSTextField {
    let t = NSTextField(wrappingLabelWithString: text)
    if small { t.font = .systemFont(ofSize: NSFont.smallSystemFontSize); t.textColor = .secondaryLabelColor }
    return t
}
