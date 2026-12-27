// What the screens can ask of the phone: app/phone/spec/NativeVein.ts says what each does. VeinModule.java is the same for Android.
import UIKit

@objc(VeinPhone)
final class Phone: NSObject {
    /// One after the other, so that an answer never comes before that of an earlier question.
    private let looks = DispatchQueue(label: "vein.looks"), deeds = DispatchQueue(label: "vein.deeds")
    private let vpn = Vpn()
    private static let logMost: UInt64 = 32_768

    @objc func look(_ then: @escaping ([String: Any]) -> Void) {
        looks.async { [vpn] in
            let on = vpn.isOn
            let a = Node.ask(["look"])
            then(["on": on, "trouble": vpn.trouble, "view": a.good ? a.text : ""])
        }
    }

    @objc func run(_ words: [String], then: @escaping ([String: Any]) -> Void) {
        deeds.async {
            let a = Node.ask(words)
            then(["good": a.good, "text": a.text])
        }
    }

    @objc func allow(_ then: @escaping (Bool) -> Void) { vpn.allow(then) }
    @objc func begin(_ then: @escaping () -> Void) { vpn.begin(then) }
    @objc func end(_ then: @escaping () -> Void) { vpn.end(then) }

    @objc func open(_ screen: String, id: String) { DispatchQueue.main.async { Screens.shared.open(screen, id) } }
    @objc func takeInvite(_ then: @escaping (String) -> Void) { DispatchQueue.main.async { then(Screens.shared.takeInvite()) } }
    @objc func hearInvites(_ then: (() -> Void)?) { DispatchQueue.main.async { Screens.shared.onInvite = then } }
    @objc func copy(_ text: String) { DispatchQueue.main.async { UIPasteboard.general.string = text } }

    @objc func readLog(_ then: @escaping (String) -> Void) { looks.async { then(Phone.endOfLog()) } }

    private static func endOfLog() -> String {
        guard let f = try? FileHandle(forReadingFrom: Node.folder.appendingPathComponent("vein.log")) else { return "" }
        defer { try? f.close() }
        let size = (try? f.seekToEnd()) ?? 0, from = size > logMost ? size - logMost : 0
        guard (try? f.seek(toOffset: from)) != nil, let part = try? f.readToEnd() else { return "" }
        let text = String(decoding: part, as: UTF8.self)
        // Not from the middle of a line.
        return from == 0 ? text : String(text.drop { $0 != "\n" }.dropFirst())
    }
}
