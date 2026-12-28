// The `vein` program, which does all the work: one child that says how this machine is, and short ones that change something.
import Foundation

/// One line of `vein watch`. node/watch.blood says what the fields mean. A field that is missing is empty, and one we do not know
/// is ignored, so that this app and another version of `vein` still get along.
struct Status: Decodable {
    var state = "", line = "", help = "", address = ""
    var problems: [String] = []
    var slow: [Slow] = []
    var networks: [Network] = []
    /// The names of machines that `vein wake` can wake.
    var machines: [String] = []

    /// A member that is reached through a heart, and why.
    struct Slow: Decodable {
        var line = "", help = ""

        nonisolated init(from decoder: Decoder) throws {
            let c = try decoder.container(keyedBy: Key.self)
            line = try c.text("line")
            help = try c.text("help")
        }
    }

    struct Network: Decodable {
        var id = "", name = "", state = "", line = "", help = ""
        var addresses: [String] = []
        var settings: [String: Bool] = [:]
        /// Whether the user has it on here, or nil from a `vein` that cannot turn a network off.
        var on: Bool?

        nonisolated init(from decoder: Decoder) throws {
            let c = try decoder.container(keyedBy: Key.self)
            id = try c.decode(String.self, forKey: "id")
            name = try c.text("name")
            state = try c.text("state")
            line = try c.text("line")
            help = try c.text("help")
            addresses = try c.decodeIfPresent([String].self, forKey: "addresses") ?? []
            on = try c.decodeIfPresent(Bool.self, forKey: "on")
            for s in Setting.all { settings[s.name] = try c.decodeIfPresent(Bool.self, forKey: Key(stringValue: s.name)) ?? false }
        }
    }

    /// For what the app has to say itself, when `vein` says nothing.
    nonisolated init(state: String, line: String, help: String) { self.state = state; self.line = line; self.help = help }

    nonisolated init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: Key.self)
        state = try c.decode(String.self, forKey: "state")
        line = try c.text("line")
        help = try c.text("help")
        address = try c.text("address")
        problems = try c.decodeIfPresent([String].self, forKey: "problems") ?? []
        slow = try c.decodeIfPresent([Slow].self, forKey: "slow") ?? []
        networks = try c.decodeIfPresent([Network].self, forKey: "networks") ?? []
        machines = try c.decodeIfPresent([String].self, forKey: "machines") ?? []
    }

    /// Whether the node cannot be asked for anything now, so that joining makes no sense.
    var isDeaf: Bool { state == "off" || state == "denied" }
}

nonisolated struct Key: CodingKey, ExpressibleByStringLiteral {
    let stringValue: String
    var intValue: Int? { nil }
    init(stringValue: String) { self.stringValue = stringValue }
    init(stringLiteral: String) { stringValue = stringLiteral }
    init?(intValue: Int) { nil }
}
extension KeyedDecodingContainer where Key == Vein.Key {
    nonisolated func text(_ key: Key) throws -> String { try decodeIfPresent(String.self, forKey: key) ?? "" }
}

/// What a network may do to this machine, with the words of https://vein.nstlopez.com/docs/machine/permissions/.
nonisolated struct Setting: Sendable {
    let name: String, label: String
    /// What to ask before it is turned on, for those that take trust. `NAME` stands for the network.
    var question = "", meaning = ""

    static let all = [
        Setting(name: "allowManaged", label: "Assign an address and private routes"),
        Setting(name: "allowGlobal", label: "Use public IP ranges",
                question: "Let NAME use public IP ranges?",
                meaning: "Whoever runs the network can then pick public addresses, and your traffic to them goes through the network."),
        Setting(name: "allowDefault", label: "Send all internet traffic through the network",
                question: "Send all internet traffic through NAME?",
                meaning: "The machine at the other end can then see where your traffic goes."),
        Setting(name: "allowDNS", label: "Use the network's DNS names"),
    ]
}

/// The installed program, and never one from PATH. VEIN names another one for tests. Both are run without a shell.
nonisolated let program = URL(fileURLWithPath: ProcessInfo.processInfo.environment["VEIN"] ?? "/Library/Vein/vein")

/// How a command of `vein` ended: what it printed, or what went wrong.
nonisolated struct Outcome: Sendable {
    let good: Bool, text: String
    var wrong: String? { good ? nil : text }
}

/// Runs `vein` with `words`.
nonisolated func runVein(_ words: [String]) async -> Outcome {
    await withCheckedContinuation { done in
        DispatchQueue.global(qos: .userInitiated).async {
            let p = Process()
            let printed = Pipe(), errors = Pipe()
            p.executableURL = program
            p.arguments = words
            p.standardInput = FileHandle.nullDevice
            p.standardOutput = printed
            p.standardError = errors
            do { try p.run() } catch { return done.resume(returning: Outcome(good: false, text: "Cannot run \(program.path). Install Vein again.")) }
            // `vein` gives up by itself after half a minute. This is for one that hangs.
            let end = DispatchWorkItem { p.terminate() }
            DispatchQueue.global().asyncAfter(deadline: .now() + 60, execute: end)
            // One after the other: what these commands print fits into a pipe many times over.
            let said = String(decoding: errors.fileHandleForReading.readDataToEndOfFile(), as: UTF8.self)
            let text = String(decoding: printed.fileHandleForReading.readDataToEndOfFile(), as: UTF8.self)
            p.waitUntilExit()
            end.cancel()
            let good = p.terminationStatus == 0 && p.terminationReason == .exit
            done.resume(returning: Outcome(good: good, text: good ? text.trimmingCharacters(in: .whitespacesAndNewlines) : failure(said)))
        }
    }
}

/// The message in what a failed `vein` wrote, with a capital at the start.
nonisolated func failure(_ said: String) -> String {
    let at = said.range(of: "vein: ", options: .backwards)?.upperBound ?? said.startIndex
    let text = said[at...].trimmingCharacters(in: .whitespacesAndNewlines)
    return text.isEmpty ? "Vein did not say what went wrong." : text.prefix(1).uppercased() + text.dropFirst()
}

/// Keeps one `vein watch` running and hands on what it says.
final class Watcher {
    /// It says something at least every 15 seconds, so after this long it hangs.
#if TESTING
    static let patience = Double(ProcessInfo.processInfo.environment["VEIN_PATIENCE"] ?? "") ?? 40
#else
    static let patience = 40.0
#endif
    static let pause = 3.0

    private let tell: (Status) -> Void
    private var child: Process?
    private var part = Data()
    /// Grows with each sign of life, so that an alarm knows whether there was one since it was set.
    private var signs = 0
    /// Whether this child has said anything.
    private var spoke = false

    init(tell: @escaping (Status) -> Void) { self.tell = tell }

    func start() {
        let p = Process(), out = Pipe()
        p.executableURL = program
        p.arguments = ["watch"]
        p.standardInput = FileHandle.nullDevice
        p.standardOutput = out
        p.standardError = FileHandle.nullDevice
        out.fileHandleForReading.readabilityHandler = { @Sendable handle in
            let data = handle.availableData
            if data.isEmpty { handle.readabilityHandler = nil; return }
            DispatchQueue.main.async { self.hear(data, from: p.processIdentifier) }
        }
        p.terminationHandler = { @Sendable p in
            let pid = p.processIdentifier
            DispatchQueue.main.async { self.ended(pid) }
        }
        part = Data()
        spoke = false
        do { try p.run() } catch {
            out.fileHandleForReading.readabilityHandler = nil
            tell(Status(state: "off", line: "Vein is not installed", help: "\(program.path) is missing. Install Vein again."))
            return again()
        }
        child = p
        setAlarm()
    }

    func stop() {
        child?.terminationHandler = nil
        child?.terminate()
        child = nil
    }

    private func hear(_ data: Data, from pid: pid_t) {
        guard child?.processIdentifier == pid else { return }
        part.append(data)
        while let end = part.firstIndex(of: 10) {
            let line = part[part.startIndex..<end]
            part = Data(part[(end + 1)...])
            guard let status = try? JSONDecoder().decode(Status.self, from: line) else { continue }
            spoke = true
            setAlarm()
            tell(status)
        }
        // No line is this long. One that never ends would fill the memory.
        if part.count > 4 << 20 { part = Data() }
    }

    private func setAlarm() {
        signs += 1
        let then = signs
        // This clock stands still while the machine sleeps, and so does the child.
        DispatchQueue.main.asyncAfter(deadline: .now() + Self.patience) {
            guard then == self.signs, let p = self.child else { return }
            self.spoke = false
            kill(p.processIdentifier, SIGKILL)
        }
    }

    private func ended(_ pid: pid_t) {
        guard child?.processIdentifier == pid else { return }
        child = nil
        signs += 1
        // One that worked until now most likely works again in a moment, so that is not worth a word.
        if !spoke { tell(Status(state: "off", line: "Vein does not answer", help: "This app tries again every few seconds. If that does not help, restart the machine.")) }
        again()
    }

    private func again() { DispatchQueue.main.asyncAfter(deadline: .now() + Self.pause) { self.start() } }
}

/// Text from elsewhere as one harmless line: nothing in it can break the line, turn the direction of what follows, or be endless.
nonisolated func plain(_ text: String, _ most: Int = 36) -> String {
    let clean = text.unicodeScalars.map { c -> Unicode.Scalar in
        switch c.properties.generalCategory {
        case .control, .lineSeparator, .paragraphSeparator, .surrogate: return " "
        default: return (0x200e...0x200f).contains(c.value) || (0x202a...0x202e).contains(c.value) || (0x2066...0x2069).contains(c.value) ? " " : c
        }
    }
    var out = String.UnicodeScalarView()
    out.append(contentsOf: clean.count > most ? clean.prefix(most - 1) + ["…"] : clean)
    return String(out)
}
