import Foundation

struct WorkerTypesAPI {
    private static let api = APIClient.shared

    static func list() async throws -> [WorkerType] {
        try await api.get("/worker-types/")
    }

    static func create(payload: WorkerTypeCreatePayload) async throws -> WorkerType {
        try await api.post("/worker-types/", body: payload)
    }

    static func update(id: String, payload: WorkerTypeCreatePayload) async throws -> WorkerType {
        try await api.put("/worker-types/\(id)", body: payload)
    }

    static func remove(id: String) async throws {
        try await api.delete("/worker-types/\(id)")
    }
}
