import Foundation

struct AuditLogEntry: Codable, Identifiable {
    let id: String
    let user_id: String?
    let user_name: String?
    let action: String
    let entity_type: String
    let entity_id: String?
    let description: String
    let details: [String: AnyCodable]?
    let created_at: String
}

struct AuditResponse: Codable {
    let total: Int
    let logs: [AuditLogEntry]
}
