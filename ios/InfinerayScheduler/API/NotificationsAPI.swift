import Foundation

private struct UnreadCountResponse: Decodable {
    let count: Int
}

struct NotificationsAPI {
    private static let api = APIClient.shared

    static func list() async throws -> [AppNotification] {
        try await api.get("/notifications/")
    }

    static func markRead(id: String) async throws {
        try await api.postVoid("/notifications/\(id)/read")
    }

    static func markAllRead() async throws {
        try await api.postVoid("/notifications/read-all")
    }

    static func clear() async throws {
        try await api.delete("/notifications/clear")
    }

    static func unreadCount() async throws -> Int {
        let r: UnreadCountResponse = try await api.get("/notifications/unread-count")
        return r.count
    }
}
