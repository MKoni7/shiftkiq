import Foundation

struct AdminStats: Codable {
    let total_organizations: Int
    let active_organizations: Int
    let total_users: Int
    let active_users: Int
}

struct AdminOrg: Codable, Identifiable {
    let id: String
    let name: String
    let slug: String
    let timezone: String
    let invite_code: String
    let is_active: Bool
    let owner_name: String?
    let owner_email: String?
    let user_count: Int
}

struct AdminOrgUser: Codable, Identifiable {
    let id: String
    let email: String
    let first_name: String
    let last_name: String
    let full_name: String
    let role: String
    let is_active: Bool
    let worker_type_id: String?
    let worker_type_name: String?
    let hourly_rate: Double?
    let overtime_multiplier: Double?
    let max_hours_per_week: Int
    let created_at: String
}

struct AdminAccount: Codable, Identifiable {
    let id: String
    let email: String
    let first_name: String
    let last_name: String
    let full_name: String
    let is_active: Bool
    let created_at: String
}

struct CreateOrgPayload: Codable {
    let org: OrgPayload
    let owner: OwnerPayload
}

struct OrgPayload: Codable {
    let name: String
    let slug: String
    let timezone: String?
}

struct OwnerPayload: Codable {
    let email: String
    let password: String
    let first_name: String
    let last_name: String
}

struct CreateAdminPayload: Codable {
    let email: String
    let password: String
    let first_name: String
    let last_name: String
}

struct AddUserToOrgPayload: Codable {
    let email: String
    let password: String
    let first_name: String
    let last_name: String
    let role: String
    let phone: String?
    let worker_type_id: String?
    let hourly_rate: Double?
    let max_hours_per_week: Int?
}
