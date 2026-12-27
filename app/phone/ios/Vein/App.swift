// The app. Each screen is a view controller of its own, so that going back works as everywhere in iOS. What is on them comes from app/phone.
import React
import React_RCTAppDelegate
import ReactAppDependencyProvider
import UIKit

@main
final class AppDelegate: UIResponder, UIApplicationDelegate {
    func application(_ application: UIApplication, didFinishLaunchingWithOptions options: [UIApplication.LaunchOptionsKey: Any]?) -> Bool { true }
}

/// Private, or the header for VeinModule.mm would have it, which knows nothing of its parent.
private final class Bundled: RCTDefaultReactNativeFactoryDelegate {
    override func bundleURL() -> URL? {
        #if DEBUG
        RCTBundleURLProvider.sharedSettings().jsBundleURL(forBundleRoot: "index")
        #else
        Bundle.main.url(forResource: "main", withExtension: "jsbundle")
        #endif
    }
}

final class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options: UIScene.ConnectionOptions) {
        guard let scene = scene as? UIWindowScene else { return }
        let w = UIWindow(windowScene: scene)
        w.rootViewController = Screens.shared.stack
        w.makeKeyAndVisible()
        window = w
        take(options.urlContexts)
    }

    func scene(_ scene: UIScene, openURLContexts contexts: Set<UIOpenURLContext>) { take(contexts) }

    /// A link vein:INVITE only fills the field. Nothing happens before the button is pressed.
    private func take(_ links: Set<UIOpenURLContext>) {
        guard let link = links.first?.url.absoluteString, let colon = link.firstIndex(of: ":") else { return }
        let text = String(link[link.index(after: colon)...])
        Screens.shared.invited(text.removingPercentEncoding ?? text)
    }
}

final class Screens {
    static let shared = Screens()

    private let source = Bundled()
    private let factory: RCTReactNativeFactory
    let stack: UINavigationController
    /// What came with the last link, until the screen takes it. It may be a secret, so it is not among what React Native starts a screen with.
    private var came = ""
    /// Hears that another invite came while the screen for it is open.
    var onInvite: (() -> Void)?

    private init() {
        source.dependencyProvider = RCTAppDependencyProvider()
        factory = RCTReactNativeFactory(delegate: source)
        stack = UINavigationController()
        stack.navigationBar.tintColor = .label
        stack.viewControllers = [screen("Main", "")]
    }

    private func screen(_ name: String, _ id: String) -> UIViewController {
        let c = UIViewController()
        c.view = factory.rootViewFactory.view(withModuleName: name, initialProperties: ["id": id])
        c.view.backgroundColor = UIColor(named: "Sheet")
        c.restorationIdentifier = name
        c.navigationItem.backButtonTitle = "Networks"
        c.navigationItem.largeTitleDisplayMode = .never
        return c
    }

    func open(_ name: String, _ id: String) {
        if name == "Main" { stack.popToRootViewController(animated: true) } else { stack.pushViewController(screen(name, id), animated: true) }
    }

    func invited(_ text: String) {
        came = text
        if stack.topViewController?.restorationIdentifier == "Join" { onInvite?() } else { open("Join", "") }
    }

    func takeInvite() -> String { defer { came = "" }; return came }
}
