import SwiftUI

struct AdminDashboardView: View {
    @State private var stats: AdminStats?
    @State private var orgs: [AdminOrg] = []
    @State private var isLoading = true

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 20) {
                    if let stats {
                        LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible())], spacing: 12) {
                            StatCard(title: "Total Organizations", value: "\(stats.total_organizations)", icon: "building.2.fill", color: .brand)
                            StatCard(title: "Active Organizations", value: "\(stats.active_organizations)", icon: "checkmark.seal.fill", color: .success)
                            StatCard(title: "Total Users", value: "\(stats.total_users)", icon: "person.3.fill", color: .info)
                            StatCard(title: "Active Users", value: "\(stats.active_users)", icon: "person.fill.checkmark", color: .success)
                        }
                        .padding(.horizontal)
                    }

                    // Recent Orgs
                    VStack(alignment: .leading, spacing: 12) {
                        SectionHeader(title: "Recent Organizations")
                            .padding(.horizontal)

                        ForEach(orgs.prefix(5)) { org in
                            HStack {
                                VStack(alignment: .leading, spacing: 4) {
                                    HStack(spacing: 6) {
                                        Text(org.name)
                                            .font(.subheadline)
                                            .fontWeight(.medium)
                                        StatusBadge(text: org.is_active ? "Active" : "Disabled",
                                                    color: org.is_active ? .success : .secondary)
                                    }
                                    if let owner = org.owner_name {
                                        Text("Owner: \(owner)")
                                            .font(.caption)
                                            .foregroundColor(.secondary)
                                    }
                                }
                                Spacer()
                                Text("\(org.user_count) users")
                                    .font(.caption)
                                    .foregroundColor(.secondary)
                            }
                            .padding()
                            .background(Color(.systemBackground))
                            .cornerRadius(10)
                            .padding(.horizontal)
                        }
                    }

                    if isLoading {
                        LoadingView()
                    }
                }
                .padding(.vertical)
            }
            .background(Color(.systemGroupedBackground))
            .navigationTitle("Admin Dashboard")
            .refreshable { await loadData() }
            .task { await loadData() }
        }
    }

    private func loadData() async {
        isLoading = true
        do {
            async let statsTask = AdminAPI.getStats()
            async let orgsTask = AdminAPI.listOrgs()
            stats = try await statsTask
            orgs = try await orgsTask
        } catch { }
        isLoading = false
    }
}
