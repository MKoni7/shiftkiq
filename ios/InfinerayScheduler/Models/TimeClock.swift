import Foundation

struct TimeClockEntry: Codable, Identifiable {
    let id: String
    let organization_id: String
    let user_id: String
    let user_name: String?
    let shift_id: String?
    let shift_title: String?
    let shift_date: String?
    let clock_in: String
    let clock_out: String?
    let total_hours: Double?
    let notes: String?
    let manager_notes: String?
    let status: String // clocked_in, clocked_out, approved, flagged
    let created_at: String
}

struct TimeClockSummary: Codable, Identifiable {
    var id: String { user_id }
    let user_id: String
    let user_name: String
    let scheduled_hours: Double
    let actual_hours: Double
    let variance: Double
    let entries: Int
}
