import Foundation

struct UsersAPI {
    private static let api = APIClient.shared

    static func list() async throws -> [User] {
        try await api.get("/users/")
    }

    static func create(payload: [String: AnyCodable]) async throws -> User {
        try await api.post("/users/", body: payload)
    }

    static func update(id: String, payload: [String: AnyCodable]) async throws -> User {
        try await api.put("/users/\(id)", body: payload)
    }

    static func deactivate(id: String) async throws {
        try await api.delete("/users/\(id)")
    }

    static func updateMe(payload: [String: AnyCodable]) async throws -> User {
        try await api.put("/users/me", body: payload)
    }

    static func changePassword(currentPassword: String, newPassword: String) async throws {
        struct PasswordPayload: Codable {
            let current_password: String
            let new_password: String
        }
        try await api.putVoid("/users/me/password", body: PasswordPayload(current_password: currentPassword, new_password: newPassword))
    }

    static func deleteMyAccount() async throws {
        try await api.delete("/users/me")
    }

    static func getPreferences() async throws -> NotificationPreferences {
        try await api.get("/users/me/preferences")
    }

    static func updatePreferences(prefs: [String: AnyCodable]) async throws -> NotificationPreferences {
        try await api.put("/users/me/preferences", body: prefs)
    }
}
