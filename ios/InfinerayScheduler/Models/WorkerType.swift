import Foundation

struct WorkerType: Codable, Identifiable {
    let id: String
    let organization_id: String
    let name: String
    let color: String
    let description: String?
    let required_skills: [String]?
    let worker_count: Int
    let created_at: String
}

struct WorkerTypeCreatePayload: Codable {
    var name: String
    var color: String
    var description: String?
    var required_skills: [String]?
}
