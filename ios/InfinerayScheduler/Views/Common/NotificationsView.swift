import SwiftUI

struct NotificationsView: View {
    @State private var notifications: [AppNotification] = []
    @State private var isLoading = true
    @State private var errorMessage: String?

    var body: some View {
        Group {
            if isLoading && notifications.isEmpty {
                LoadingView()
            } else if notifications.isEmpty {
                EmptyStateView(
                    icon: "bell.slash",
                    title: "No Notifications",
                    message: "You're all caught up!"
                )
            } else {
                List {
                    ForEach(notifications) { notification in
                        NotificationRow(notification: notification)
                            .contentShape(Rectangle())
                            .onTapGesture {
                                guard !notification.is_read else { return }
                                Task { await markRead(notification) }
                            }
                            .listRowBackground(
                                notification.is_read ? Color.clear : Color.brand.opacity(0.05)
                            )
                    }
                }
                .listStyle(.plain)
            }
        }
        .navigationTitle("Notifications")
        .toolbar {
            if !notifications.isEmpty {
                ToolbarItem(placement: .primaryAction) {
                    Menu {
                        Button {
                            Task { await markAllRead() }
                        } label: {
                            Label("Mark All Read", systemImage: "envelope.open")
                        }
                        Button(role: .destructive) {
                            Task { await clearAll() }
                        } label: {
                            Label("Clear All", systemImage: "trash")
                        }
                    } label: {
                        Image(systemName: "ellipsis.circle")
                    }
                }
            }
        }
        .alert("Error", isPresented: .constant(errorMessage != nil), actions: {
            Button("OK") { errorMessage = nil }
        }, message: {
            Text(errorMessage ?? "")
        })
        .refreshable { await load() }
        .task { await load() }
    }

    private func load() async {
        isLoading = notifications.isEmpty
        do {
            notifications = try await NotificationsAPI.list()
        } catch {
            errorMessage = error.localizedDescription
        }
        isLoading = false
    }

    private func markRead(_ notification: AppNotification) async {
        do {
            try await NotificationsAPI.markRead(id: notification.id)
            await load()
        } catch { }
    }

    private func markAllRead() async {
        do {
            try await NotificationsAPI.markAllRead()
            await load()
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    private func clearAll() async {
        do {
            try await NotificationsAPI.clear()
            notifications = []
        } catch {
            errorMessage = error.localizedDescription
        }
    }
}

// MARK: - Row

struct NotificationRow: View {
    let notification: AppNotification

    private var icon: String {
        switch notification.type {
        case "shift_assigned":        return "calendar.badge.plus"
        case "shift_cancelled":       return "calendar.badge.minus"
        case "shift_updated":         return "calendar"
        case "time_off_approved":     return "checkmark.circle.fill"
        case "time_off_denied":       return "xmark.circle.fill"
        case "swap_request":          return "arrow.left.arrow.right"
        case "schedule_published":    return "calendar.badge.checkmark"
        case "news_post":             return "newspaper"
        case "open_shift":            return "briefcase.fill"
        default:                      return "bell.fill"
        }
    }

    private var iconColor: Color {
        switch notification.type {
        case "time_off_approved", "shift_assigned", "schedule_published": return .success
        case "time_off_denied", "shift_cancelled":                         return .red
        case "swap_request":                                               return .info
        case "news_post", "open_shift":                                    return .brand
        default:                                                           return .secondary
        }
    }

    var body: some View {
        HStack(spacing: 12) {
            ZStack {
                Circle()
                    .fill(iconColor.opacity(0.15))
                    .frame(width: 40, height: 40)
                Image(systemName: icon)
                    .font(.system(size: 16))
                    .foregroundColor(iconColor)
            }
            VStack(alignment: .leading, spacing: 3) {
                Text(notification.title)
                    .font(.subheadline)
                    .fontWeight(notification.is_read ? .regular : .semibold)
                Text(notification.message)
                    .font(.caption)
                    .foregroundColor(.secondary)
                    .lineLimit(2)
                Text(DateHelper.formatAPIDate(String(notification.created_at.prefix(10))))
                    .font(.caption2)
                    .foregroundColor(.secondary)
            }
            Spacer()
            if !notification.is_read {
                Circle()
                    .fill(Color.brand)
                    .frame(width: 8, height: 8)
            }
        }
        .padding(.vertical, 4)
    }
}
