import Foundation

struct MessagesAPI {
    private static let api = APIClient.shared

    // MARK: - Conversations

    static func listConversations() async throws -> [ConversationItem] {
        try await api.get("/messages/conversations")
    }

    static func getConversation(id: String) async throws -> ConversationItem {
        try await api.get("/messages/conversations/\(id)")
    }

    static func getTeamChat() async throws -> ConversationItem {
        try await api.get("/messages/team-chat")
    }

    static func createConversation(participantIds: [String], title: String? = nil, initialMessage: String? = nil) async throws -> ConversationItem {
        let payload = ConversationCreatePayload(
            participant_ids: participantIds,
            title: title,
            initial_message: initialMessage
        )
        return try await api.post("/messages/conversations", body: payload)
    }

    static func updateConversation(id: String, title: String) async throws -> ConversationItem {
        struct TitlePayload: Codable { let title: String }
        return try await api.put("/messages/conversations/\(id)", body: TitlePayload(title: title))
    }

    static func addParticipants(conversationId: String, userIds: [String]) async throws -> ConversationItem {
        struct AddPayload: Codable { let user_ids: [String] }
        return try await api.post("/messages/conversations/\(conversationId)/participants", body: AddPayload(user_ids: userIds))
    }

    static func removeParticipant(conversationId: String, userId: String) async throws {
        try await api.delete("/messages/conversations/\(conversationId)/participants/\(userId)")
    }

    // MARK: - Messages

    static func listMessages(conversationId: String, before: String? = nil) async throws -> [MessageItem] {
        var params: [String: String] = ["limit": "50"]
        if let before { params["before"] = before }
        return try await api.get("/messages/conversations/\(conversationId)/messages", queryParams: params)
    }

    static func sendMessage(conversationId: String, body: String) async throws -> MessageItem {
        let payload = MessageCreatePayload(body: body)
        return try await api.post("/messages/conversations/\(conversationId)/messages", body: payload)
    }

    static func markRead(conversationId: String) async throws {
        try await api.postVoid("/messages/conversations/\(conversationId)/read")
    }

    static func unreadCount() async throws -> Int {
        struct CountResponse: Codable { let count: Int }
        let result: CountResponse = try await api.get("/messages/unread-count")
        return result.count
    }

    // MARK: - Push Device

    static func registerPushDevice(token: String, platform: String = "ios") async throws {
        let payload = PushDeviceRegisterPayload(token: token, platform: platform)
        try await api.postVoid("/push/register", body: payload)
    }

    static func unregisterPushDevice(token: String, platform: String = "ios") async throws {
        let payload = PushDeviceRegisterPayload(token: token, platform: platform)
        try await api.requestVoid(method: "DELETE", path: "/push/unregister", body: payload)
    }
}
