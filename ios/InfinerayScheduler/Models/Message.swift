import Foundation

struct ParticipantSummary: Codable, Identifiable {
    var id: String { user_id }
    let user_id: String
    let full_name: String
    let role: String
    let worker_type_name: String?
}

struct MessageItem: Codable, Identifiable {
    let id: String
    let conversation_id: String
    let sender_id: String
    let sender_name: String
    let body: String
    let is_system: Bool
    let delivered: Bool?
    let read: Bool?
    let delivered_at: String?
    let read_at: String?
    let created_at: String
}

struct ConversationItem: Codable, Identifiable {
    let id: String
    let title: String?
    let is_group: Bool
    let is_team_chat: Bool
    let participants: [ParticipantSummary]
    let last_message: MessageItem?
    let unread_count: Int
    let created_at: String
}

struct ConversationCreatePayload: Codable {
    let participant_ids: [String]
    let title: String?
    let initial_message: String?
}

struct MessageCreatePayload: Codable {
    let body: String
}

struct PushDeviceRegisterPayload: Codable {
    let token: String
    let platform: String
}
