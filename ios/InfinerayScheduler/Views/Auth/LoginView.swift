import SwiftUI

struct LoginView: View {
    @ObservedObject var authStore = AuthStore.shared
    @State private var email = ""
    @State private var password = ""
    @State private var showPassword = false
    @State private var isLoading = false
    @State private var errorMessage: String?

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 32) {
                    // Brand Header
                    VStack(spacing: 8) {
                        Image(systemName: "calendar.badge.clock")
                            .font(.system(size: 56))
                            .foregroundColor(.brand)
                        Text("Shiftkiq")
                            .font(.largeTitle)
                            .fontWeight(.bold)
                        Text("Workforce Scheduling")
                            .font(.subheadline)
                            .foregroundColor(.secondary)
                    }
                    .padding(.top, 40)

                    // Form
                    VStack(spacing: 16) {
                        if let errorMessage {
                            ErrorBanner(message: errorMessage) {
                                self.errorMessage = nil
                            }
                        }

                        VStack(alignment: .leading, spacing: 6) {
                            Text("Email")
                                .font(.subheadline)
                                .fontWeight(.medium)
                            TextField("you@example.com", text: $email)
                                .textFieldStyle(.roundedBorder)
                                .keyboardType(.emailAddress)
                                .textContentType(.emailAddress)
                                .autocapitalization(.none)
                                .autocorrectionDisabled()
                        }

                        VStack(alignment: .leading, spacing: 6) {
                            Text("Password")
                                .font(.subheadline)
                                .fontWeight(.medium)
                            HStack {
                                Group {
                                    if showPassword {
                                        TextField("Password", text: $password)
                                    } else {
                                        SecureField("Password", text: $password)
                                    }
                                }
                                .textFieldStyle(.roundedBorder)
                                .textContentType(.password)

                                Button {
                                    showPassword.toggle()
                                } label: {
                                    Image(systemName: showPassword ? "eye.slash" : "eye")
                                        .foregroundColor(.secondary)
                                }
                            }
                        }

                        HStack {
                            Spacer()
                            NavigationLink("Forgot Password?") {
                                ForgotPasswordView()
                            }
                            .font(.subheadline)
                            .foregroundColor(.brand)
                        }

                        Button {
                            login()
                        } label: {
                            HStack {
                                if isLoading {
                                    ProgressView()
                                        .tint(.white)
                                }
                                Text("Sign In")
                                    .fontWeight(.semibold)
                            }
                            .frame(maxWidth: .infinity)
                            .padding()
                            .background(Color.brand)
                            .foregroundColor(.white)
                            .cornerRadius(10)
                        }
                        .disabled(isLoading || email.isEmpty || password.isEmpty)
                        .opacity(email.isEmpty || password.isEmpty ? 0.6 : 1)
                    }
                    .padding()
                    .background(Color(.systemBackground))
                    .cornerRadius(16)
                    .shadow(color: .black.opacity(0.05), radius: 8, y: 4)

                    // Register link
                    HStack {
                        Text("Don't have an account?")
                            .foregroundColor(.secondary)
                        NavigationLink("Sign Up") {
                            RegisterView()
                        }
                        .foregroundColor(.brand)
                        .fontWeight(.semibold)
                    }
                    .font(.subheadline)
                }
                .padding(.horizontal)
            }
            .background(Color(.systemGroupedBackground))
        }
    }

    private func login() {
        isLoading = true
        errorMessage = nil

        Task {
            do {
                let response = try await AuthAPI.login(payload: LoginPayload(email: email, password: password))
                authStore.setAuth(token: response.access_token, user: User(
                    id: response.user_id,
                    email: email,
                    first_name: "",
                    last_name: "",
                    full_name: response.full_name ?? "",
                    phone: nil,
                    role: UserRole(rawValue: response.role) ?? .worker,
                    organization_id: response.organization_id ?? "",
                    worker_type_id: nil,
                    worker_type_name: nil,
                    worker_type_color: nil,
                    worker_type_ids: nil,
                    worker_type_names: nil,
                    worker_type_colors: nil,
                    hourly_rate: nil,
                    overtime_multiplier: nil,
                    max_hours_per_week: 40,
                    min_hours_per_week: 0,
                    seniority_date: nil,
                    is_active: true,
                    is_schedulable: nil,
                    notification_preferences: nil,
                    custom_role_id: nil,
                    custom_role: nil,
                    created_at: ""
                ))
                // Fetch full user profile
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
