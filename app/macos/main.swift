import AppKit

/// Whether this is the only copy that runs for this person. The lock goes with the process, however that ends.
func isFirst() -> Bool {
    // The folder of this person for caches. The one for temporary files loses what is old.
    var folder = [CChar](repeating: 0, count: 1024)
    guard confstr(_CS_DARWIN_USER_CACHE_DIR, &folder, folder.count) > 0 else { return true }
    let path = String(cString: &folder) + "\(Bundle.main.bundleIdentifier ?? "vein.app").lock"
    return open(path, O_CREAT | O_RDWR | O_EXLOCK | O_NONBLOCK | O_CLOEXEC, 0o600) >= 0 || errno != EWOULDBLOCK
}

let atLogin = CommandLine.arguments.contains("--at-login")
guard isFirst() else {
    if !atLogin { DistributedNotificationCenter.default().postNotificationName(App.showYourself, object: nil, userInfo: nil, deliverImmediately: true) }
    exit(0)
}
guard let file = Bundle.main.url(forResource: "icon", withExtension: "svg"), let svg = try? String(contentsOf: file, encoding: .utf8), let shape = VeinShape(svg: svg) else {
    fatalError("the icon is missing from the app")
}
let app = App(atLogin: atLogin, shape: shape)
NSApplication.shared.delegate = app
NSApp.setActivationPolicy(.accessory)
#if TESTING
Drive(app).start()
#endif
NSApp.run()
