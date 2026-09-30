import Foundation

struct NewsComment: Codable, Identifiable {
    let id: String
    let post_id: String
    let author_id: String
    let author_name: String
    let body: String
    let created_at: String
    let updated_at: String
}

struct NewsCommentCreate: Encodable {
    let body: String
}
