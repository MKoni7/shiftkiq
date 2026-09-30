import SwiftUI

struct OrgDetailView: View {
    let org: AdminOrg
    @ObservedObject var authStore = AuthStore.shared
    @State private var users: [AdminOrgUser] = []
    @State private var isLoading = true
    @State private var showAddUser = false

    // Add user form
    @State private var formFirst = ""
    @State private var formLast = ""
    @State private var formEmail = ""
    @State private var formPassword = ""
    @State private var formRole = "worker"
    @State private var formRate = ""
    @State private var formMaxHours = "40"

    private var managers: [AdminOrgUser] {
        users.filter { $0.role == "manager" }
    }
    private var workers: [AdminOrgUser] {
        users.filter { $0.role == "worker" }
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 20) {
                // Org Info
                VStack(alignment: .leading, spacing: 8) {
                    HStack {
                        Text(org.name)
                            .font(.title2)
                            .fontWeight(.bold)
                        Spacer()
                        StatusBadge(text: org.is_active ? "Active" : "Disabled",
                                    color: org.is_active ? .success : .secondary)
                    }
                    HStack(spacing: 12) {
                        Label("\(org.user_count) users", systemImage: "person.3")
                        Label("Invite: \(org.invite_code)", systemImage: "envelope")
                    }
                    .font(.caption)
                    .foregroundColor(.secondary)
                }
                .padding()
                .background(Color(.systemBackground))
                .cornerRadius(12)
                .padding(.horizontal)

                // Managers
                VStack(alignment: .leading, spacing: 12) {
                    SectionHeader(title: "Managers (\(managers.count))")
                        .padding(.horizontal)
                    ForEach(managers) { user in
                        OrgUserRow(user: user) {
                            Task { await impersonate(user) }
                        } onToggle: {
                            Task { await toggleUser(user) }
                        }
                        .padding(.horizontal)
                    }
                    if managers.isEmpty {
                        Text("No managers")
                            .font(.caption)
                            .foregroundColor(.secondary)
                            .padding(.horizontal)
                    }
                }

                // Workers
                VStack(alignment: .leading, spacing: 12) {
                    SectionHeader(title: "Workers (\(workers.count))")
                        .padding(.horizontal)
                    ForEach(workers) { user in
                        OrgUserRow(user: user) {
                            Task { await impersonate(user) }
                        } onToggle: {
                            Task { await toggleUser(user) }
                        }
                        .padding(.horizontal)
                    }
                    if workers.isEmpty {
                        Text("No workers")
                            .font(.caption)
                            .foregroundColor(.secondary)
                            .padding(.horizontal)
                    }
                }
            }
            .padding(.vertical)
        }
        .background(Color(.systemGroupedBackground))
        .navigationTitle("Organization")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .primaryAction) {
                Button { showAddUser = true } label: {
                    Image(systemName: "person.badge.plus")
                }
            }
        }
        .task { await loadData() }
        .refreshable { await loadData() }
        .sheet(isPresented: $showAddUser) {
            AddOrgUserSheet(
                firstName: $formFirst, lastName: $formLast,
                email: $formEmail, password: $formPassword,
                role: $formRole, hourlyRate: $formRate, maxHours: $formMaxHours
            ) {
                Task { await addUser() }
            }
        }
    }

    private func loadData() async {
        isLoading = true
        do { users = try await AdminAPI.listOrgUsers(orgId: org.id) } catch { }
        isLoading = false
    }

    private func impersonate(_ user: AdminOrgUser) async {
        do {
            let resp = try await AdminAPI.impersonate(userId: user.id)
            authStore.startImpersonation(token: resp.access_token, targetUser: resp.user)
        } catch { }
    }

    private func toggleUser(_ user: AdminOrgUser) async {
        do {
            try await AdminAPI.toggleUser(userId: user.id)
            await loadData()
        } catch { }
    }

    private func addUser() async {
        do {
            try await AdminAPI.addUserToOrg(orgId: org.id, payload: AddUserToOrgPayload(
                email: formEmail, password: formPassword,
                first_name: formFirst, last_name: formLast,
                role: formRole, phone: nil,
                worker_type_id: nil,
                hourly_rate: Double(formRate),
                max_hours_per_week: Int(formMaxHours)
            ))
            showAddUser = false
            formFirst = ""; formLast = ""; formEmail = ""; formPassword = ""
            await loadData()
        } catch { }
    }
}

struct OrgUserRow: View {
    let user: AdminOrgUser
    let onImpersonate: () -> Void
    let onToggle: () -> Void

    var body: some View {
        HStack(spacing: 12) {
            Circle()
                .fill(Color.brand.opacity(0.15))
                .frame(width: 36, height: 36)
                .overlay(
                    Text(String(user.first_name.prefix(1)) + String(user.last_name.prefix(1)))
                        .font(.caption)
                        .fontWeight(.bold)
                        .foregroundColor(.brand)
                )

            VStack(alignment: .leading, spacing: 2) {
                HStack(spacing: 6) {
                    Text(user.full_name)
                        .font(.subheadline)
                        .fontWeight(.medium)
                    if !user.is_active {
                        StatusBadge(text: "Inactive", color: .secondary)
                    }
                }
                Text(user.email)
                    .font(.caption)
                    .foregroundColor(.secondary)
            }

            Spacer()

            Menu {
                Button { onImpersonate() } label: {
                    Label("View As", systemImage: "person.crop.circle")
                }
                Button(role: user.is_active ? .destructive : .none) {
                    onToggle()
                } label: {
                    Label(user.is_active ? "Deactivate" : "Activate",
                          systemImage: user.is_active ? "person.slash" : "person.fill.checkmark")
                }
            } label: {
                Image(systemName: "ellipsis")
                    .foregroundColor(.secondary)
            }
        }
        .padding()
        .background(Color(.systemBackground))
        .cornerRadius(10)
    }
}

struct AddOrgUserSheet: View {
    @Binding var firstName: String
    @Binding var lastName: String
    @Binding var email: String
    @Binding var password: String
    @Binding var role: String
    @Binding var hourlyRate: String
    @Binding var maxHours: String
    let onSubmit: () -> Void
    @Environment(\.dismiss) var dismiss

    var body: some View {
        NavigationStack {
            Form {
                Section("Personal Info") {
                    TextField("First Name", text: $firstName)
                    TextField("Last Name", text: $lastName)
                    TextField("Email", text: $email)
                        .keyboardType(.emailAddress)
                        .autocapitalization(.none)
                    SecureField("Password", text: $password)
                }
                Section("Role") {
                    Picker("Role", selection: $role) {
                        Text("Worker").tag("worker")
                        Text("Manager").tag("manager")
                    }
                    .pickerStyle(.segmented)
                }
                Section("Details") {
                    TextField("Hourly Rate", text: $hourlyRate)
                        .keyboardType(.decimalPad)
                    TextField("Max Hours/Week", text: $maxHours)
                        .keyboardType(.numberPad)
                }
            }
            .navigationTitle("Add User")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Add") { onSubmit() }
                        .disabled(firstName.isEmpty || email.isEmpty || password.isEmpty)
                }
            }
        }
    }
}
