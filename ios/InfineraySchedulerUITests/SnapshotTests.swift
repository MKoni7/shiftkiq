import XCTest

@MainActor
final class SnapshotTests: XCTestCase {

    var app: XCUIApplication!

    override func setUpWithError() throws {
        continueAfterFailure = false
        app = XCUIApplication()
        setupSnapshot(app)
        app.launch()
    }

    // MARK: - Login Screen

    func test01_LoginScreen() {
        // The app opens to the login screen when unauthenticated
        snapshot("01_Login")
    }

    // MARK: - Worker Screens
    // To capture these, log in as a worker first (manually or via launch args)

    func test02_WorkerDashboard() {
        loginIfNeeded(email: "fuad.mefleh@gmail.com", password: "password")
        waitForTabBar()
        snapshot("02_WorkerDashboard")
    }

    func test03_WorkerSchedule() {
        loginIfNeeded(email: "fuad.mefleh@gmail.com", password: "password")
        waitForTabBar()
        app.tabBars.buttons["Schedule"].tap()
        sleep(2)
        snapshot("03_WorkerSchedule")
    }

    func test04_WorkerAvailability() {
        loginIfNeeded(email: "fuad.mefleh@gmail.com", password: "password")
        waitForTabBar()
        app.tabBars.buttons["Availability"].tap()
        sleep(2)
        snapshot("04_WorkerAvailability")
    }

    func test05_WorkerMessages() {
        loginIfNeeded(email: "fuad.mefleh@gmail.com", password: "password")
        waitForTabBar()
        app.tabBars.buttons["Messages"].tap()
        sleep(2)
        snapshot("05_WorkerMessages")
    }

    // MARK: - Manager Screens
    // To capture these, log in as a manager/owner

    func test06_ManagerDashboard() {
        loginIfNeeded(email: "fuad.mefleh@gmail.com", password: "password")
        waitForTabBar()
        snapshot("06_ManagerDashboard")
    }

    func test07_ManagerScheduleBuilder() {
        loginIfNeeded(email: "fuad.mefleh@gmail.com", password: "password")
        waitForTabBar()
        app.tabBars.buttons["Schedule"].tap()
        sleep(2)
        snapshot("07_ManagerSchedule")
    }

    func test08_ManagerTeam() {
        loginIfNeeded(email: "fuad.mefleh@gmail.com", password: "password")
        waitForTabBar()
        app.tabBars.buttons["Team"].tap()
        sleep(2)
        snapshot("08_ManagerTeam")
    }

    // MARK: - Helpers

    private func loginIfNeeded(email: String, password: String) {
        // If we see the login screen, fill in credentials
        let emailField = app.textFields["Email"]
        guard emailField.waitForExistence(timeout: 5) else { return }

        emailField.tap()
        emailField.typeText(email)

        let passwordField = app.secureTextFields["Password"]
        passwordField.tap()
        passwordField.typeText(password)

        app.buttons["Sign In"].tap()

        // Wait for login to complete
        sleep(3)
    }

    private func waitForTabBar() {
        let tabBar = app.tabBars.firstMatch
        _ = tabBar.waitForExistence(timeout: 10)
        sleep(1) // Let the UI settle
    }
}
