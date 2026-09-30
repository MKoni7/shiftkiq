import SwiftUI

struct OrganizationsView: View {
    @State private var orgs: [AdminOrg] = []
    @State private var isLoading = true
    @State private var showCreateSheet = false

    // Create form
    @State private var orgName = ""
    @State private var orgSlug = ""
    @State private var orgTimezone = "America/New_York"
    @State private var ownerFirst = ""
    @State private var ownerLast = ""
    @State private var ownerEmail = ""
    @State private var ownerPassword = ""

    var body: some View {
        NavigationStack {
            Group {
                if isLoading && orgs.isEmpty {
                    LoadingView()
                } else {
                    List {
                        ForEach(orgs) { org in
                            NavigationLink {
                                OrgDetailView(org: org)
                            } label: {
                                OrgRow(org: org) {
                                    Task { await toggleOrg(org) }
                                }
                            }
                        }
                    }
                    .listStyle(.plain)
                }
            }
            .navigationTitle("Organizations")
            .toolbar {
                ToolbarItem(placement: .primaryAction) {
                    Button { showCreateSheet = true } label: {
                        Image(systemName: "plus")
                    }
                }
            }
            .refreshable { await loadData() }
            .task { await loadData() }
            .sheet(isPresented: $showCreateSheet) {
                CreateOrgSheet(
                    orgName: $orgName, orgSlug: $orgSlug, orgTimezone: $orgTimezone,
                    ownerFirst: $ownerFirst, ownerLast: $ownerLast,
                    ownerEmail: $ownerEmail, ownerPassword: $ownerPassword
                ) {
                    Task { await createOrg() }
                }
            }
        }
    }

    private func loadData() async {
        isLoading = true
        do { orgs = try await AdminAPI.listOrgs() } catch { }
        isLoading = false
    }

    private func toggleOrg(_ org: AdminOrg) async {
        do {
            try await AdminAPI.toggleOrg(orgId: org.id)
            await loadData()
        } catch { }
    }

    private func createOrg() async {
        do {
            try await AdminAPI.createOrg(payload: CreateOrgPayload(
                org: OrgPayload(name: orgName, slug: orgSlug, timezone: orgTimezone),
                owner: OwnerPayload(email: ownerEmail, password: ownerPassword,
                                    first_name: ownerFirst, last_name: ownerLast)
            ))
            showCreateSheet = false
            orgName = ""; orgSlug = ""; ownerFirst = ""; ownerLast = ""; ownerEmail = ""; ownerPassword = ""
            await loadData()
        } catch { }
    }
}

struct OrgRow: View {
    let org: AdminOrg
    let onToggle: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack(spacing: 6) {
                Text(org.name)
                    .font(.subheadline)
                    .fontWeight(.medium)
                StatusBadge(text: org.is_active ? "Active" : "Disabled", color: org.is_active ? .success : .secondary)
            }

            HStack(spacing: 12) {
                if let owner = org.owner_name {
                    Label(owner, systemImage: "person.fill")
                        .font(.caption)
                        .foregroundColor(.secondary)
                }
                Label("\(org.user_count)", systemImage: "person.3")
                    .font(.caption)
                    .foregroundColor(.secondary)
            }

            HStack {
                Text("Invite: \(org.invite_code)")
                    .font(.caption2)
                    .foregroundColor(.secondary)
                Button {
                    UIPasteboard.general.string = org.invite_code
                } label: {
                    Image(systemName: "doc.on.doc")
                        .font(.caption2)
                        .foregroundColor(.brand)
                }
            }
        }
        .padding(.vertical, 4)
        .swipeActions(edge: .trailing) {
            Button {
                onToggle()
            } label: {
                Text(org.is_active ? "Disable" : "Enable")
            }
            .tint(org.is_active ? .danger : .success)
        }
    }
}

struct CreateOrgSheet: View {
    @Binding var orgName: String
    @Binding var orgSlug: String
    @Binding var orgTimezone: String
    @Binding var ownerFirst: String
    @Binding var ownerLast: String
    @Binding var ownerEmail: String
    @Binding var ownerPassword: String
    let onSubmit: () -> Void
    @Environment(\.dismiss) var dismiss

    var body: some View {
        NavigationStack {
            Form {
                Section("Organization") {
                    TextField("Company Name", text: $orgName)
                    TextField("Slug (URL-safe)", text: $orgSlug)
                        .autocapitalization(.none)
                        .autocorrectionDisabled()
                    TextField("Timezone", text: $orgTimezone)
                }

                Section("Owner Account") {
                    TextField("First Name", text: $ownerFirst)
                    TextField("Last Name", text: $ownerLast)
                    TextField("Email", text: $ownerEmail)
                        .keyboardType(.emailAddress)
                        .autocapitalization(.none)
                    SecureField("Password", text: $ownerPassword)
                }
            }
            .navigationTitle("Create Organization")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Create") { onSubmit() }
                        .disabled(orgName.isEmpty || orgSlug.isEmpty || ownerEmail.isEmpty || ownerPassword.isEmpty)
                }
            }
        }
    }
}
