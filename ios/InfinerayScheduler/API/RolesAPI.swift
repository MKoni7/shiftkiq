import Foundation

struct RolesAPI {
    private static let api = APIClient.shared

    static func list() async throws -> [CustomRoleModel] {
        try await api.get("/roles/")
    }

    static func create(
        name: String,
        description: String? = nil,
        color: String = "#6366f1",
        canManageSchedule: Bool = false,
        canManageEmployees: Bool = false,
        canApproveRequests: Bool = false,
        canViewReports: Bool = false,
        canManageSettings: Bool = false,
        canManageBilling: Bool = false
    ) async throws -> CustomRoleModel {
        let payload: [String: AnyCodable] = [
            "name": AnyCodable(name),
            "description": AnyCodable(description as Any),
            "color": AnyCodable(color),
            "can_manage_schedule": AnyCodable(canManageSchedule),
            "can_manage_employees": AnyCodable(canManageEmployees),
            "can_approve_requests": AnyCodable(canApproveRequests),
            "can_view_reports": AnyCodable(canViewReports),
            "can_manage_settings": AnyCodable(canManageSettings),
            "can_manage_billing": AnyCodable(canManageBilling),
        ]
        return try await api.post("/roles/", body: payload)
    }

    static func update(
        id: String,
        payload: [String: AnyCodable]
    ) async throws -> CustomRoleModel {
        try await api.put("/roles/\(id)", body: payload)
    }

    static func remove(id: String) async throws {
        try await api.delete("/roles/\(id)")
    }
}
