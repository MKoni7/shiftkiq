import Foundation

struct Shift: Codable, Identifiable {
    let id: String
    let organization_id: String
    let schedule_id: String?
    let template_id: String?
    let title: String
    let date: String
    let start_time: String
    let end_time: String
    let worker_type_id: String
    let worker_type_name: String?
    let worker_type_color: String?
    let location: String?
    let notes: String?
    let handover_notes: String?
    let status: ShiftStatus
    let assigned_to: String?
    let assigned_worker_name: String?
    let is_open_for_pickup: Bool
    let is_urgent: Bool
    let original_worker_id: String?
    let call_out_reason: String?
    let called_out_at: String?
    let duration_hours: Double
    let created_at: String
}

enum ShiftStatus: String, Codable {
    case open
    case assigned
    case completed
    case cancelled
}

struct ShiftTemplate: Codable, Identifiable {
    let id: String
    let organization_id: String
    let name: String
    let day_of_week: Int
    let start_time: String
    let end_time: String
    let worker_type_id: String?
    let worker_type_name: String?
    let worker_type_color: String?
    let required_count: Int
    let min_supervisors: Int
    let slots: [TemplateSlot]?
    let role_requirements: [TemplateRoleRequirement]?
    let location: String?
    let notes: String?
    let created_at: String
}

struct TemplateSlot: Codable, Identifiable {
    let id: String
    let worker_type_id: String
    let worker_type_name: String?
    let worker_type_color: String?
    let required_count: Int
}

struct TemplateRoleRequirement: Codable, Identifiable {
    let id: String
    let custom_role_id: String
    let custom_role_name: String?
    let custom_role_color: String?
    let required_count: Int
}

struct ShiftCreatePayload: Codable {
    var title: String
    var date: String
    var start_time: String
    var end_time: String
    var worker_type_id: String
    var location: String?
    var notes: String?
    var schedule_id: String?
}

struct ShiftUpdatePayload: Codable {
    var title: String?
    var date: String?
    var start_time: String?
    var end_time: String?
    var worker_type_id: String?
    var location: String?
    var notes: String?
    var status: String?
    var assigned_to: String?
}

struct PropagateResult: Codable {
    let schedule_id: String?
    let week_start: String?
    let shifts_created: Int
    let detail: String?
    // legacy fields kept optional for backwards compat
    let propagated: Bool?
    let source_week: String?
    let reason: String?
}
