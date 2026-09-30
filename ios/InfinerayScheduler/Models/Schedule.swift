import Foundation

struct ScheduleDraft: Codable, Identifiable {
    let id: String
    let organization_id: String
    let week_start: String
    let status: ScheduleStatus
    let algorithm_used: String?
    let coverage_pct: Double?
    let estimated_cost: Double?
    let published_at: String?
    let created_at: String
    let shift_count: Int
    let filled_count: Int
}

enum ScheduleStatus: String, Codable {
    case draft
    case published
    case archived
}

struct AlgorithmResult: Codable {
    let schedule_id: String
    let week_start: String
    let algorithm: String
    let assignments: [Assignment]
    let unassigned_shift_ids: [String]
    let stats: AlgorithmStats
}

struct Assignment: Codable {
    let shift_id: String
    let worker_id: String
    let worker_name: String?
    let shift_title: String?
    let shift_date: String?
}

struct AlgorithmStats: Codable {
    let coverage_pct: Double
    let total_shifts: Int
    let filled_shifts: Int
    let unassigned_shifts: Int
    let estimated_cost: Double
    let overtime_hours: Double?
    let overtime_cost: Double?
    let budget_limit: Double?
    let hours_distribution: [String: Double]?
    let warnings: [String]?
}

/// Full result returned by /algorithm/run — includes shift_preview
struct AlgorithmResultFull: Codable {
    let schedule_id: String
    let week_start: String
    let algorithm: String
    let assignments: [Assignment]
    let unassigned_shift_ids: [String]
    let shift_preview: [ShiftPreviewItem]
    let stats: AlgorithmStats
}

struct AlgorithmInfo: Codable {
    let key: String
    let description: String
}

struct AlgorithmRunPayload: Codable {
    let week_start: String
    let algorithm: String
    let schedule_id: String?
    let params: [String: AnyCodable]
}
