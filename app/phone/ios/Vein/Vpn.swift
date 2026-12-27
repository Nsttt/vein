// Turns the VPN on and off. iOS runs it as a program of its own, which is in ../Tunnel.
import NetworkExtension
import UIKit

#if targetEnvironment(simulator)
/// The simulator has no VPNs. So the node runs in the app there, with an interface that leads nowhere: networks can be joined, seen and left, and no
/// packet of another app gets through.
final class Vpn {
    private let lock = NSLock()
    private var runner: Runner?
    private var why = ""

    var isOn: Bool { lock.withLock { runner != nil } }
    var trouble: String { lock.withLock { why } }

    func allow(_ then: @escaping (Bool) -> Void) { then(true) }

    func begin(_ then: @escaping () -> Void) {
        let name = UIDevice.current.name
        lock.withLock {
            guard runner == nil else { return }
            why = ""
            do {
                runner = try Runner(name: name, make: { wish in
                    if wish.addresses.isEmpty { return -1 }
                    let (ours, theirs) = try Node.pair(SOCK_DGRAM)
                    Node.run("nowhere") { while Node.read(ours) != nil {}; close(ours) }
                    return theirs
                }, ended: { [weak self] _ in self?.lost() })
            } catch { why = "Vein could not start: \(error.localizedDescription)" }
        }
        then()
    }

    private func lost() { lock.withLock { runner = nil; why = "Vein stopped unexpectedly. The log says why." } }

    func end(_ then: @escaping () -> Void) {
        lock.withLock { runner?.stop(); runner = nil }
        then()
    }
}
#else
final class Vpn {
    private let lock = NSLock()
    private var manager: NETunnelProviderManager?
    private var why = ""

    init() { load { _ in } }

    var isOn: Bool {
        switch lock.withLock({ manager })?.connection.status {
        case .connecting, .connected, .reasserting: true
        default: false
        }
    }

    var trouble: String { lock.withLock { why } }

    private func say(_ e: Error?) { lock.withLock { why = e.map { "iOS could not turn on the VPN: \($0.localizedDescription)" } ?? "" } }

    /// The setting for our VPN, if the user has allowed one already.
    private func load(_ then: @escaping (NETunnelProviderManager?) -> Void) {
        NETunnelProviderManager.loadAllFromPreferences { [self] all, _ in
            lock.withLock { manager = all?.first }
            then(all?.first)
        }
    }

    /// iOS asks only the first time.
    func allow(_ then: @escaping (Bool) -> Void) {
        load { [self] old in
            if let old, old.isEnabled { then(true); return }
            let m = old ?? NETunnelProviderManager(), p = NETunnelProviderProtocol()
            p.providerBundleIdentifier = "vein.app.tunnel"
            p.serverAddress = "Your networks"
            p.providerConfiguration = ["name": UIDevice.current.name]
            m.protocolConfiguration = p
            m.localizedDescription = "Vein"
            m.isEnabled = true
            m.saveToPreferences { [self] e in
                // It can be started only after it was read again.
                if e != nil { then(false) } else { load { then($0 != nil) } }
            }
        }
    }

    func begin(_ then: @escaping () -> Void) {
        guard let m = lock.withLock({ manager }) else { then(); return }
        // iOS keeps it on then, also after the phone was started anew.
        m.onDemandRules = [NEOnDemandRuleConnect()]
        m.isOnDemandEnabled = true
        m.saveToPreferences { [self] e in
            if let e { say(e); then(); return }
            load { [self] m in
                do { try m?.connection.startVPNTunnel(); say(nil) } catch { say(error) }
                then()
            }
        }
    }

    func end(_ then: @escaping () -> Void) {
        guard let m = lock.withLock({ manager }) else { then(); return }
        m.isOnDemandEnabled = false
        m.saveToPreferences { _ in
            m.connection.stopVPNTunnel()
            then()
        }
    }
}
#endif
