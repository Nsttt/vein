// Uses the app as a person does, in the simulator: test.sh starts it, with a heart and an invite.
import XCTest

final class JoinTest: XCTestCase {
    private let app = XCUIApplication()

    override func setUp() { continueAfterFailure = false }

    private func see(_ what: XCUIElement, _ name: String, _ seconds: TimeInterval = 30) {
        let there = what.waitForExistence(timeout: seconds)
        let shot = XCTAttachment(screenshot: app.screenshot())
        shot.name = name
        shot.lifetime = .keepAlways
        add(shot)
        XCTAssert(there, "\(name): not there, only \(app.debugDescription)")
    }

    private func text(_ start: String) -> XCUIElement { app.staticTexts.matching(NSPredicate(format: "label BEGINSWITH %@", start)).firstMatch }
    private func button(_ start: String) -> XCUIElement { app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", start)).firstMatch }

    func testJoinsAndLeaves() throws {
        let invite = try XCTUnwrap(ProcessInfo.processInfo.environment["INVITE"], "test.sh gives one")
        app.launch()
        see(text("Not on a network yet"), "1 first start", 90)

        button("Join a network").tap()
        let field = app.textViews.firstMatch
        see(field, "2 the screen for an invite")
        field.tap()
        field.typeText("nonsense")
        app.buttons["Join"].firstMatch.tap()
        see(text("⚑"), "3 a wrong invite")
        field.tap()
        field.typeText(String(repeating: XCUIKeyboardKey.delete.rawValue, count: 12) + invite)
        app.buttons["Join"].firstMatch.tap()

        see(button("home, Connected"), "4 connected", 60)
        XCTAssertGreaterThan(text("Connected").frame.minY, 60, "the page has slid under the clock")
        button("home, Connected").tap()
        see(text("Permissions"), "5 the network")
        let names = app.switches["Use the network's DNS names"].firstMatch
        XCTAssertEqual(names.value as? String, "0")
        names.tap()
        expectation(for: NSPredicate(format: "value == '1'"), evaluatedWith: names)
        waitForExpectations(timeout: 20)
        app.navigationBars.buttons.firstMatch.tap()

        see(app.switches["home"].firstMatch, "6 back")
        app.switches["home"].firstMatch.tap()
        see(button("home, Off"), "7 off")
        // The node ends a moment later, and the app looks every two seconds.
        XCTAssertFalse(text("Vein stopped unexpectedly").waitForExistence(timeout: 5), "it was turned off, and did not stop by itself")
        app.switches["home"].firstMatch.tap()
        see(button("home, Connected"), "8 on again", 60)

        button("Log").tap()
        see(app.buttons["Copy"].firstMatch, "9 the log")
        app.navigationBars.buttons.firstMatch.tap()

        see(button("home, Connected"), "10 back from the log")
        button("home, Connected").tap()
        see(button("Leave the network"), "11 the network again")
        button("Leave the network").tap()
        see(app.alerts.firstMatch, "12 asks first")
        app.alerts.buttons["Leave"].tap()
        see(text("Not on a network yet"), "13 left")

        app.open(try XCTUnwrap(URL(string: "vein:vein1/abc/def")))
        see(app.textViews.firstMatch, "14 a link")
        XCTAssertEqual(app.textViews.firstMatch.value as? String, "vein1/abc/def")
        XCTAssert(app.buttons["Join"].firstMatch.exists, "a link only fills the field")
    }
}
