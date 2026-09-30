import Foundation
import SwiftUI

@MainActor
class AuthStore: ObservableObject {
    static let shared = AuthStore()

    @Published var user: User?
    @Published var token: String?
    @Published var isImpersonating: Bool = false

    private var adminToken: String?
    private var adminUser: User?

    private let tokenKey = "shiftkiq_token"
    private let userKey = "shiftkiq_user"
    private let adminTokenKey = "shiftkiq_admin_token"
    private let adminUserKey = "shiftkiq_admin_user"
    private let impersonatingKey = "shiftkiq_impersonating"

    var isLoggedIn: Bool { token != nil && user != nil }

    private init() {
        loadFromStorage()
    }

    // MARK: - Auth Actions

    func setAuth(token: String, user: User) {
        self.token = token
        self.user = user
        saveToStorage()
    }

    func logout() {
        token = nil
        user = nil
        adminToken = nil
        adminUser = nil
        isImpersonating = false
        clearStorage()
    }

    func fetchMe() async {
        do {
            let me = try await AuthAPI.getMe()
            self.user = me
            saveToStorage()
        } catch {
            logout()
        }
    }

    func startImpersonation(token: String, targetUser: User) {
        adminToken = self.token
        adminUser = self.user
        self.token = token
        self.user = targetUser
        isImpersonating = true
        saveToStorage()
    }

    func exitImpersonation() {
        token = adminToken
        user = adminUser
        adminToken = nil
        adminUser = nil
        isImpersonating = false
        saveToStorage()
    }

    // MARK: - Persistence

    private func saveToStorage() {
        UserDefaults.standard.set(token, forKey: tokenKey)
        UserDefaults.standard.set(isImpersonating, forKey: impersonatingKey)
        if let user, let data = try? JSONEncoder().encode(user) {
            UserDefaults.standard.set(data, forKey: userKey)
        }
        if let adminToken {
            UserDefaults.standard.set(adminToken, forKey: adminTokenKey)
        }
        if let adminUser, let data = try? JSONEncoder().encode(adminUser) {
            UserDefaults.standard.set(data, forKey: adminUserKey)
        }
    }

    private func loadFromStorage() {
        token = UserDefaults.standard.string(forKey: tokenKey)
        isImpersonating = UserDefaults.standard.bool(forKey: impersonatingKey)
        if let data = UserDefaults.standard.data(forKey: userKey) {
            user = try? JSONDecoder().decode(User.self, from: data)
        }
        adminToken = UserDefaults.standard.string(forKey: adminTokenKey)
        if let data = UserDefaults.standard.data(forKey: adminUserKey) {
            adminUser = try? JSONDecoder().decode(User.self, from: data)
        }
    }

    private func clearStorage() {
        UserDefaults.standard.removeObject(forKey: tokenKey)
        UserDefaults.standard.removeObject(forKey: userKey)
        UserDefaults.standard.removeObject(forKey: adminTokenKey)
        UserDefaults.standard.removeObject(forKey: adminUserKey)
        UserDefaults.standard.removeObject(forKey: impersonatingKey)
    }
}
