// The VPN. iOS runs it as a program of its own, starts it when it is wanted, and gives it little memory. The node runs in here.
import NetworkExtension
import os

final class PacketTunnel: NEPacketTunnelProvider {
    private var runner: Runner?
    private let packets = Packets()
    private var started: ((Error?) -> Void)?

    override func startTunnel(options: [String: NSObject]?, completionHandler: @escaping (Error?) -> Void) {
        started = completionHandler
        packets.read(from: packetFlow)
        do {
            let name = (protocolConfiguration as? NETunnelProviderProtocol)?.providerConfiguration?["name"] as? String
            runner = try Runner(name: name ?? "iPhone", make: { [unowned self] in try make($0) }, ended: { [weak self] in self?.ended($0) })
        } catch {
            up(error)
            return
        }
        // A network that has not let this phone in yet needs no interface, and the node has to run all the same.
        DispatchQueue.global().asyncAfter(deadline: .now() + 3) { [weak self] in self?.up(nil) }
    }

    override func stopTunnel(with reason: NEProviderStopReason, completionHandler: @escaping () -> Void) {
        runner?.stop()
        runner = nil
        packets.end()
        completionHandler()
    }

    override func wake() { runner?.awake() }

    /// Tells iOS once how the start went.
    private func up(_ error: Error?) {
        DispatchQueue.main.async { [self] in
            started?(error)
            started = nil
        }
    }

    private func ended(_ code: Int32) {
        os_log(.error, "the node ended with %d", code)
        // Nobody knows what is left in memory. iOS starts the tunnel again, as a new program.
        if code == Node.broken { exit(1) }
        cancelTunnelWithError(Node.Failed(what: "Vein stopped unexpectedly. The log says why."))
    }

    /// Has iOS make the interface that has all networks in it, in place of the one before. It gives us packets and no descriptor, so the node gets one
    /// end of a pair of sockets.
    private func make(_ wish: Wish) throws -> Int32 {
        var failure: Error?
        let done = DispatchSemaphore(value: 0)
        setTunnelNetworkSettings(wish.addresses.isEmpty ? nil : settings(wish)) { failure = $0; done.signal() }
        done.wait()
        if let failure { throw failure }
        if wish.addresses.isEmpty { packets.end(); return -1 }
        let theirs = try packets.renew(to: packetFlow)
        up(nil)
        return theirs
    }

    private func settings(_ wish: Wish) -> NEPacketTunnelNetworkSettings {
        let s = NEPacketTunnelNetworkSettings(tunnelRemoteAddress: "127.0.0.1")
        s.mtu = NSNumber(value: wish.mtu)
        let (a, r) = (wish.addresses.compactMap(Range.init), wish.routes.compactMap(Range.init))
        let (a4, a6) = (a.filter { !$0.isV6 }, a.filter(\.isV6))
        if !a4.isEmpty {
            let v4 = NEIPv4Settings(addresses: a4.map(\.ip), subnetMasks: a4.map(\.mask))
            v4.includedRoutes = r.filter { !$0.isV6 }.map { NEIPv4Route(destinationAddress: $0.ip, subnetMask: $0.mask) }
            s.ipv4Settings = v4
        }
        if !a6.isEmpty {
            let v6 = NEIPv6Settings(addresses: a6.map(\.ip), networkPrefixLengths: a6.map { NSNumber(value: $0.prefix) })
            v6.includedRoutes = r.filter(\.isV6).map { NEIPv6Route(destinationAddress: $0.ip, networkPrefixLength: NSNumber(value: $0.prefix)) }
            s.ipv6Settings = v6
        }
        if !wish.names.isEmpty {
            let dns = NEDNSSettings(servers: wish.names)
            // Only the names of our networks come to us. All others go where they went before.
            dns.matchDomains = wish.domains
            s.dnsSettings = dns
        }
        return s
    }
}

/// An address or a network, as the node writes it: 10.0.0.2/24.
struct Range {
    let ip: String
    let prefix: Int

    init?(_ text: String) {
        let parts = text.split(separator: "/")
        guard parts.count == 2, let p = Int(parts[1]), (0...128).contains(p) else { return nil }
        (ip, prefix) = (String(parts[0]), p)
        guard isV6 || p <= 32 else { return nil }
    }

    var isV6: Bool { ip.contains(":") }

    /// 24 as 255.255.255.0.
    var mask: String {
        let bits = prefix == 0 ? 0 : UInt32.max << (32 - UInt32(prefix))
        return [24, 16, 8, 0].map { String((bits >> $0) & 255) }.joined(separator: ".")
    }
}

/// Carries packets between iOS and the socket of the node.
final class Packets {
    private let lock = NSLock()
    private var ours: Int32 = -1

    /// A new pair of sockets in place of the one before. Answers the end of the node.
    func renew(to flow: NEPacketTunnelFlow) throws -> Int32 {
        end()
        let (mine, theirs) = try Node.pair(SOCK_DGRAM)
        // The largest packet has to fit, and a few of them. The usual size takes no more than 2048 bytes.
        var room: Int32 = 256 << 10
        for fd in [mine, theirs] { for way in [SO_SNDBUF, SO_RCVBUF] { setsockopt(fd, SOL_SOCKET, way, &room, socklen_t(MemoryLayout<Int32>.size)) } }
        _ = fcntl(mine, F_SETFL, O_NONBLOCK)
        lock.withLock { ours = mine }
        Node.run("vein packets") {
            var ready = pollfd(fd: mine, events: Int16(POLLIN), revents: 0)
            var part = [UInt8](repeating: 0, count: 65_536)
            reading: while poll(&ready, 1, -1) > 0 || errno == EINTR {
                var all: [Data] = [], kinds: [NSNumber] = []
                while all.count < 64 {
                    let n = Darwin.read(mine, &part, part.count)
                    if n > 0 {
                        all.append(Data(part[0..<n]))
                        kinds.append(NSNumber(value: part[0] >> 4 == 6 ? AF_INET6 : AF_INET))
                    } else if n < 0 && errno == EAGAIN { break } else { break reading }
                }
                if !all.isEmpty { flow.writePackets(all, withProtocols: kinds) }
            }
            close(mine)
        }
        return theirs
    }

    /// Reads all that iOS has for us, for as long as the tunnel lives.
    func read(from flow: NEPacketTunnelFlow) {
        flow.readPackets { [weak self] packets, _ in
            guard let self else { return }
            lock.withLock {
                // One that does not fit any more is lost, as on any other line.
                if self.ours >= 0 { for p in packets { _ = p.withUnsafeBytes { Darwin.write(self.ours, $0.baseAddress, p.count) } } }
            }
            read(from: flow)
        }
    }

    func end() {
        lock.withLock {
            // The thread that reads it closes it.
            if ours >= 0 { shutdown(ours, SHUT_RDWR) }
            ours = -1
        }
    }
}
