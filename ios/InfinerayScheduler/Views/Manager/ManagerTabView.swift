import SwiftUI

struct ManagerTabView: View {
    @ObservedObject var authStore = AuthStore.shared
    @ObservedObject var messageStore = MessageStore.shared

    var body: some View {
        TabView {
            ManagerDashboardView()
                .tabItem {
                    Label("Home", systemImage: "house.fill")
                }

            ScheduleBuilderView()
                .tabItem {
                    Label("Schedule", systemImage: "calendar")
                }

            EmployeesView()
                .tabItem {
                    Label("Team", systemImage: "person.3.fill")
                }

            ConversationsView()
                .tabItem {
                    Label("Messages", systemImage: "bubble.left.and.bubble.right.fill")
                }
                .badge(messageStore.unreadCount)

            ManagerMoreView()
                .tabItem {
                    Label("More", systemImage: "ellipsis.circle.fill")
                }
        }
        .tint(.brand)
        .task { await messageStore.fetchUnreadCount() }
    }
}

struct ManagerMoreView: View {
    @ObservedObject var authStore = AuthStore.shared

    var body: some View {
        NavigationStack {
            List {
                Section("Scheduling") {
                    NavigationLink {
                        AlgorithmPanelView()
                    } label: {
                        Label("Scheduler", systemImage: "cpu")
                    }

                    NavigationLink {
                        ShiftTemplatesView()
                    } label: {
                        Label("Shift Templates", systemImage: "doc.on.doc")
                    }

                    NavigationLink {
                        TeamAvailabilityView()
                    } label: {
                        Label("Team Availability", systemImage: "clock.fill")
                    }
                }

                Section("Requests") {
                    NavigationLink {
                        TimeOffManagerView()
                    } label: {
                        Label("Time Off Requests", systemImage: "calendar.badge.minus")
                    }

                    NavigationLink {
                        ShiftSwapManagerView()
                    } label: {
                        Label("Shift Swap Requests", systemImage: "arrow.left.arrow.right")
                    }
                }

                Section("Team") {
                    NavigationLink {
                        NewsFeedView()
                    } label: {
                        Label("News Feed", systemImage: "newspaper")
                    }
                }

                Section("Configuration") {
                    NavigationLink {
                        WorkerTypesView()
                    } label: {
                        Label("Worker Types", systemImage: "person.crop.rectangle.stack")
                    }

                    NavigationLink {
                        TimesheetView()
                    } label: {
                        Label("Time Clock", systemImage: "timer")
                    }

                    NavigationLink {
                        HolidaysView()
                    } label: {
                        Label("Holidays", systemImage: "calendar.badge.plus")
                    }

                    NavigationLink {
                        CustomRolesView()
                    } label: {
                        Label("Privilege Levels", systemImage: "shield.lefthalf.filled")
                    }

                    NavigationLink {
                        ReportsView()
                    } label: {
                        Label("Reports", systemImage: "chart.bar.fill")
                    }

                    NavigationLink {
                        ActivityLogView()
                    } label: {
                        Label("Activity Log", systemImage: "list.bullet.rectangle")
                    }
                }

                Section {
                    NavigationLink {
                        ProfileView()
                    } label: {
                        Label("Profile", systemImage: "person.circle")
                    }

                    NavigationLink {
                        NotificationsView()
                    } label: {
                        Label("Notifications", systemImage: "bell")
                    }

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
