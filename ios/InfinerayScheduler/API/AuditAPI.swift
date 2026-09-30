import Foundation

struct AuditAPI {
    private static let api = APIClient.shared

    static func list(entityType: String? = nil, action: String? = nil, limit: Int = 30, offset: Int = 0) async throws -> AuditResponse {
        var params: [String: String] = [
            "limit": String(limit),
            "offset": String(offset)
        ]
        if let entityType { params["entity_type"] = entityType }
        if let action { params["action"] = action }
        return try await api.get("/audit/", queryParams: params)
    }
}
