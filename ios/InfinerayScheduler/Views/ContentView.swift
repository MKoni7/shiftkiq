import SwiftUI

/// Root content view that switches based on authentication state and user role.
struct ContentView: View {
    @ObservedObject var authStore = AuthStore.shared

    var body: some View {
        Group {
            if authStore.token == nil {
                // Unauthenticated → login flow
                NavigationStack {
                    LoginView()
                }
            } else if authStore.user == nil {
                // Token exists but user not loaded yet
                LoadingView(message: "Loading profile…")
                    .task { await loadUser() }
            } else {
                // Authenticated → role-based tab view
                VStack(spacing: 0) {
                    ImpersonationBanner()
                    roleView
                }
            }
        }
        .animation(.easeInOut, value: authStore.token)
        .animation(.easeInOut, value: authStore.user?.id)
    }

    @ViewBuilder
    private var roleView: some View {
        switch authStore.user?.role {
        case .admin:
            AdminTabView()
        case .manager, .owner:
            ManagerTabView()
        case .worker:
            WorkerTabView()
        case .none:
            LoginView()
        }
    }

    private func loadUser() async {
        do {
            let me = try await AuthAPI.getMe()
            await MainActor.run { authStore.user = me }
        } catch {
            // Token invalid → log out
            await MainActor.run { authStore.logout() }
        }
    }
}
