import SwiftUI

struct ManagerDashboardView: View {
    @ObservedObject var authStore = AuthStore.shared
    @State private var shifts: [Shift] = []
    @State private var timeOffRequests: [TimeOffRequest] = []
    @State private var swapRequests: [SwapRequest] = []
    @State private var users: [User] = []
    @State private var newsPosts: [NewsPost] = []
    @State private var isLoading = true

    private var weekStart: String { DateHelper.weekStart() }

    private var todayStr: String {
        DateHelper.apiDateFormatter.string(from: Date())
    }

    private var weekShifts: [Shift] { shifts }
    private var todayShifts: [Shift] { shifts.filter { $0.date == todayStr } }
    private var filledShifts: [Shift] { shifts.filter { $0.assigned_to != nil } }
    private var openShifts: [Shift] { shifts.filter { $0.is_open_for_pickup } }
    private var activeWorkers: [User] { users.filter { $0.role == .worker && $0.is_active } }
    private var pendingTimeOff: [TimeOffRequest] { timeOffRequests.filter { $0.status == .pending } }
    private var pendingSwaps: [SwapRequest] { swapRequests.filter { $0.status == .pending } }

    private var coveragePct: Int {
        guard !weekShifts.isEmpty else { return 0 }
        return Int(Double(filledShifts.count) / Double(weekShifts.count) * 100)
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 20) {
                    // Greeting
                    VStack(alignment: .leading, spacing: 4) {
                        Text("\(DateHelper.greetingForTimeOfDay()), \(authStore.user?.first_name ?? "")!")
                            .font(.title2)
                            .fontWeight(.bold)
                        Text("Week of \(DateHelper.formatAPIDate(weekStart))")
                            .font(.subheadline)
                            .foregroundColor(.secondary)
                    }
                    .padding(.horizontal)

                    // Stats Grid
                    LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible())], spacing: 12) {
                        StatCard(title: "Weekly Coverage", value: "\(coveragePct)%", icon: "chart.pie.fill", color: coveragePct >= 80 ? .success : .warning)
                        StatCard(title: "Active Workers", value: "\(activeWorkers.count)", icon: "person.3.fill", color: .info)
                        StatCard(title: "Shifts This Week", value: "\(weekShifts.count)", icon: "calendar", color: .brand)
                        StatCard(title: "Open for Pickup", value: "\(openShifts.count)", icon: "briefcase.fill", color: .warning)
                    }
                    .padding(.horizontal)

                    // Quick Actions
                    if !pendingTimeOff.isEmpty || !pendingSwaps.isEmpty {
                        VStack(alignment: .leading, spacing: 8) {
                            SectionHeader(title: "Needs Attention")
                                .padding(.horizontal)
                            ScrollView(.horizontal, showsIndicators: false) {
                                HStack(spacing: 12) {
                                    if !pendingTimeOff.isEmpty {
                                        QuickActionCard(
                                            icon: "calendar.badge.minus",
                                            title: "\(pendingTimeOff.count) Time Off",
                                            subtitle: "Pending",
                                            color: .warning
                                        )
                                    }
                                    if !pendingSwaps.isEmpty {
                                        QuickActionCard(
                                            icon: "arrow.left.arrow.right",
                                            title: "\(pendingSwaps.count) Swap Requests",
                                            subtitle: "Pending",
                                            color: .warning
                                        )
                                    }
                                }
                                .padding(.horizontal)
                            }
                        }
                    }

                    // Today's Shifts
                    VStack(alignment: .leading, spacing: 12) {
                        SectionHeader(title: "Today's Shifts (\(todayShifts.count))")
                            .padding(.horizontal)
                        if todayShifts.isEmpty {
                            Text("No shifts scheduled for today")
                                .font(.subheadline)
                                .foregroundColor(.secondary)
                                .padding(.horizontal)
                        } else {
                            ForEach(todayShifts.prefix(5)) { shift in
                                ShiftCard(shift: shift)
                                    .padding(.horizontal)
                            }
                        }
                    }

                    // Pending Time Off
                    if !pendingTimeOff.isEmpty {
                        VStack(alignment: .leading, spacing: 12) {
                            SectionHeader(title: "Pending Time Off")
                                .padding(.horizontal)
                            ForEach(pendingTimeOff.prefix(3)) { req in
                                TimeOffRequestCard(request: req)
                                    .padding(.horizontal)
                            }
                        }
                    }

                    // News Feed
                    if !newsPosts.isEmpty {
                        VStack(alignment: .leading, spacing: 12) {
                            SectionHeader(title: "News Feed")
                                .padding(.horizontal)
                            ForEach(newsPosts.prefix(5)) { post in
                                HStack(alignment: .top, spacing: 10) {
                                    if post.is_pinned {
                                        Image(systemName: "pin.fill")
                                            .font(.caption2)
                                            .foregroundColor(.orange)
                                            .padding(.top, 2)
                                    }
                                    VStack(alignment: .leading, spacing: 4) {
                                        Text(post.title)
                                            .font(.subheadline)
                                            .fontWeight(.medium)
                                        Text(post.body)
                                            .font(.caption)
                                            .foregroundColor(.secondary)
                                            .lineLimit(2)
                                        Text("\(post.author_name) · \(DateHelper.formatAPIDate(String(post.created_at.prefix(10))))")
                                            .font(.caption2)
                                            .foregroundColor(.secondary)
                                    }
                                    Spacer()
                                }
                                .padding()
                                .background(post.is_pinned ? Color.orange.opacity(0.05) : Color(.systemBackground))
                                .cornerRadius(10)
                                .padding(.horizontal)
                            }
                        }
                    }
                }
                .padding(.vertical)
            }
            .background(Color(.systemGroupedBackground))
            .navigationTitle("Dashboard")
            .refreshable { await loadData() }
            .task { await loadData() }
        }
    }

    private func loadData() async {
        isLoading = true
        let weekEnd = DateHelper.addWeeks(1, to: weekStart)
        do {
            async let shiftsTask = ShiftsAPI.list(weekStart: weekStart, weekEnd: weekEnd)
            async let usersTask = UsersAPI.list()
            async let timeOffTask = TimeOffAPI.listAll()
            async let swapsTask = SwapAPI.allSwaps()
            async let newsTask = NewsAPI.list()

            shifts = try await shiftsTask
            users = try await usersTask
            timeOffRequests = try await timeOffTask
            swapRequests = try await swapsTask
            newsPosts = try await newsTask
        } catch {
            // Handle errors silently for dashboard
        }
        isLoading = false
    }
}

struct QuickActionCard: View {
    let icon: String
    let title: String
    let subtitle: String
    let color: Color

    var body: some View {
        HStack(spacing: 10) {
            Image(systemName: icon)
                .font(.title3)
                .foregroundColor(color)
            VStack(alignment: .leading, spacing: 2) {
                Text(title)
                    .font(.subheadline)
                    .fontWeight(.semibold)
                Text(subtitle)
                    .font(.caption)
                    .foregroundColor(.secondary)
            }
        }
        .padding()
        .background(color.opacity(0.1))
        .cornerRadius(10)
    }
}
