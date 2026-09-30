import Foundation

struct TimeOffAPI {
    private static let api = APIClient.shared

    static func listMy() async throws -> [TimeOffRequest] {
        try await api.get("/time-off/")
    }

    static func create(payload: TimeOffCreatePayload) async throws -> TimeOffRequest {
        try await api.post("/time-off/", body: payload)
    }

    static func listAll(status: String? = nil) async throws -> [TimeOffRequest] {
        var params: [String: String]? = nil
        if let status { params = ["status": status] }
        return try await api.get("/time-off/all", queryParams: params)
    }

    static func review(id: String, payload: TimeOffReviewPayload) async throws {
        try await api.putVoid("/time-off/\(id)/review", body: payload)
    }
}
