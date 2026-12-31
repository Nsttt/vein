// Runs the node, and does for it what only an app can do: it has the interface made, says what is around the phone, and looks up names.
// node/phone/phone.blood and phone_fitter.blood are the other side, and Vpn.java is the same for Android.
import Foundation
import Network

/// The interface that the node wants, with all networks in it. Without addresses it wants none.
struct Wish: Decodable {
    let number: UInt64
    let mtu: Int
    let addresses, routes, names, domains: [String]
}

final class Runner {
    private let line: Int32, tunnel: Int32
    private let writing = NSLock()
    private let paths = NWPathMonitor()
    private var stopping = false

    /// `make` answers the descriptor of the interface for a wish, which is the node's from then on, or -1 for none. `ended` hears the code with which the node ended by itself.
    init(name: String, make: @escaping (Wish) throws -> Int32, ended: @escaping (Int32) -> Void) throws {
        let common = try Node.commonHearts()
        let (a, b) = (try Node.pair(SOCK_STREAM), try Node.pair(SOCK_STREAM))
        (line, tunnel) = (a.0, b.0)
        keepLog()
        // This keeps the runner for as long as the node runs, also after everybody else has let go of it. Only it knows whether the end was wanted.
        Node.run("node") { [self] in
            let code = vein_call(a.1)
            close(a.1)
            close(b.1)
            if !isStopping { ended(code) }
        }
        // Only now that somebody reads: with the common hearts it is more than fits into the socket.
        do { try Node.write(line, ["dir": Node.folder.path, "words": ["up"], "tunnel": b.1, "name": name, "system": "iOS", "common": common]) } catch {
            stop()
            close(line)
            close(tunnel)
            throw error
        }
        listen(tunnel) { [weak self] text in
            guard let wish = try? JSONDecoder().decode(Wish.self, from: text) else { return }
            var answer: [String: Any] = ["number": wish.number]
            do { answer["fd"] = try make(wish) } catch { answer["problem"] = "iOS refused to set up the VPN: \(error.localizedDescription)" }
            if let self { try? Node.write(self.tunnel, answer) }
        }
        listen(line) { [weak self] text in
            guard let wish = try? JSONSerialization.jsonObject(with: text) as? [String: String], let host = wish["find"] else { return }
            self?.tell(["found": ["host": host, "addresses": addressesOf(host)]])
        }
        paths.pathUpdateHandler = { [weak self] p in self?.tell(["around": around(p)]) }
        paths.start(queue: DispatchQueue(label: "vein.paths"))
    }

    private var isStopping: Bool { writing.withLock { stopping } }

    /// Says again what is around the phone, for when it has slept: the ways to others are most likely gone then.
    func awake() { tell(["around": around(paths.currentPath)]) }

    /// Hangs up. That is how the node hears that it is to stop.
    func stop() {
        let first = writing.withLock { () -> Bool in defer { stopping = true }; return !stopping }
        guard first else { return }
        paths.cancel()
        // Whoever reads them closes them, and wakes up from this.
        shutdown(line, SHUT_RDWR)
        shutdown(tunnel, SHUT_RDWR)
    }

    private func tell(_ what: [String: Any]) { writing.withLock { if !stopping { try? Node.write(line, what) } } }

    /// Hands each line that comes to `hear`, on a thread of its own, until the node hangs up.
    private func listen(_ fd: Int32, _ hear: @escaping (Data) -> Void) {
        Node.run("vein line") {
            var kept = Data()
            while let part = Node.read(fd) {
                kept.append(part)
                while let end = kept.firstIndex(of: 10) {
                    hear(Data(kept[kept.startIndex..<end]))
                    kept = Data(kept[(end + 1)...])
                }
            }
            close(fd)
        }
    }
}

/// What the node writes for its log goes nowhere in an app, so it goes into the file that it looks after itself.
private func keepLog() {
    let fd = open(Node.folder.appendingPathComponent("vein.log").path, O_WRONLY | O_CREAT | O_APPEND, 0o600)
    if fd >= 0 { dup2(fd, 2); close(fd) }
}

/// The addresses that last, each with the prefix of its range, and the routers. iOS tells no app which name servers it asks, and it does not need
/// to: it sends us only the names of our networks.
private func around(_ path: NWPath) -> [String: Any] {
    guard path.status == .satisfied else { return [:] }
    // Not our own interface, nor that of any other VPN.
    let cards = Set(path.availableInterfaces.filter { $0.type != .other && $0.type != .loopback }.map(\.name))
    var addresses: [String] = []
    var first: UnsafeMutablePointer<ifaddrs>?
    guard getifaddrs(&first) == 0 else { return [:] }
    defer { freeifaddrs(first) }
    for a in sequence(first: first, next: { $0?.pointee.ifa_next }).compactMap({ $0?.pointee }) {
        guard let at = a.ifa_addr, let mask = a.ifa_netmask, cards.contains(String(cString: a.ifa_name)), let text = numeric(at) else { continue }
        addresses.append("\(text)/\(prefix(mask, of: at.pointee.sa_family))")
    }
    let gateways = path.gateways.compactMap { g -> String? in
        guard case .hostPort(let host, _) = g else { return nil }
        return "\(host)".components(separatedBy: "%")[0]
    }
    return ["addresses": addresses, "gateways": gateways, "names": [String](), "provider": ""]
}

/// The address as text, without the name of an interface, or nothing for one of another kind.
private func numeric(_ a: UnsafePointer<sockaddr>) -> String? {
    guard [AF_INET, AF_INET6].contains(Int32(a.pointee.sa_family)) else { return nil }
    var text = [CChar](repeating: 0, count: Int(NI_MAXHOST))
    guard getnameinfo(a, socklen_t(a.pointee.sa_len), &text, socklen_t(text.count), nil, 0, NI_NUMERICHOST) == 0 else { return nil }
    return String(cString: text).components(separatedBy: "%")[0]
}

private func prefix(_ mask: UnsafePointer<sockaddr>, of family: sa_family_t) -> Int {
    if Int32(family) == AF_INET {
        return mask.withMemoryRebound(to: sockaddr_in.self, capacity: 1) { $0.pointee.sin_addr.s_addr.nonzeroBitCount }
    }
    return mask.withMemoryRebound(to: sockaddr_in6.self, capacity: 1) { m in withUnsafeBytes(of: m.pointee.sin6_addr) { $0.reduce(0) { $0 + $1.nonzeroBitCount } } }
}

/// Looks up a host. In the tunnel this goes around it, as everything of the program that makes it.
private func addressesOf(_ host: String) -> [String] {
    var ask = addrinfo()
    ask.ai_socktype = SOCK_DGRAM
    var first: UnsafeMutablePointer<addrinfo>?
    guard getaddrinfo(host, nil, &ask, &first) == 0 else { return [] }
    defer { freeaddrinfo(first) }
    return sequence(first: first, next: { $0?.pointee.ai_next }).compactMap { $0?.pointee.ai_addr }.compactMap { numeric($0) }
}
