import Foundation

struct ShiftsAPI {
    private static let api = APIClient.shared

    static func list(weekStart: String? = nil, weekEnd: String? = nil, openOnly: Bool? = nil) async throws -> [Shift] {
        var params: [String: String] = [:]
        if let weekStart { params["week_start"] = weekStart }
        if let weekEnd { params["week_end"] = weekEnd }
        if let openOnly { params["open_only"] = String(openOnly) }
        return try await api.get("/shifts/", queryParams: params.isEmpty ? nil : params)
    }

    static func listOpen() async throws -> [Shift] {
        try await api.get("/shifts/open")
    }

    static func create(payload: ShiftCreatePayload) async throws -> Shift {
        try await api.post("/shifts/", body: payload)
    }

    static func update(id: String, payload: ShiftUpdatePayload) async throws -> Shift {
        try await api.put("/shifts/\(id)", body: payload)
    }

    static func remove(id: String) async throws {
        try await api.delete("/shifts/\(id)")
    }

    static func deleteWeek(weekStart: String, weekEnd: String) async throws {
        try await APIClient.shared.requestVoid(
            method: "DELETE",
            path: "/shifts/week",
            queryParams: ["week_start": weekStart, "week_end": weekEnd]
        )
    }

    static func openForPickup(id: String) async throws -> Shift {
        try await api.post("/shifts/\(id)/open-for-pickup")
    }

    static func sickCall(id: String) async throws -> Shift {
        try await api.post("/shifts/\(id)/sick-call")
    }

    static func claim(id: String) async throws -> Shift {
        try await api.post("/shifts/\(id)/claim")
    }

    static func callOut(id: String, reason: String = "Sick") async throws -> Shift {
        try await api.post("/shifts/\(id)/call-out", queryParams: ["reason": reason])
    }

    static func submitHandover(id: String, notes: String) async throws {
        try await api.putVoid("/shifts/\(id)/handover", queryParams: ["notes": notes])
    }

    static func propagateWeek(weekStart: String) async throws -> PropagateResult {
        try await api.post("/shifts/propagate-week", queryParams: ["week_start": weekStart])
    }

    // Templates
    static func listTemplates() async throws -> [ShiftTemplate] {
        try await api.get("/shifts/templates")
    }

    static func createTemplate(payload: [String: AnyCodable]) async throws -> ShiftTemplate {
        try await api.post("/shifts/templates", body: payload)
    }

    static func updateTemplate(id: String, payload: [String: AnyCodable]) async throws -> ShiftTemplate {
        try await api.put("/shifts/templates/\(id)", body: payload)
    }

    static func deleteTemplate(id: String) async throws {
        try await api.delete("/shifts/templates/\(id)")
    }
}
