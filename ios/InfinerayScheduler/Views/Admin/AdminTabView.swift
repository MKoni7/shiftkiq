import SwiftUI

struct AdminTabView: View {
    @ObservedObject var authStore = AuthStore.shared

    var body: some View {
        TabView {
            AdminDashboardView()
                .tabItem {
                    Label("Dashboard", systemImage: "chart.bar.fill")
                }

            OrganizationsView()
                .tabItem {
                    Label("Orgs", systemImage: "building.2.fill")
                }

            AdminsView()
                .tabItem {
                    Label("Admins", systemImage: "person.badge.shield.checkmark")
                }

            AdminSettingsView()
                .tabItem {
                    Label("More", systemImage: "ellipsis.circle.fill")
                }
        }
        .tint(.brand)
    }
}

struct AdminSettingsView: View {
    @ObservedObject var authStore = AuthStore.shared

    var body: some View {
        NavigationStack {
            List {
                NavigationLink {
                    ProfileView()
                } label: {
                    Label("Profile", systemImage: "person.circle")
                }

                Section {
                    Button(role: .destructive) {
                        authStore.logout()
                    } label: {
                        Label("Sign Out", systemImage: "rectangle.portrait.and.arrow.right")
                    }
                }
            }
            .navigationTitle("Settings")
        }
    }
}
