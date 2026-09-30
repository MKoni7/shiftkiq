import Foundation

struct GeofenceSettings: Codable {
    let enabled: Bool
    let latitude: Double?
    let longitude: Double?
    let radius_meters: Double?
}

struct TimeClockAPI {
    private static let api = APIClient.shared

    // Worker
    static func myEntries(start: String? = nil, end: String? = nil) async throws -> [TimeClockEntry] {
        var params: [String: String] = [:]
        if let start { params["start"] = start }
        if let end { params["end"] = end }
        return try await api.get("/time-clock/me", queryParams: params.isEmpty ? nil : params)
    }

    static func active() async throws -> TimeClockEntry? {
        return try await api.get("/time-clock/me/active")
    }

    static func geofence() async throws -> GeofenceSettings {
        return try await api.get("/time-clock/geofence")
    }

    static func clockIn(shiftId: String? = nil, notes: String? = nil, latitude: Double? = nil, longitude: Double? = nil) async throws -> TimeClockEntry {
        var params: [String: String] = [:]
        if let shiftId { params["shift_id"] = shiftId }
        if let notes { params["notes"] = notes }
        if let latitude { params["latitude"] = String(latitude) }
        if let longitude { params["longitude"] = String(longitude) }
        return try await api.post("/time-clock/clock-in", queryParams: params.isEmpty ? nil : params)
    }

    static func clockOut(notes: String? = nil) async throws -> TimeClockEntry {
        var params: [String: String] = [:]
        if let notes { params["notes"] = notes }
        return try await api.post("/time-clock/clock-out", queryParams: params.isEmpty ? nil : params)
    }

    // Manager
    static func teamEntries(start: String? = nil, end: String? = nil, userId: String? = nil) async throws -> [TimeClockEntry] {
        var params: [String: String] = [:]
        if let start { params["start"] = start }
        if let end { params["end"] = end }
        if let userId { params["user_id"] = userId }
        return try await api.get("/time-clock/team", queryParams: params.isEmpty ? nil : params)
    }

    static func teamActive() async throws -> [TimeClockEntry] {
        return try await api.get("/time-clock/team/active")
    }

    static func teamSummary(weekStart: String) async throws -> [TimeClockSummary] {
        return try await api.get("/time-clock/team/summary", queryParams: ["week_start": weekStart])
    }

    static func approve(id: String) async throws -> TimeClockEntry {
        return try await api.put("/time-clock/\(id)/approve")
    }

    static func flag(id: String, notes: String? = nil) async throws -> TimeClockEntry {
        var params: [String: String] = [:]
        if let notes { params["manager_notes"] = notes }
        return try await api.put("/time-clock/\(id)/flag", queryParams: params.isEmpty ? nil : params)
    }
}
