import Foundation

struct Availability: Codable, Identifiable {
    let id: String
    let worker_id: String
    let week_start: String
    let day_of_week: Int
    let start_time: String
    let end_time: String
    let notes: String?
}

struct AvailabilitySlot: Codable {
    var day_of_week: Int
    var start_time: String
    var end_time: String
    var notes: String?
}

struct AvailabilitySubmitPayload: Codable {
    let week_start: String
    let slots: [AvailabilitySlot]
}

struct AvailabilityTemplateSlot: Codable {
    var day_of_week: Int
    var start_time: String
    var end_time: String
    var is_available: Bool
}

struct OrgAvailabilityEntry: Codable {
    let id: String
    let worker_id: String
    let worker_name: String
    let day_of_week: Int
    let start_time: String
    let end_time: String
    let source: String
}

struct OrgMissingWorker: Codable, Identifiable {
    let id: String
    let name: String
    let worker_type: String?
}

struct OrgAvailabilityResponse: Codable {
    let availability: [OrgAvailabilityEntry]
    let workers_without_availability: [OrgMissingWorker]
}
