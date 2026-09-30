import Foundation
import SwiftUI

@MainActor
class MessageStore: ObservableObject {
    static let shared = MessageStore()

    @Published var conversations: [ConversationItem] = []
    @Published var unreadCount: Int = 0

    private init() {}

    func fetchConversations() async {
        do {
            let data = try await MessagesAPI.listConversations()
            conversations = data
            unreadCount = data.reduce(0) { $0 + $1.unread_count }
        } catch {
            // silent
        }
    }

    func fetchUnreadCount() async {
        do {
            unreadCount = try await MessagesAPI.unreadCount()
        } catch {
            // silent
        }
    }
}
