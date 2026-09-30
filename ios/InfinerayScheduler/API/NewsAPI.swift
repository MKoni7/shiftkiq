import Foundation

struct NewsAPI {
    private static let api = APIClient.shared

    static func list() async throws -> [NewsPost] {
        return try await api.request(method: "GET", path: "/news/")
    }

    static func create(title: String, body: String, isPinned: Bool = false, commentsDisabled: Bool = false) async throws -> NewsPost {
        let payload = NewsPostCreate(title: title, body: body, is_pinned: isPinned, comments_disabled: commentsDisabled)
        return try await api.request(method: "POST", path: "/news/", body: payload)
    }

    static func update(id: String, title: String? = nil, body: String? = nil, isPinned: Bool? = nil, commentsDisabled: Bool? = nil) async throws -> NewsPost {
        let payload = NewsPostUpdate(title: title, body: body, is_pinned: isPinned, comments_disabled: commentsDisabled)
        return try await api.request(method: "PUT", path: "/news/\(id)", body: payload)
    }

    static func delete(id: String) async throws {
        try await api.requestVoid(method: "DELETE", path: "/news/\(id)")
    }

    // MARK: - Comments

    static func listComments(postId: String) async throws -> [NewsComment] {
        return try await api.request(method: "GET", path: "/news/\(postId)/comments")
    }

    static func addComment(postId: String, body: String) async throws -> NewsComment {
        let payload = NewsCommentCreate(body: body)
        return try await api.request(method: "POST", path: "/news/\(postId)/comments", body: payload)
    }

    static func deleteComment(postId: String, commentId: String) async throws {
        try await api.requestVoid(method: "DELETE", path: "/news/\(postId)/comments/\(commentId)")
    }
}

struct NewsPostCreate: Encodable {
    let title: String
    let body: String
    let is_pinned: Bool
    let comments_disabled: Bool
}

struct NewsPostUpdate: Encodable {
    let title: String?
    let body: String?
    let is_pinned: Bool?
    let comments_disabled: Bool?
}
