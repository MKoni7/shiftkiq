import Foundation

struct NewsPost: Codable, Identifiable {
    let id: String
    let organization_id: String
    let author_id: String
    let author_name: String
    let title: String
    let body: String
    let is_pinned: Bool
    let comments_disabled: Bool?
    let comment_count: Int?
    let created_at: String
    let updated_at: String
}
