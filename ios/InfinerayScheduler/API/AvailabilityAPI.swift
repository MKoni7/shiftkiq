import Foundation

struct AvailabilityAPI {
    private static let api = APIClient.shared

    static func getMy(weekStart: String? = nil) async throws -> [Availability] {
        var params: [String: String]? = nil
        if let weekStart { params = ["week_start": weekStart] }
        return try await api.get("/availability/", queryParams: params)
    }

    static func submit(payload: AvailabilitySubmitPayload) async throws {
        try await api.postVoid("/availability/submit", body: payload)
    }

    static func getTemplate() async throws -> [AvailabilityTemplateSlot] {
        try await api.get("/availability/template")
    }

    static func saveTemplate(slots: [AvailabilityTemplateSlot]) async throws {
        try await api.postVoid("/availability/template", body: ["slots": slots])
    }

    static func getOrgAvailability(weekStart: String) async throws -> OrgAvailabilityResponse {
        try await api.get("/availability/org", queryParams: ["week_start": weekStart])
    }

    static func managerSubmit(workerId: String, weekStart: String, slots: [AvailabilitySlot]) async throws {
        let payload: [String: Any] = [
            "worker_id": workerId,
            "week_start": weekStart,
            "slots": slots
        ]
        // Use codable wrapper
        struct ManagerSubmitPayload: Codable {
            let worker_id: String
            let week_start: String
            let slots: [AvailabilitySlot]
        }
        let p = ManagerSubmitPayload(worker_id: workerId, week_start: weekStart, slots: slots)
        try await api.postVoid("/availability/org/submit", body: p)
    }
}
