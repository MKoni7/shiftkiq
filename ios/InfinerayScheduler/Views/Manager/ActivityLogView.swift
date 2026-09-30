import SwiftUI

struct ActivityLogView: View {
    @State private var logs: [AuditLogEntry] = []
    @State private var total = 0
    @State private var isLoading = true
    @State private var offset = 0
    @State private var selectedEntityType: String?
    @State private var errorMessage: String?

    let entityTypes = ["shifts", "templates", "schedules", "availability", "time_off", "swaps", "bids", "employees"]
    let limit = 30

    private func actionColor(_ action: String) -> Color {
        switch action.lowercased() {
        case let a where a.contains("create"): return .success
        case let a where a.contains("update") || a.contains("edit"): return .info
        case let a where a.contains("delete") || a.contains("remove"): return .danger
        case let a where a.contains("approve"): return .success
        case let a where a.contains("deny") || a.contains("reject"): return .danger
        default: return .secondary
        }
    }

    var body: some View {
        VStack(spacing: 0) {
            // Entity filter
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 8) {
                    FilterChip(label: "All", isSelected: selectedEntityType == nil) {
                        selectedEntityType = nil
                        offset = 0
                        Task { await loadData() }
                    }
                    ForEach(entityTypes, id: \.self) { type in
                        FilterChip(label: type.replacingOccurrences(of: "_", with: " ").capitalized,
                                   isSelected: selectedEntityType == type) {
                            selectedEntityType = type
                            offset = 0
                            Task { await loadData() }
                        }
                    }
                }
                .padding(.horizontal)
                .padding(.vertical, 8)
            }
            .background(Color(.systemBackground))

            if isLoading {
                LoadingView()
            } else if logs.isEmpty {
                EmptyStateView(icon: "list.bullet.rectangle", title: "No Activity")
            } else {
                List {
                    ForEach(logs) { log in
                        VStack(alignment: .leading, spacing: 6) {
                            HStack {
                                Text(log.user_name ?? "System")
                                    .font(.subheadline)
                                    .fontWeight(.medium)
                                Spacer()
                                Text(formatTimestamp(log.created_at))
                                    .font(.caption2)
                                    .foregroundColor(.secondary)
                            }

                            HStack(spacing: 6) {
                                StatusBadge(text: log.action, color: actionColor(log.action))
                                Text(log.entity_type.replacingOccurrences(of: "_", with: " "))
                                    .font(.caption)
                                    .foregroundColor(.secondary)
                            }

                            Text(log.description)
                                .font(.caption)
                                .foregroundColor(.secondary)
                                .lineLimit(2)
                        }
                        .padding(.vertical, 4)
                    }

                    // Pagination
                    if logs.count < total {
                        HStack {
                            Spacer()
                            Button("Load More") {
                                offset += limit
                                Task { await loadMore() }
                            }
                            .font(.subheadline)
                            .foregroundColor(.brand)
                            Spacer()
                        }
                    }
                }
                .listStyle(.plain)
            }
        }
        .background(Color(.systemGroupedBackground))
        .navigationTitle("Activity Log")
        .task { await loadData() }
        .refreshable { offset = 0; await loadData() }
    }

    private func loadData() async {
        isLoading = true
        do {
            let response = try await AuditAPI.list(entityType: selectedEntityType, limit: limit, offset: offset)
            logs = response.logs
            total = response.total
        } catch {
            errorMessage = error.localizedDescription
        }
        isLoading = false
    }

    private func loadMore() async {
        do {
            let response = try await AuditAPI.list(entityType: selectedEntityType, limit: limit, offset: offset)
            logs.append(contentsOf: response.logs)
            total = response.total
        } catch { }
    }

    private func formatTimestamp(_ ts: String) -> String {
        // Simple truncation for display
        String(ts.prefix(16)).replacingOccurrences(of: "T", with: " ")
    }
}

struct FilterChip: View {
    let label: String
    let isSelected: Bool
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            Text(label)
                .font(.caption)
                .fontWeight(.medium)
                .padding(.horizontal, 12)
                .padding(.vertical, 6)
                .background(isSelected ? Color.brand : Color(.systemGray5))
                .foregroundColor(isSelected ? .white : .primary)
                .cornerRadius(16)
        }
    }
}
