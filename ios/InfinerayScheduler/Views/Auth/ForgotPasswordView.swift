import SwiftUI

struct ForgotPasswordView: View {
    @Environment(\.dismiss) var dismiss
    @State private var email = ""
    @State private var isLoading = false
    @State private var sent = false
    @State private var errorMessage: String?

    var body: some View {
        ScrollView {
            VStack(spacing: 24) {
                VStack(spacing: 8) {
                    Image(systemName: sent ? "envelope.badge.fill" : "lock.rotation")
                        .font(.system(size: 48))
                        .foregroundColor(.brand)
                    Text(sent ? "Check Your Email" : "Reset Password")
                        .font(.title2)
                        .fontWeight(.bold)
                    Text(sent
                         ? "We've sent password reset instructions to \(email)"
                         : "Enter your email and we'll send you a reset link")
                        .font(.subheadline)
                        .foregroundColor(.secondary)
                        .multilineTextAlignment(.center)
                }
                .padding(.top, 40)

                if !sent {
                    VStack(spacing: 16) {
                        if let errorMessage {
                            ErrorBanner(message: errorMessage) { self.errorMessage = nil }
                        }

                        VStack(alignment: .leading, spacing: 4) {
                            Text("Email").font(.subheadline).fontWeight(.medium)
                            TextField("you@example.com", text: $email)
                                .textFieldStyle(.roundedBorder)
                                .keyboardType(.emailAddress)
                                .autocapitalization(.none)
                        }

                        Button {
                            sendReset()
                        } label: {
                            HStack {
                                if isLoading { ProgressView().tint(.white) }
                                Text("Send Reset Link")
                                    .fontWeight(.semibold)
                            }
                            .frame(maxWidth: .infinity)
                            .padding()
                            .background(Color.brand)
                            .foregroundColor(.white)
                            .cornerRadius(10)
                        }
                        .disabled(isLoading || email.isEmpty)
                    }
                    .padding()
                    .background(Color(.systemBackground))
                    .cornerRadius(16)
                    .shadow(color: .black.opacity(0.05), radius: 8, y: 4)
                } else {
                    Button {
                        dismiss()
                    } label: {
                        Text("Back to Sign In")
                            .fontWeight(.semibold)
                            .frame(maxWidth: .infinity)
                            .padding()
                            .background(Color.brand)
                            .foregroundColor(.white)
                            .cornerRadius(10)
                    }
                }
            }
            .padding(.horizontal)
        }
        .background(Color(.systemGroupedBackground))
        .navigationBarTitleDisplayMode(.inline)
    }

    private func sendReset() {
        isLoading = true
        errorMessage = nil
        Task {
            do {
                try await AuthAPI.forgotPassword(email: email)
                sent = true
            } catch let error as APIError {
                errorMessage = error.errorDescription
            } catch {
                errorMessage = error.localizedDescription
            }
            isLoading = false
        }
    }
}
