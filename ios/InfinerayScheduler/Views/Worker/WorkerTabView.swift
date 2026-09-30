import SwiftUI

struct WorkerTabView: View {
    @ObservedObject var authStore = AuthStore.shared
    @ObservedObject var messageStore = MessageStore.shared

    var body: some View {
        TabView {
            WorkerDashboardView()
                .tabItem {
                    Label("Home", systemImage: "house.fill")
                }

            MyScheduleView()
                .tabItem {
                    Label("Schedule", systemImage: "calendar")
                }

            AvailabilityView()
                .tabItem {
                    Label("Availability", systemImage: "clock.fill")
                }

            ConversationsView()
                .tabItem {
                    Label("Messages", systemImage: "bubble.left.and.bubble.right.fill")
                }
                .badge(messageStore.unreadCount)

            WorkerMoreView()
                .tabItem {
                    Label("More", systemImage: "ellipsis.circle.fill")
                }
        }
        .tint(.brand)
        .task { await messageStore.fetchUnreadCount() }
    }
}

struct WorkerMoreView: View {
    @ObservedObject var authStore = AuthStore.shared

    var body: some View {
        NavigationStack {
            List {
                NavigationLink {
                    OpenShiftsView()
                } label: {
                    Label("Open Shifts", systemImage: "briefcase.fill")
                }

                NavigationLink {
                    TimeOffWorkerView()
                } label: {
                    Label("Time Off", systemImage: "calendar.badge.minus")
                }

                NavigationLink {
                    SwapRequestsView()
                } label: {
                    Label("Shift Swaps", systemImage: "arrow.left.arrow.right")
                }

                NavigationLink {
                    TimeClockView()
                } label: {
                    Label("Time Clock", systemImage: "timer")
                }

                NavigationLink {
                    NewsFeedView()
                } label: {
                    Label("News Feed", systemImage: "newspaper")
                }

                NavigationLink {
                    NotificationsView()
                } label: {
                    Label("Notifications", systemImage: "bell")
                }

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
            .navigationTitle("More")
        }
    }
}
