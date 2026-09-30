import Foundation

struct AppNotification: Codable, Identifiable {
    let id: String
    let title: String
    let message: String
    let type: String
    let is_read: Bool
    let meta: [String: AnyCodable]?
    let created_at: String
}
