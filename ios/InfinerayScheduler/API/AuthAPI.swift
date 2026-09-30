import Foundation

struct AuthAPI {
    private static let api = APIClient.shared

    static func login(payload: LoginPayload) async throws -> TokenResponse {
        try await api.post("/auth/login", body: payload)
    }

    static func register(payload: RegisterPayload) async throws -> TokenResponse {
        try await api.post("/auth/register", body: payload)
    }

    static func registerWorker(payload: WorkerRegisterPayload) async throws -> TokenResponse {
        try await api.post("/auth/register-worker", body: payload)
    }

    static func getMe() async throws -> User {
        try await api.get("/users/me")
    }

    static func forgotPassword(email: String) async throws {
        try await api.postVoid("/auth/forgot-password", body: ["email": email])
    }

    static func resetPassword(token: String, newPassword: String) async throws {
        try await api.postVoid("/auth/reset-password", body: ["token": token, "new_password": newPassword])
    }
}
