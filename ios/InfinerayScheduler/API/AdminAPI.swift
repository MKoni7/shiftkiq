import Foundation

struct AdminAPI {
    private static let api = APIClient.shared

    static func getStats() async throws -> AdminStats {
        try await api.get("/admin/stats")
    }

    struct ImpersonateResponse: Codable {
        let access_token: String
        let user: User
    }

    static func impersonate(userId: String) async throws -> ImpersonateResponse {
        try await api.post("/admin/impersonate/\(userId)")
    }

    static func listOrgs() async throws -> [AdminOrg] {
        try await api.get("/admin/organizations")
    }

    static func createOrg(payload: CreateOrgPayload) async throws {
        try await api.postVoid("/admin/organizations", body: payload)
    }

    static func toggleOrg(orgId: String) async throws {
        try await api.putVoid("/admin/organizations/\(orgId)/toggle")
    }

    static func listOrgUsers(orgId: String) async throws -> [AdminOrgUser] {
        try await api.get("/admin/organizations/\(orgId)/users")
    }

    static func addUserToOrg(orgId: String, payload: AddUserToOrgPayload) async throws {
        try await api.postVoid("/admin/organizations/\(orgId)/users", body: payload)
    }

    static func toggleUser(userId: String) async throws {
        try await api.delete("/admin/users/\(userId)")
    }

    static func listAdmins() async throws -> [AdminAccount] {
        try await api.get("/admin/admins")
    }

    static func createAdmin(payload: CreateAdminPayload) async throws {
        try await api.postVoid("/admin/admins", body: payload)
    }

    static func toggleAdmin(adminId: String) async throws {
        try await api.putVoid("/admin/admins/\(adminId)/toggle")
    }
}
