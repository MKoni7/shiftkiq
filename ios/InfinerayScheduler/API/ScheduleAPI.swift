import Foundation

struct ScheduleAPI {
    private static let api = APIClient.shared

    static func list() async throws -> [ScheduleDraft] {
        try await api.get("/schedules/")
    }

    static func create(weekStart: String) async throws -> ScheduleDraft {
        try await api.post("/schedules/", body: ["week_start": weekStart])
    }

    static func get(id: String) async throws -> ScheduleDraft {
        try await api.get("/schedules/\(id)")
    }

    static func publish(id: String) async throws {
        try await api.postVoid("/schedules/\(id)/publish")
    }

    static func remove(id: String) async throws {
        try await api.delete("/schedules/\(id)")
    }
}

struct AlgorithmAPI {
    private static let api = APIClient.shared

    static func listAlgorithms() async throws -> [AlgorithmInfo] {
        try await api.get("/algorithm/algorithms")
    }

    static func run(payload: AlgorithmRunPayload) async throws -> AlgorithmResult {
        try await api.post("/algorithm/run", body: payload)
    }

    static func runFull(payload: AlgorithmRunPayload) async throws -> AlgorithmResultFull {
        try await api.post("/algorithm/run", body: payload)
    }

    static func generateFromTemplates(weekStart: String) async throws -> PropagateResult {
        try await api.post("/algorithm/generate-from-templates", queryParams: ["week_start": weekStart])
    }
}
