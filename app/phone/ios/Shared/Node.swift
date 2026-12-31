// The node, which is a library in here, both in the app and in its tunnel. Everything goes through a pair of sockets, one line of JSON at a time, as
// with the program `vein` elsewhere. app/android has the same in Node.java.
import Foundation

enum Node {
    /// What a call returns when it is done, and when the library broke off.
    static let done: Int32 = 1, broken: Int32 = 0
    /// The app and its tunnel are two programs, and this is what both may read.
    static let group = "group.vein.app"

    struct Answer {
        let good: Bool
        let text: String
    }

    struct Failed: LocalizedError {
        let what: String
        var errorDescription: String? { what }
    }

    /// Where the node keeps its keys and networks. It goes into no backup and to no other phone.
    static let folder: URL = {
        guard let shared = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: group) else {
            fatalError("this build may not use \(group)")
        }
        var f = shared.appendingPathComponent("node", isDirectory: true)
        try? FileManager.default.createDirectory(at: f, withIntermediateDirectories: true, attributes: [.posixPermissions: 0o700])
        var keep = URLResourceValues()
        keep.isExcludedFromBackup = true
        try? f.setResourceValues(keep)
        return f
    }()

    /// The signed list of common hearts that comes with the app and with its tunnel: packaging/aorta.
    static func commonHearts() throws -> String {
        guard let file = Bundle.main.url(forResource: "aorta", withExtension: nil) else { throw Failed(what: "This app came without the common hearts.") }
        return try Data(contentsOf: file).base64EncodedString()
    }

    /// Runs `words` as `vein` would, and waits for that. Not for the thread that draws.
    static func ask(_ words: [String]) -> Answer {
        do {
            let (ours, theirs) = try pair(SOCK_STREAM)
            defer { close(ours) }
            var code = broken
            let over = DispatchSemaphore(value: 0)
            run("vein \(words.first ?? "")") {
                code = vein_call(theirs)
                close(theirs)
                over.signal()
            }
            try write(ours, ["dir": folder.path, "words": words])
            let text = readAll(ours).trimmingCharacters(in: .whitespacesAndNewlines)
            over.wait()
            if code == done { return Answer(good: true, text: text) }
            return Answer(good: false, text: text.isEmpty ? "Vein did not say what went wrong." : sentence(text))
        } catch { return Answer(good: false, text: "Vein does not answer.") }
    }

    /// A thread of its own, with as much room as the node has elsewhere.
    static func run(_ name: String, _ what: @escaping () -> Void) {
        let t = Thread(block: what)
        t.name = name
        t.stackSize = 8 << 20
        t.start()
    }

    static func pair(_ kind: Int32) throws -> (Int32, Int32) {
        var ends: [Int32] = [-1, -1]
        guard socketpair(AF_UNIX, kind, 0, &ends) == 0 else { throw Failed(what: String(cString: strerror(errno))) }
        // Writing to one whose other end is gone must be an error, and not the end of this program.
        var yes: Int32 = 1
        for fd in ends { setsockopt(fd, SOL_SOCKET, SO_NOSIGPIPE, &yes, socklen_t(MemoryLayout<Int32>.size)) }
        return (ends[0], ends[1])
    }

    static func write(_ fd: Int32, _ line: [String: Any]) throws {
        let all = try JSONSerialization.data(withJSONObject: line) + Data([10])
        var at = 0
        while at < all.count {
            let n = all.withUnsafeBytes { Darwin.write(fd, $0.baseAddress! + at, all.count - at) }
            if n < 0 && errno == EINTR { continue }
            guard n > 0 else { throw Failed(what: String(cString: strerror(errno))) }
            at += n
        }
    }

    private static func readAll(_ fd: Int32) -> String {
        var all = Data()
        while let part = read(fd) { all.append(part) }
        return String(decoding: all, as: UTF8.self)
    }

    /// What there is to read, or nothing when the other side has hung up.
    static func read(_ fd: Int32) -> Data? {
        var part = [UInt8](repeating: 0, count: 65_536)
        while true {
            let n = Darwin.read(fd, &part, part.count)
            if n < 0 && errno == EINTR { continue }
            return n > 0 ? Data(part[0..<n]) : nil
        }
    }

    /// The message with a capital at the start and a full stop at the end.
    private static func sentence(_ text: String) -> String {
        text.prefix(1).uppercased() + text.dropFirst() + (text.hasSuffix(".") || text.hasSuffix("?") ? "" : ".")
    }
}
