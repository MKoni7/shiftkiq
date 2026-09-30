import SwiftUI

struct WorkerDashboardView: View {
    @ObservedObject var authStore = AuthStore.shared
    @State private var shifts: [Shift] = []
    @State private var notifications: [AppNotification] = []
    @State private var newsPosts: [NewsPost] = []
    @State private var isLoading = true
    @State private var errorMessage: String?
    @State private var callOutShift: Shift?
    @State private var callOutReason = "Sick"
    @State private var isCallingOut = false

    private let callOutReasons = ["Sick", "Family emergency", "Personal emergency", "Transportation issue", "Other"]

    private var weekStart: String { DateHelper.weekStart() }

    private var todayShifts: [Shift] {
        let today = DateHelper.apiDateFormatter.string(from: Date())
        return shifts.filter { $0.date == today && $0.assigned_to == authStore.user?.id }
    }

    private var weekShifts: [Shift] {
        shifts.filter { $0.assigned_to == authStore.user?.id }
    }

    private var openShifts: [Shift] {
        shifts.filter { $0.is_open_for_pickup }
    }

    private var totalHours: Double {
        weekShifts.reduce(0) { $0 + $1.duration_hours }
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
                        Text(DateHelper.displayDateFormatter.string(from: Date()))
                            .font(.subheadline)
                            .foregroundColor(.secondary)
                    }
                    .padding(.horizontal)

                    // Stats
                    LazyVGrid(columns: [
                        GridItem(.flexible()),
                        GridItem(.flexible())
                    ], spacing: 12) {
                        StatCard(title: "This Week's Shifts", value: "\(weekShifts.count)", icon: "calendar", color: .brand)
                        StatCard(title: "This Week's Hours", value: String(format: "%.1f", totalHours), icon: "clock.fill", color: .info)
                        StatCard(title: "Today's Shifts", value: "\(todayShifts.count)", icon: "sun.max.fill", color: .warning)
                        StatCard(title: "Open for Pickup", value: "\(openShifts.count)", icon: "briefcase.fill", color: .success)
                    }
                    .padding(.horizontal)

                    // Today's Shifts
                    if !todayShifts.isEmpty {
                        VStack(alignment: .leading, spacing: 12) {
                            SectionHeader(title: "Today's Shifts")
                                .padding(.horizontal)
                            ForEach(todayShifts) { shift in
                                VStack(spacing: 0) {
                                    ShiftCard(shift: shift)
                                    if shift.status == .assigned {
                                        Button {
                                            callOutShift = shift
                                        } label: {
                                            HStack(spacing: 6) {
                                                Image(systemName: "phone.down.fill")
                                                    .font(.caption2)
                                                Text("Call Out")
                                                    .font(.caption)
                                                    .fontWeight(.medium)
                                            }
                                            .foregroundColor(.red)
                                            .padding(.vertical, 6)
                                            .frame(maxWidth: .infinity)
                                            .background(Color.red.opacity(0.08))
                                            .cornerRadius(8)
                                        }
                                        .buttonStyle(.borderless)
                                        .padding(.horizontal, 12)
                                        .padding(.bottom, 8)
                                    }
                                }
                                .padding(.horizontal)
                            }
                        }
                    }

                    // Upcoming
                    let upcoming = weekShifts.filter { s in
                        s.date >= DateHelper.apiDateFormatter.string(from: Date()) && !todayShifts.contains(where: { t in t.id == s.id })
                    }.sorted(by: { $0.date < $1.date })

                    if !upcoming.isEmpty {
                        VStack(alignment: .leading, spacing: 12) {
                            SectionHeader(title: "Upcoming Shifts")
                                .padding(.horizontal)
                            ForEach(upcoming.prefix(5)) { shift in
                                HStack(spacing: 12) {
                                    VStack(alignment: .leading, spacing: 2) {
                                        Text(DateHelper.formatAPIDate(shift.date))
                                            .font(.caption)
                                            .foregroundColor(.secondary)
                                        Text(shift.title)
                                            .font(.subheadline)
                                            .fontWeight(.medium)
                                    }
                                    Spacer()
                                    if shift.status == .assigned {
                                        Button {
                                            callOutShift = shift
                                        } label: {
                                            HStack(spacing: 4) {
                                                Image(systemName: "phone.down.fill")
                                                    .font(.caption2)
                                                Text("Call Out")
                                                    .font(.caption)
                                                    .fontWeight(.medium)
                                            }
                                            .foregroundColor(.red)
                                        }
                                        .buttonStyle(.borderless)
                                    }
                                    VStack(alignment: .trailing, spacing: 2) {
                                        Text("\(DateHelper.formatTime(shift.start_time)) - \(DateHelper.formatTime(shift.end_time))")
                                            .font(.caption)
                                            .foregroundColor(.secondary)
                                        Text(String(format: "%.1fh", shift.duration_hours))
                                            .font(.caption)
                                            .fontWeight(.medium)
                                            .foregroundColor(.brand)
                                    }
                                }
                                .padding()
                                .background(Color(.systemBackground))
                                .cornerRadius(10)
                                .padding(.horizontal)
                            }
                        }
                    }

                    // News Feed
                    if !newsPosts.isEmpty {
                        VStack(alignment: .leading, spacing: 12) {
                            SectionHeader(title: "News Feed")
                                .padding(.horizontal)
                            ForEach(newsPosts.prefix(3)) { post in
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

                    if isLoading {
                        LoadingView()
                    } else if weekShifts.isEmpty && todayShifts.isEmpty {
                        EmptyStateView(icon: "calendar.badge.exclamationmark", title: "No Shifts This Week", message: "Check the open shifts tab to pick up available shifts")
                    }
                }
                .padding(.vertical)
            }
            .background(Color(.systemGroupedBackground))
            .navigationTitle("Dashboard")
            .refreshable { await loadData() }
            .task { await loadData() }
            .sheet(item: $callOutShift) { shift in
                NavigationStack {
                    VStack(spacing: 20) {
                        Image(systemName: "phone.down.fill")
                            .font(.system(size: 40))
                            .foregroundColor(.red)

                        Text("Call Out of Shift")
                            .font(.title3)
                            .fontWeight(.bold)

                        VStack(spacing: 4) {
                            Text(shift.title)
                                .font(.headline)
                            Text("\(DateHelper.formatAPIDate(shift.date)) • \(DateHelper.formatTime(shift.start_time)) - \(DateHelper.formatTime(shift.end_time))")
                                .font(.subheadline)
                                .foregroundColor(.secondary)
                        }

                        Text("Your manager will be notified immediately and the shift will be opened for other workers to pick up.")
                            .font(.subheadline)
                            .foregroundColor(.secondary)
                            .multilineTextAlignment(.center)
                            .padding(.horizontal)

                        Picker("Reason", selection: $callOutReason) {
                            ForEach(callOutReasons, id: \.self) { reason in
                                Text(reason).tag(reason)
                            }
                        }
                        .pickerStyle(.menu)
                        .padding()
                        .background(Color(.systemGray6))
                        .cornerRadius(10)

                        Button {
                            Task { await submitCallOut(shift) }
                        } label: {
                            HStack {
                                if isCallingOut { ProgressView().tint(.white) }
                                Text("Confirm Call-Out")
                                    .fontWeight(.semibold)
                            }
                            .frame(maxWidth: .infinity)
                            .padding()
                            .background(Color.red)
                            .foregroundColor(.white)
                            .cornerRadius(10)
                        }
                        .disabled(isCallingOut)

                        Spacer()
                    }
                    .padding()
                    .navigationTitle("Call Out")
                    .navigationBarTitleDisplayMode(.inline)
                    .toolbar {
                        ToolbarItem(placement: .cancellationAction) {
                            Button("Cancel") { callOutShift = nil }
                        }
                    }
                }
                .presentationDetents([.medium])
            }
        }
    }

    private func submitCallOut(_ shift: Shift) async {
        isCallingOut = true
        do {
            _ = try await ShiftsAPI.callOut(id: shift.id, reason: callOutReason)
            callOutShift = nil
            callOutReason = "Sick"
            await loadData()
        } catch {
            errorMessage = error.localizedDescription
        }
        isCallingOut = false
    }

    private func loadData() async {
        isLoading = true
        do {
            async let shiftsTask = ShiftsAPI.list(weekStart: weekStart)
            async let newsTask = NewsAPI.list()
            shifts = try await shiftsTask
            newsPosts = try await newsTask
        } catch {
            errorMessage = error.localizedDescription
        }
        isLoading = false
    }
}
