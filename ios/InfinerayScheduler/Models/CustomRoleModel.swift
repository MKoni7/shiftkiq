import Foundation

struct CustomRoleModel: Codable, Identifiable, Equatable {
    let id: String
    let organization_id: String
    let name: String
    let description: String?
    let color: String
    let can_manage_schedule: Bool
    let can_manage_employees: Bool
    let can_approve_requests: Bool
    let can_view_reports: Bool
    let can_manage_settings: Bool
    let can_manage_billing: Bool
    let created_at: String?

    static func == (lhs: CustomRoleModel, rhs: CustomRoleModel) -> Bool {
        lhs.id == rhs.id
    }

    var hasAnyManagementPermission: Bool {
        can_manage_schedule || can_manage_employees || can_approve_requests ||
        can_view_reports || can_manage_settings || can_manage_billing
    }
}
