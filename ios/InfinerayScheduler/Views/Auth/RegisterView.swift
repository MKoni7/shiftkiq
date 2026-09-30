import SwiftUI

struct RegisterView: View {
    @ObservedObject var authStore = AuthStore.shared
    @Environment(\.dismiss) var dismiss

    @State private var firstName = ""
    @State private var lastName = ""
    @State private var email = ""
    @State private var password = ""
    @State private var inviteCode = ""

    @State private var showPassword = false
    @State private var isLoading = false
    @State private var errorMessage: String?

    var body: some View {
        ScrollView {
            VStack(spacing: 24) {
                // Brand
                VStack(spacing: 4) {
                    Image(systemName: "calendar.badge.clock")
                        .font(.system(size: 40))
                        .foregroundColor(.brand)
                    Text("Join Your Team")
                        .font(.title2)
                        .fontWeight(.bold)
                    Text("Enter the invite code from your manager to get started")
                        .font(.subheadline)
                        .foregroundColor(.secondary)
                        .multilineTextAlignment(.center)
                }
                .padding(.top, 20)

                VStack(spacing: 16) {
                    if let errorMessage {
                        ErrorBanner(message: errorMessage) { self.errorMessage = nil }
                    }

                    HStack(spacing: 12) {
                        VStack(alignment: .leading, spacing: 4) {
                            Text("First Name").font(.subheadline).fontWeight(.medium)
                            TextField("First", text: $firstName)
                                .textFieldStyle(.roundedBorder)
                        }
                        VStack(alignment: .leading, spacing: 4) {
                            Text("Last Name").font(.subheadline).fontWeight(.medium)
                            TextField("Last", text: $lastName)
                                .textFieldStyle(.roundedBorder)
                        }
                    }

                    VStack(alignment: .leading, spacing: 4) {
                        Text("Invite Code").font(.subheadline).fontWeight(.medium)
                        TextField("Enter invite code from your manager", text: $inviteCode)
                            .textFieldStyle(.roundedBorder)
                            .autocapitalization(.none)
                            .autocorrectionDisabled()
                    }

                    VStack(alignment: .leading, spacing: 4) {
                        Text("Email").font(.subheadline).fontWeight(.medium)
                        TextField("you@example.com", text: $email)
                            .textFieldStyle(.roundedBorder)
                            .keyboardType(.emailAddress)
                            .autocapitalization(.none)
                            .autocorrectionDisabled()
                    }

                    VStack(alignment: .leading, spacing: 4) {
                        Text("Password").font(.subheadline).fontWeight(.medium)
                        HStack {
                            Group {
                                if showPassword {
                                    TextField("Min 8 characters", text: $password)
                                } else {
                                    SecureField("Min 8 characters", text: $password)
                                }
                            }
                            .textFieldStyle(.roundedBorder)

                            Button {
                                showPassword.toggle()
                            } label: {
                                Image(systemName: showPassword ? "eye.slash" : "eye")
                                    .foregroundColor(.secondary)
                            }
                        }
                    }

                    Button {
                        register()
                    } label: {
                        HStack {
                            if isLoading { ProgressView().tint(.white) }
                            Text("Join Organization")
                                .fontWeight(.semibold)
                        }
                        .frame(maxWidth: .infinity)
                        .padding()
                        .background(Color.brand)
                        .foregroundColor(.white)
                        .cornerRadius(10)
                    }
                    .disabled(isLoading || !isFormValid)
                    .opacity(isFormValid ? 1 : 0.6)
                }
                .padding()
                .background(Color(.systemBackground))
                .cornerRadius(16)
                .shadow(color: .black.opacity(0.05), radius: 8, y: 4)

                VStack(spacing: 8) {
                    HStack {
                        Text("Already have an account?")
                            .foregroundColor(.secondary)
                        Button("Sign In") { dismiss() }
                            .foregroundColor(.brand)
                            .fontWeight(.semibold)
                    }
                    .font(.subheadline)

                    Text("Managers: create your organization at shiftkiq.com")
                        .font(.caption)
                        .foregroundColor(.secondary)
                }
            }
            .padding(.horizontal)
        }
        .background(Color(.systemGroupedBackground))
        .navigationBarTitleDisplayMode(.inline)
    }

    private var isFormValid: Bool {
        !firstName.isEmpty && !lastName.isEmpty && !email.isEmpty && password.count >= 8 && !inviteCode.isEmpty
    }

    private func register() {
        isLoading = true
        errorMessage = nil

        Task {
            do {
                let response = try await AuthAPI.registerWorker(payload: WorkerRegisterPayload(
                    email: email, password: password,
                    first_name: firstName, last_name: lastName,
                    invite_code: inviteCode
                ))
                authStore.setAuth(token: response.access_token, user: User(
                    id: response.user_id, email: email,
                    first_name: firstName, last_name: lastName,
                    full_name: response.full_name ?? "\(firstName) \(lastName)", phone: nil,
                    role: UserRole(rawValue: response.role) ?? .worker,
                    organization_id: response.organization_id ?? "",
                    worker_type_id: nil, worker_type_name: nil, worker_type_color: nil,
                    worker_type_ids: nil, worker_type_names: nil, worker_type_colors: nil,
                    hourly_rate: nil, overtime_multiplier: nil, max_hours_per_week: 40, min_hours_per_week: 0,
                    seniority_date: nil, is_active: true,
                    is_schedulable: nil,
                    notification_preferences: nil,
                    custom_role_id: nil,
                    custom_role: nil,
                    created_at: ""
                ))
                await authStore.fetchMe()
            } catch let error as APIError {
                errorMessage = error.errorDescription
            } catch {
                errorMessage = error.localizedDescription
            }
            isLoading = false
        }
    }
}
