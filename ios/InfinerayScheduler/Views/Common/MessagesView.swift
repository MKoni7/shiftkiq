import SwiftUI

struct ConversationsView: View {
    @ObservedObject var messageStore = MessageStore.shared
    @ObservedObject var authStore = AuthStore.shared
    @State private var conversations: [ConversationItem] = []
    @State private var teamChat: ConversationItem?
    @State private var isLoading = true
    @State private var showNewConversation = false
    @State private var search = ""

    private var isManagerRole: Bool {
        guard let role = authStore.user?.role else { return false }
        return role == .manager || role == .owner || role == .admin
    }

    var allConversations: [ConversationItem] {
        var all = conversations
        if let tc = teamChat, !all.contains(where: { $0.id == tc.id }) {
            all.insert(tc, at: 0)
        }
        // Sort: team chat first
        return all.sorted { a, b in
            if a.is_team_chat && !b.is_team_chat { return true }
            if !a.is_team_chat && b.is_team_chat { return false }
            return false
        }
    }

    var filteredConversations: [ConversationItem] {
        if search.isEmpty { return allConversations }
        let q = search.lowercased()
        return allConversations.filter { conv in
            let names = conv.participants.map { $0.full_name.lowercased() }.joined(separator: " ")
            return names.contains(q) || (conv.title?.lowercased().contains(q) ?? false)
        }
    }

    var body: some View {
        NavigationStack {
            Group {
                if isLoading {
                    LoadingView(message: "Loading conversations…")
                } else if conversations.isEmpty {
                    VStack(spacing: 16) {
                        EmptyStateView(
                            icon: "bubble.left.and.bubble.right",
                            title: "No Messages Yet",
                            message: "Start a conversation with your team"
                        )
                        Button {
                            showNewConversation = true
                        } label: {
                            Label("New Conversation", systemImage: "plus.message")
                        }
                        .buttonStyle(.borderedProminent)
                        .tint(.brand)
                    }
                } else {
                    List {
                        ForEach(filteredConversations) { conv in
                            NavigationLink {
                                ChatView(conversationId: conv.id)
                            } label: {
                                ConversationRow(conversation: conv, currentUserId: authStore.user?.id ?? "")
                            }
                        }
                    }
                    .listStyle(.plain)
                    .searchable(text: $search, prompt: "Search conversations")
                    .refreshable { await loadConversations() }
                }
            }
            .navigationTitle("Messages")
            .toolbar {
                ToolbarItem(placement: .navigationBarTrailing) {
                    Button {
                        showNewConversation = true
                    } label: {
                        Image(systemName: "plus.message")
                    }
                }
            }
            .sheet(isPresented: $showNewConversation) {
                NewConversationView { convId in
                    showNewConversation = false
                    Task { await loadConversations() }
                }
            }
            .task { await loadConversations() }
        }
    }

    private func loadConversations() async {
        do {
            async let convosTask = MessagesAPI.listConversations()
            async let teamTask = MessagesAPI.getTeamChat()
            conversations = try await convosTask
            teamChat = try? await teamTask
            messageStore.conversations = conversations
            messageStore.unreadCount = conversations.reduce(0) { $0 + $1.unread_count }
        } catch {
            // silent
        }
        isLoading = false
    }
}

// MARK: - Conversation Row

struct ConversationRow: View {
    let conversation: ConversationItem
    let currentUserId: String

    var displayName: String {
        if conversation.is_team_chat { return "Team Chat" }
        if let title = conversation.title { return title }
        let others = conversation.participants.filter { $0.user_id != currentUserId }
        return others.map { $0.full_name }.joined(separator: ", ")
    }

    var body: some View {
        HStack(spacing: 12) {
            // Avatar circle
            ZStack {
                Circle()
                    .fill(conversation.is_team_chat ? Color.green.opacity(0.15) : Color.brand.opacity(0.15))
                    .frame(width: 44, height: 44)
                if conversation.is_team_chat {
                    Image(systemName: "building.2.fill")
                        .font(.caption)
                        .foregroundColor(.green)
                } else if conversation.is_group {
                    Image(systemName: "person.3.fill")
                        .font(.caption)
                        .foregroundColor(.brand)
                } else {
                    Text(String(displayName.prefix(1)).uppercased())
                        .font(.headline)
                        .foregroundColor(.brand)
                }
            }

            VStack(alignment: .leading, spacing: 3) {
                HStack {
                    Text(displayName)
                        .font(.subheadline)
                        .fontWeight(conversation.unread_count > 0 ? .bold : .medium)
                        .lineLimit(1)
                    Spacer()
                    if let lastMsg = conversation.last_message {
                        Text(DateHelper.formatRelative(lastMsg.created_at))
                            .font(.caption2)
                            .foregroundColor(.secondary)
                    }
                }

                if let lastMsg = conversation.last_message {
                    HStack {
                        Text(lastMsg.sender_id == currentUserId ? "You: \(lastMsg.body)" : "\(lastMsg.sender_name.components(separatedBy: " ").first ?? ""): \(lastMsg.body)")
                            .font(.caption)
                            .foregroundColor(conversation.unread_count > 0 ? .primary : .secondary)
                            .lineLimit(1)
                        Spacer()
                        if conversation.unread_count > 0 {
                            Text("\(conversation.unread_count)")
                                .font(.caption2)
                                .fontWeight(.bold)
                                .foregroundColor(.white)
                                .frame(minWidth: 18, minHeight: 18)
                                .background(Color.brand)
                                .clipShape(Circle())
                        }
                    }
                }
            }
        }
        .padding(.vertical, 4)
    }
}

// MARK: - Chat View

struct ChatView: View {
    let conversationId: String
    @ObservedObject var authStore = AuthStore.shared
    @State private var conversation: ConversationItem?
    @State private var messages: [MessageItem] = []
    @State private var newMessage = ""
    @State private var isSending = false
    @State private var showMembers = false
    @FocusState private var inputFocused: Bool

    private let timer = Timer.publish(every: 5, on: .main, in: .common).autoconnect()

    private var isManagerRole: Bool {
        guard let role = authStore.user?.role else { return false }
        return role == .manager || role == .owner || role == .admin
    }

    var chatTitle: String {
        guard let conv = conversation else { return "Chat" }
        if conv.is_team_chat { return "Team Chat" }
        if let title = conv.title { return title }
        let others = conv.participants.filter { $0.user_id != authStore.user?.id }
        return others.map { $0.full_name }.joined(separator: ", ")
    }

    var body: some View {
        VStack(spacing: 0) {
            // Messages
            ScrollViewReader { proxy in
                ScrollView {
                    LazyVStack(spacing: 8) {
                        ForEach(messages) { msg in
                            MessageBubbleView(
                                message: msg,
                                isMine: msg.sender_id == authStore.user?.id
                            )
                            .id(msg.id)
                        }
                    }
                    .padding()
                }
                .onChange(of: messages.count) { _ in
                    if let lastId = messages.last?.id {
                        withAnimation {
                            proxy.scrollTo(lastId, anchor: .bottom)
                        }
                    }
                }
            }

            // Input bar
            HStack(spacing: 8) {
                TextField("Type a message…", text: $newMessage, axis: .vertical)
                    .textFieldStyle(.roundedBorder)
                    .lineLimit(1...4)
                    .focused($inputFocused)

                Button {
                    sendMessage()
                } label: {
                    Image(systemName: "paperplane.fill")
                        .foregroundColor(.white)
                        .frame(width: 36, height: 36)
                        .background(newMessage.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ? Color.gray : Color.brand)
                        .clipShape(Circle())
                }
                .disabled(newMessage.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty || isSending)
            }
            .padding(.horizontal)
            .padding(.vertical, 8)
            .background(Color(.systemBackground))
            .overlay(
                Divider(), alignment: .top
            )
        }
        .navigationTitle(chatTitle)
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            if conversation?.is_group == true {
                ToolbarItem(placement: .navigationBarTrailing) {
                    Button {
                        showMembers = true
                    } label: {
                        Image(systemName: "person.3")
                    }
                }
            }
        }
        .sheet(isPresented: $showMembers) {
            if let conv = conversation {
                GroupMembersView(conversation: conv, isManager: isManagerRole) {
                    Task { await loadChat() }
                }
            }
        }
        .task { await loadChat() }
        .onReceive(timer) { _ in Task { await refreshMessages() } }
    }

    private func loadChat() async {
        do {
            conversation = try await MessagesAPI.getConversation(id: conversationId)
            messages = try await MessagesAPI.listMessages(conversationId: conversationId)
            try? await MessagesAPI.markRead(conversationId: conversationId)
        } catch {
            // silent
        }
    }

    private func refreshMessages() async {
        do {
            messages = try await MessagesAPI.listMessages(conversationId: conversationId)
        } catch {
            // silent
        }
    }

    private func sendMessage() {
        let body = newMessage.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !body.isEmpty else { return }
        isSending = true
        newMessage = ""

        Task {
            do {
                let msg = try await MessagesAPI.sendMessage(conversationId: conversationId, body: body)
                messages.append(msg)
            } catch {
                newMessage = body // restore on failure
            }
            isSending = false
        }
    }
}

// MARK: - Message Bubble

struct MessageBubbleView: View {
    let message: MessageItem
    let isMine: Bool

    var body: some View {
        if message.is_system {
            Text(message.body)
                .font(.caption)
                .foregroundColor(.secondary)
                .italic()
                .frame(maxWidth: .infinity)
        } else {
            HStack {
                if isMine { Spacer(minLength: 40) }

                VStack(alignment: isMine ? .trailing : .leading, spacing: 2) {
                    if !isMine {
                        Text(message.sender_name)
                            .font(.caption2)
                            .fontWeight(.semibold)
                            .foregroundColor(.secondary)
                    }

                    Text(message.body)
                        .font(.subheadline)
                        .padding(.horizontal, 12)
                        .padding(.vertical, 8)
                        .background(isMine ? Color.brand : Color(.systemGray6))
                        .foregroundColor(isMine ? .white : .primary)
                        .cornerRadius(16, corners: isMine ? [.topLeft, .topRight, .bottomLeft] : [.topLeft, .topRight, .bottomRight])

                    HStack(spacing: 4) {
                        Text(DateHelper.formatTime(message.created_at.count > 11 ? String(message.created_at.suffix(from: message.created_at.index(message.created_at.startIndex, offsetBy: 11)).prefix(5)) : message.created_at))
                            .font(.caption2)
                            .foregroundColor(.secondary)

                        if isMine {
                            Image(systemName: (message.read ?? false) || (message.delivered ?? false) ? "checkmark.2" : "checkmark")
                                .font(.caption2.weight(.semibold))
                                .foregroundColor((message.read ?? false) ? .blue : ((message.delivered ?? false) ? .gray : .gray.opacity(0.45)))
                        }
                    }
                }

                if !isMine { Spacer(minLength: 40) }
            }
        }
    }
}

// MARK: - Corner Radius Helper

extension View {
    func cornerRadius(_ radius: CGFloat, corners: UIRectCorner) -> some View {
        clipShape(RoundedCornerShape(radius: radius, corners: corners))
    }
}

struct RoundedCornerShape: Shape {
    var radius: CGFloat
    var corners: UIRectCorner

    func path(in rect: CGRect) -> Path {
        let path = UIBezierPath(
            roundedRect: rect,
            byRoundingCorners: corners,
            cornerRadii: CGSize(width: radius, height: radius)
        )
        return Path(path.cgPath)
    }
}

// MARK: - New Conversation View

struct NewConversationView: View {
    let onCreated: (String) -> Void
    @Environment(\.dismiss) private var dismiss
    @ObservedObject var authStore = AuthStore.shared
    @State private var users: [User] = []
    @State private var selected: Set<String> = []
    @State private var search = ""
    @State private var initialMessage = ""
    @State private var groupTitle = ""
    @State private var isCreating = false
    @State private var errorMsg: String?

    private var isManagerRole: Bool {
        guard let role = authStore.user?.role else { return false }
        return role == .manager || role == .owner || role == .admin
    }

    private var isGroupChat: Bool { selected.count > 1 }

    var filteredUsers: [User] {
        let active = users.filter { $0.id != authStore.user?.id && $0.is_active }
        if search.isEmpty { return active }
        let q = search.lowercased()
        return active.filter {
            $0.full_name.lowercased().contains(q) || $0.email.lowercased().contains(q)
        }
    }

    var body: some View {
        NavigationStack {
            VStack(spacing: 0) {
                List {
                    if !selected.isEmpty {
                        Section("Selected") {
                            ForEach(Array(selected), id: \.self) { userId in
                                if let user = users.first(where: { $0.id == userId }) {
                                    HStack {
                                        Text(user.full_name)
                                            .font(.subheadline)
                                        Spacer()
                                        Button {
                                            selected.remove(userId)
                                        } label: {
                                            Image(systemName: "xmark.circle.fill")
                                                .foregroundColor(.secondary)
                                        }
                                    }
                                }
                            }
                        }
                    }

                    Section("People") {
                        ForEach(filteredUsers) { user in
                            Button {
                                if selected.contains(user.id) {
                                    selected.remove(user.id)
                                } else {
                                    selected.insert(user.id)
                                }
                            } label: {
                                HStack {
                                    VStack(alignment: .leading) {
                                        Text(user.full_name)
                                            .font(.subheadline)
                                            .foregroundColor(.primary)
                                        Text("\(user.role)\(user.worker_type_name.map { " • \($0)" } ?? "")")
                                            .font(.caption)
                                            .foregroundColor(.secondary)
                                    }
                                    Spacer()
                                    if selected.contains(user.id) {
                                        Image(systemName: "checkmark.circle.fill")
                                            .foregroundColor(.brand)
                                    }
                                }
                            }
                        }
                    }

                    Section("First Message (Optional)") {
                        TextField("Write a message…", text: $initialMessage, axis: .vertical)
                            .lineLimit(2...4)
                    }

                    if isGroupChat && isManagerRole {
                        Section("Group Name (Optional)") {
                            TextField("e.g. Morning Shift Team", text: $groupTitle)
                        }
                    }

                    if isGroupChat && !isManagerRole {
                        Section {
                            Label("Only managers can create group chats. Select one person for a private message.", systemImage: "exclamationmark.triangle")
                                .font(.caption)
                                .foregroundColor(.orange)
                        }
                    }
                }
                .searchable(text: $search, prompt: "Search people")

                if let errorMsg {
                    ErrorBanner(message: errorMsg) { self.errorMsg = nil }
                        .padding(.horizontal)
                }
            }
            .navigationTitle("New Conversation")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Create") { createConversation() }
                        .disabled(selected.isEmpty || isCreating || (isGroupChat && !isManagerRole))
                        .fontWeight(.semibold)
                }
            }
            .task { await loadUsers() }
        }
    }

    private func loadUsers() async {
        do {
            users = try await UsersAPI.list()
        } catch {
            // silent
        }
    }

    private func createConversation() {
        isCreating = true
        errorMsg = nil
        Task {
            do {
                let conv = try await MessagesAPI.createConversation(
                    participantIds: Array(selected),
                    title: isGroupChat && !groupTitle.isEmpty ? groupTitle : nil,
                    initialMessage: initialMessage.isEmpty ? nil : initialMessage
                )
                onCreated(conv.id)
            } catch {
                errorMsg = "Failed to create conversation"
            }
            isCreating = false
        }
    }
}

// MARK: - Date Helper Extension

extension DateHelper {
    static func formatRelative(_ dateString: String) -> String {
        // Simple relative date from ISO string
        let formatter = ISO8601DateFormatter()
        formatter.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        let formatterNoFrac = ISO8601DateFormatter()
        formatterNoFrac.formatOptions = [.withInternetDateTime]

        guard let date = formatter.date(from: dateString) ?? formatterNoFrac.date(from: dateString) else {
            return ""
        }

        let interval = Date().timeIntervalSince(date)
        if interval < 60 { return "now" }
        if interval < 3600 { return "\(Int(interval / 60))m" }
        if interval < 86400 { return "\(Int(interval / 3600))h" }
        if interval < 604800 { return "\(Int(interval / 86400))d" }
        return shortDateFormatter.string(from: date)
    }
}

// MARK: - Group Members View

struct GroupMembersView: View {
    let conversation: ConversationItem
    let isManager: Bool
    let onUpdated: () -> Void
    @Environment(\.dismiss) private var dismiss
    @ObservedObject var authStore = AuthStore.shared
    @State private var allUsers: [User] = []
    @State private var showAddPeople = false
    @State private var addSearch = ""

    var availableUsers: [User] {
        let participantIds = Set(conversation.participants.map { $0.user_id })
        let available = allUsers.filter { !participantIds.contains($0.id) && $0.is_active && $0.id != authStore.user?.id }
        if addSearch.isEmpty { return available }
        let q = addSearch.lowercased()
        return available.filter { $0.full_name.lowercased().contains(q) || $0.email.lowercased().contains(q) }
    }

    var body: some View {
        NavigationStack {
            List {
                Section("Members (\(conversation.participants.count))") {
                    ForEach(conversation.participants) { p in
                        HStack {
                            VStack(alignment: .leading) {
                                HStack {
                                    Text(p.full_name)
                                        .font(.subheadline)
                                    if p.user_id == authStore.user?.id {
                                        Text("(you)")
                                            .font(.caption)
                                            .foregroundColor(.secondary)
                                    }
                                }
                                Text("\(p.role)\(p.worker_type_name.map { " • \($0)" } ?? "")")
                                    .font(.caption)
                                    .foregroundColor(.secondary)
                            }
                            Spacer()
                            if isManager && p.user_id != authStore.user?.id && !conversation.is_team_chat {
                                Button(role: .destructive) {
                                    Task {
                                        try? await MessagesAPI.removeParticipant(conversationId: conversation.id, userId: p.user_id)
                                        onUpdated()
                                        dismiss()
                                    }
                                } label: {
                                    Image(systemName: "person.badge.minus")
                                        .foregroundColor(.red)
                                }
                            }
                        }
                    }
                }

                if isManager && !conversation.is_team_chat {
                    Section {
                        if showAddPeople {
                            TextField("Search people…", text: $addSearch)
                            ForEach(availableUsers) { user in
                                Button {
                                    Task {
                                        _ = try? await MessagesAPI.addParticipants(conversationId: conversation.id, userIds: [user.id])
                                        onUpdated()
                                        dismiss()
                                    }
                                } label: {
                                    HStack {
                                        VStack(alignment: .leading) {
                                            Text(user.full_name)
                                                .font(.subheadline)
                                                .foregroundColor(.primary)
                                            Text(user.role.rawValue)
                                                .font(.caption)
                                                .foregroundColor(.secondary)
                                        }
                                        Spacer()
                                        Image(systemName: "person.badge.plus")
                                            .foregroundColor(.brand)
                                    }
                                }
                            }
                            if availableUsers.isEmpty {
                                Text("No users available")
                                    .foregroundColor(.secondary)
                                    .font(.caption)
                            }
                        } else {
                            Button {
                                showAddPeople = true
                            } label: {
                                Label("Add People", systemImage: "person.badge.plus")
                            }
                        }
                    }
                }
            }
            .navigationTitle(conversation.is_team_chat ? "Team Chat Members" : "Group Members")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button("Done") { dismiss() }
                }
            }
            .task {
                if isManager {
                    allUsers = (try? await UsersAPI.list()) ?? []
                }
            }
        }
    }
}
