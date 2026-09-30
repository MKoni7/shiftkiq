import SwiftUI

struct AdminsView: View {
    @ObservedObject var authStore = AuthStore.shared
    @State private var admins: [AdminAccount] = []
    @State private var isLoading = true
    @State private var showCreateSheet = false

    // Form
    @State private var formFirst = ""
    @State private var formLast = ""
    @State private var formEmail = ""
    @State private var formPassword = ""

    var body: some View {
        NavigationStack {
            Group {
                if isLoading && admins.isEmpty {
                    LoadingView()
                } else {
                    List {
                        ForEach(admins) { admin in
                            AdminRow(admin: admin, isCurrentUser: admin.id == authStore.user?.id) {
                                Task { await toggleAdmin(admin) }
                            }
                        }
                    }
                    .listStyle(.plain)
                }
            }
            .navigationTitle("Admin Accounts")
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
                CreateAdminSheet(
                    firstName: $formFirst, lastName: $formLast,
                    email: $formEmail, password: $formPassword
                ) {
                    Task { await createAdmin() }
                }
            }
        }
    }

    private func loadData() async {
        isLoading = true
        do { admins = try await AdminAPI.listAdmins() } catch { }
        isLoading = false
    }

    private func toggleAdmin(_ admin: AdminAccount) async {
        guard admin.id != authStore.user?.id else { return }
        do {
            try await AdminAPI.toggleAdmin(adminId: admin.id)
            await loadData()
        } catch { }
    }

    private func createAdmin() async {
        do {
            try await AdminAPI.createAdmin(payload: CreateAdminPayload(
                email: formEmail, password: formPassword,
                first_name: formFirst, last_name: formLast
            ))
            showCreateSheet = false
            formFirst = ""; formLast = ""; formEmail = ""; formPassword = ""
            await loadData()
        } catch { }
    }
}

struct AdminRow: View {
    let admin: AdminAccount
    let isCurrentUser: Bool
    let onToggle: () -> Void

    var body: some View {
        HStack(spacing: 12) {
            Circle()
                .fill(Color.brand.opacity(0.15))
                .frame(width: 40, height: 40)
                .overlay(
                    Text(String(admin.first_name.prefix(1)) + String(admin.last_name.prefix(1)))
                        .font(.subheadline)
                        .fontWeight(.bold)
                        .foregroundColor(.brand)
                )

            VStack(alignment: .leading, spacing: 4) {
                HStack(spacing: 6) {
                    Text(admin.full_name)
                        .font(.subheadline)
                        .fontWeight(.medium)
                    if isCurrentUser {
                        Text("You")
                            .font(.caption2)
                            .fontWeight(.bold)
                            .padding(.horizontal, 6)
                            .padding(.vertical, 2)
                            .background(Color.brand.opacity(0.15))
                            .foregroundColor(.brand)
                            .cornerRadius(4)
                    }
                    StatusBadge(text: admin.is_active ? "Active" : "Disabled",
                                color: admin.is_active ? .success : .secondary)
                }
                Text(admin.email)
                    .font(.caption)
                    .foregroundColor(.secondary)
            }

            Spacer()
        }
        .padding(.vertical, 4)
        .swipeActions(edge: .trailing) {
            if !isCurrentUser {
                Button {
                    onToggle()
                } label: {
                    Text(admin.is_active ? "Disable" : "Enable")
                }
                .tint(admin.is_active ? .danger : .success)
            }
        }
    }
}

struct CreateAdminSheet: View {
    @Binding var firstName: String
    @Binding var lastName: String
    @Binding var email: String
    @Binding var password: String
    let onSubmit: () -> Void
    @Environment(\.dismiss) var dismiss

    var body: some View {
        NavigationStack {
            Form {
                TextField("First Name", text: $firstName)
                TextField("Last Name", text: $lastName)
                TextField("Email", text: $email)
                    .keyboardType(.emailAddress)
                    .autocapitalization(.none)
                SecureField("Password", text: $password)
            }
            .navigationTitle("Create Admin")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Create") { onSubmit() }
                        .disabled(firstName.isEmpty || email.isEmpty || password.count < 8)
                }
            }
        }
    }
}
