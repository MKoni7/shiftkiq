import Foundation

struct User: Codable, Identifiable, Equatable {
    let id: String
    let email: String
    let first_name: String
    let last_name: String
    let full_name: String
    let phone: String?
    let role: UserRole
    let organization_id: String
    let worker_type_id: String?
    let worker_type_name: String?
    let worker_type_color: String?
    let worker_type_ids: [String]?
    let worker_type_names: [String]?
    let worker_type_colors: [String]?
    let hourly_rate: Double?
    let overtime_multiplier: Double?
    let max_hours_per_week: Int
    let min_hours_per_week: Int
    let seniority_date: String?
    let is_active: Bool
    let is_schedulable: Bool?
    let notification_preferences: NotificationPreferences?
    let custom_role_id: String?
    let custom_role: CustomRoleModel?
    let created_at: String

    static func == (lhs: User, rhs: User) -> Bool {
        lhs.id == rhs.id
    }
}

struct NotificationPreferences: Codable, Equatable {
    var open_shifts: String // "all" | "matching" | "none"
    var schedule_published: Bool
    var shift_assigned: Bool
    var shift_cancelled: Bool
    var shift_updated: Bool
    var swap_requests: Bool
    var time_off_status: Bool
    var shift_reminders: Bool
    var news_posts: Bool
    var email_notifications: Bool

    static let defaults = NotificationPreferences(
        open_shifts: "matching",
        schedule_published: true,
        shift_assigned: true,
        shift_cancelled: true,
        shift_updated: true,
        swap_requests: true,
        time_off_status: true,
        shift_reminders: true,
        news_posts: true,
        email_notifications: false
    )
}

enum UserRole: String, Codable, CaseIterable {
    case manager
    case worker
    case admin
    case owner
}

struct TokenResponse: Codable {
    let access_token: String
    let token_type: String?
    let user_id: String
    let role: String
    let organization_id: String?
    let full_name: String?
}

struct LoginPayload: Codable {
    let email: String
    let password: String
}

struct RegisterPayload: Codable {
    let email: String
    let password: String
    let first_name: String
    let last_name: String
    let organization_name: String
}

struct WorkerRegisterPayload: Codable {
    let email: String
    let password: String
    let first_name: String
    let last_name: String
    let invite_code: String
}
