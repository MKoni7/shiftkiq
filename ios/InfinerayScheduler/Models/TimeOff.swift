import Foundation

struct TimeOffRequest: Codable, Identifiable {
    let id: String
    let worker_id: String
    let worker_name: String?
    let start_date: String
    let end_date: String
    let reason: String?
    let status: RequestStatus
    let manager_notes: String?
    let reviewed_by: String?
    let reviewed_at: String?
    let created_at: String
}

enum RequestStatus: String, Codable {
    case pending
    case approved
    case denied
}

struct TimeOffCreatePayload: Codable {
    let start_date: String
    let end_date: String
    let reason: String?
}

struct TimeOffReviewPayload: Codable {
    let status: String
    let manager_notes: String?
}
