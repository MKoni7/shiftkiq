import Foundation
import UserNotifications
import UIKit

/// Handles push notification registration and display.
class PushNotificationManager: NSObject, UNUserNotificationCenterDelegate {
    static let shared = PushNotificationManager()

    private override init() {
        super.init()
    }

    /// Request notification permissions and register for remote notifications.
    func requestPermission() {
        UNUserNotificationCenter.current().delegate = self
        UNUserNotificationCenter.current().requestAuthorization(
            options: [.alert, .badge, .sound]
        ) { granted, error in
            if granted {
                DispatchQueue.main.async {
                    UIApplication.shared.registerForRemoteNotifications()
                }
            }
            if let error {
                print("Push permission error: \(error.localizedDescription)")
            }
        }
    }

    /// Called when APNs returns a device token. Sends it to the backend.
    func didRegisterForRemoteNotifications(deviceToken: Data) {
        let token = deviceToken.map { String(format: "%02.2hhx", $0) }.joined()
        print("APNs device token: \(token)")

        Task {
            do {
                try await MessagesAPI.registerPushDevice(token: token, platform: "ios")
                print("Push device registered with backend")
            } catch {
                print("Failed to register push device: \(error)")
            }
        }
    }

    /// Called when registration fails.
    func didFailToRegisterForRemoteNotifications(error: Error) {
        print("Failed to register for remote notifications: \(error.localizedDescription)")
    }

    // MARK: - UNUserNotificationCenterDelegate

    /// Display notification while app is in foreground.
    func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        willPresent notification: UNNotification,
        withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void
    ) {
        completionHandler([.banner, .sound, .badge])
    }

    /// Handle notification tap.
    func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        didReceive response: UNNotificationResponse,
        withCompletionHandler completionHandler: @escaping () -> Void
    ) {
        let userInfo = response.notification.request.content.userInfo

        if let type = userInfo["type"] as? String {
            DispatchQueue.main.async {
                switch type {
                case "message":
                    // Navigate to messages — the tab view will refresh
                    Task { await MessageStore.shared.fetchUnreadCount() }
                case "shift_open":
                    // Could deep link to open shifts
                    break
                default:
                    break
                }
            }
        }

        completionHandler()
    }
}
