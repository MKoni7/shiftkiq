import SwiftUI

struct ProfileView: View {
    @ObservedObject var authStore = AuthStore.shared
    @State private var selectedTab = 0

    // Profile fields
    @State private var firstName = ""
    @State private var lastName = ""
    @State private var phone = ""
    @State private var isSaving = false
    @State private var profileSuccess: String?
    @State private var profileError: String?

    // Password fields
    @State private var currentPassword = ""
    @State private var newPassword = ""
    @State private var confirmPassword = ""
    @State private var isChangingPassword = false
    @State private var passwordSuccess: String?
    @State private var passwordError: String?

    // Delete account
    @State private var showDeleteConfirm = false
    @State private var deleteConfirmText = ""
    @State private var isDeleting = false
    @State private var deleteError: String?

    var body: some View {
        ScrollView {
            VStack(spacing: 24) {
                // User Card
                VStack(spacing: 12) {
                    Circle()
                        .fill(Color.brand.opacity(0.15))
                        .frame(width: 72, height: 72)
                        .overlay(
                            Text(initials)
                                .font(.title)
                                .fontWeight(.bold)
                                .foregroundColor(.brand)
                        )

                    Text(authStore.user?.full_name ?? "")
                        .font(.title3)
                        .fontWeight(.bold)
                    Text(authStore.user?.email ?? "")
                        .font(.subheadline)
                        .foregroundColor(.secondary)
                    StatusBadge(text: authStore.user?.role.rawValue ?? "")
                }
                .padding()
                .frame(maxWidth: .infinity)
                .background(Color(.systemBackground))
                .cornerRadius(12)
                .padding(.horizontal)

                // Tabs
                Picker("Tab", selection: $selectedTab) {
                    Text("Profile").tag(0)
                    Text("Password").tag(1)
                    Text("Settings").tag(2)
                    Text("Account").tag(3)
                }
                .pickerStyle(.segmented)
                .padding(.horizontal)

                if selectedTab == 0 {
                    // Profile Edit
                    VStack(spacing: 16) {
                        if let msg = profileSuccess {
                            HStack {
                                Image(systemName: "checkmark.circle.fill").foregroundColor(.success)
                                Text(msg).foregroundColor(.success)
                            }
                            .font(.subheadline)
                        }
                        if let err = profileError {
                            ErrorBanner(message: err) { profileError = nil }
                        }

                        VStack(alignment: .leading, spacing: 4) {
                            Text("First Name").font(.subheadline).fontWeight(.medium)
                            TextField("First Name", text: $firstName)
                                .textFieldStyle(.roundedBorder)
                        }
                        VStack(alignment: .leading, spacing: 4) {
                            Text("Last Name").font(.subheadline).fontWeight(.medium)
                            TextField("Last Name", text: $lastName)
                                .textFieldStyle(.roundedBorder)
                        }
                        VStack(alignment: .leading, spacing: 4) {
                            Text("Email").font(.subheadline).fontWeight(.medium)
                            Text(authStore.user?.email ?? "")
                                .foregroundColor(.secondary)
                                .padding(10)
                                .frame(maxWidth: .infinity, alignment: .leading)
                                .background(Color(.systemGray6))
                                .cornerRadius(8)
                        }
                        VStack(alignment: .leading, spacing: 4) {
                            Text("Phone").font(.subheadline).fontWeight(.medium)
                            TextField("Phone", text: $phone)
                                .textFieldStyle(.roundedBorder)
                                .keyboardType(.phonePad)
                        }

                        Button {
                            Task { await saveProfile() }
                        } label: {
                            HStack {
                                if isSaving { ProgressView().tint(.white) }
                                Text("Save Changes").fontWeight(.semibold)
                            }
                            .frame(maxWidth: .infinity)
                            .padding()
                            .background(Color.brand)
                            .foregroundColor(.white)
                            .cornerRadius(10)
                        }
                        .disabled(isSaving)
                    }
                    .padding()
                    .background(Color(.systemBackground))
                    .cornerRadius(12)
                    .padding(.horizontal)
                } else if selectedTab == 1 {
                    // Password Change
                    VStack(spacing: 16) {
                        if let msg = passwordSuccess {
                            HStack {
                                Image(systemName: "checkmark.circle.fill").foregroundColor(.success)
                                Text(msg).foregroundColor(.success)
                            }
                            .font(.subheadline)
                        }
                        if let err = passwordError {
                            ErrorBanner(message: err) { passwordError = nil }
                        }

                        SecureField("Current Password", text: $currentPassword)
                            .textFieldStyle(.roundedBorder)
                        SecureField("New Password", text: $newPassword)
                            .textFieldStyle(.roundedBorder)
                        SecureField("Confirm New Password", text: $confirmPassword)
                            .textFieldStyle(.roundedBorder)

                        Button {
                            Task { await changePassword() }
                        } label: {
                            HStack {
                                if isChangingPassword { ProgressView().tint(.white) }
                                Text("Change Password").fontWeight(.semibold)
                            }
                            .frame(maxWidth: .infinity)
                            .padding()
                            .background(Color.brand)
                            .foregroundColor(.white)
                            .cornerRadius(10)
                        }
                        .disabled(isChangingPassword || newPassword.count < 8 || newPassword != confirmPassword)
                    }
                    .padding()
                    .background(Color(.systemBackground))
                    .cornerRadius(12)
                    .padding(.horizontal)
                } else if selectedTab == 2 {
                    // Notification Settings
                    NotificationSettingsSection()
                } else if selectedTab == 3 {
                    // Account Deletion
                    VStack(spacing: 16) {
                        Image(systemName: "exclamationmark.triangle.fill")
                            .font(.system(size: 40))
                            .foregroundColor(.red)

                        Text("Delete Account")
                            .font(.headline)

                        Text("This will permanently delete your account and all associated data including availability, time-off requests, and notifications. Your assigned shifts will be unassigned. This action cannot be undone.")
                            .font(.subheadline)
                            .foregroundColor(.secondary)
                            .multilineTextAlignment(.center)

                        if let err = deleteError {
                            ErrorBanner(message: err) { deleteError = nil }
                        }

                        if showDeleteConfirm {
                            VStack(spacing: 12) {
                                Text("Type **DELETE** to confirm")
                                    .font(.subheadline)
                                    .fontWeight(.medium)

                                TextField("DELETE", text: $deleteConfirmText)
                                    .textFieldStyle(.roundedBorder)
                                    .autocapitalization(.allCharacters)
                                    .autocorrectionDisabled()

                                Button(role: .destructive) {
                                    Task { await deleteAccount() }
                                } label: {
                                    HStack {
                                        if isDeleting { ProgressView().tint(.white) }
                                        Text("Permanently Delete Account")
                                            .fontWeight(.semibold)
                                    }
                                    .frame(maxWidth: .infinity)
                                    .padding()
                                    .background(deleteConfirmText == "DELETE" ? Color.red : Color.gray)
                                    .foregroundColor(.white)
                                    .cornerRadius(10)
                                }
                                .disabled(isDeleting || deleteConfirmText != "DELETE")

                                Button("Cancel") {
                                    showDeleteConfirm = false
                                    deleteConfirmText = ""
                                }
                                .foregroundColor(.secondary)
                            }
                        } else {
                            Button(role: .destructive) {
                                showDeleteConfirm = true
                            } label: {
                                Text("Delete My Account")
                                    .fontWeight(.semibold)
                                    .frame(maxWidth: .infinity)
                                    .padding()
                                    .background(Color.red.opacity(0.1))
                                    .foregroundColor(.red)
                                    .cornerRadius(10)
                            }
                        }
                    }
                    .padding()
                    .background(Color(.systemBackground))
                    .cornerRadius(12)
                    .padding(.horizontal)
                }
            }
            .padding(.vertical)
        }
        .background(Color(.systemGroupedBackground))
        .navigationTitle("Profile")
        .onAppear { loadUserData() }
    }

    private var initials: String {
        let f = String(authStore.user?.first_name.prefix(1) ?? "")
        let l = String(authStore.user?.last_name.prefix(1) ?? "")
        return f + l
    }

    private func loadUserData() {
        firstName = authStore.user?.first_name ?? ""
        lastName = authStore.user?.last_name ?? ""
        phone = authStore.user?.phone ?? ""
    }

    private func saveProfile() async {
        isSaving = true
        profileSuccess = nil
        profileError = nil
        do {
            let payload: [String: AnyCodable] = [
                "first_name": AnyCodable(firstName),
                "last_name": AnyCodable(lastName),
                "phone": AnyCodable(phone.isEmpty ? nil as String? : phone),
            ]
            let updated = try await UsersAPI.updateMe(payload: payload)
            authStore.user = updated
            profileSuccess = "Profile updated!"
        } catch let error as APIError {
            profileError = error.errorDescription
        } catch {
            profileError = error.localizedDescription
        }
        isSaving = false
    }

    private func changePassword() async {
        guard newPassword == confirmPassword else {
            passwordError = "Passwords don't match"
            return
        }
        isChangingPassword = true
        passwordSuccess = nil
        passwordError = nil
        do {
            try await UsersAPI.changePassword(currentPassword: currentPassword, newPassword: newPassword)
            passwordSuccess = "Password changed!"
            currentPassword = ""; newPassword = ""; confirmPassword = ""
        } catch let error as APIError {
            passwordError = error.errorDescription
        } catch {
            passwordError = error.localizedDescription
        }
        isChangingPassword = false
    }

    private func deleteAccount() async {
        isDeleting = true
        deleteError = nil
        do {
            try await UsersAPI.deleteMyAccount()
            authStore.logout()
        } catch let error as APIError {
            deleteError = error.errorDescription
        } catch {
            deleteError = error.localizedDescription
        }
        isDeleting = false
    }
}
