import SwiftUI

struct MyScheduleView: View {
    @ObservedObject var authStore = AuthStore.shared
    @State private var shifts: [Shift] = []
    @State private var weekStart: String = DateHelper.weekStart()
    @State private var viewRange: ViewRange = .oneWeek
    @State private var isLoading = true

    enum ViewRange: String, CaseIterable {
        case oneWeek = "1 Week"
        case twoWeeks = "2 Weeks"
        case month = "Month"
    }
    @State private var selectedShift: Shift?
    @State private var showHandover = false
    @State private var handoverNotes = ""

    private var myShifts: [Shift] {
        shifts.filter { $0.assigned_to == authStore.user?.id }
    }

    private var allDates: [Date] {
        guard let startDate = DateHelper.apiDateFormatter.date(from: weekStart) else { return [] }
        let count: Int
        switch viewRange {
        case .oneWeek: count = 7
        case .twoWeeks: count = 14
        case .month:
            let cal = Calendar.current
            if let endOfMonth = cal.date(byAdding: DateComponents(month: 1, day: -1), to: startDate) {
                count = cal.dateComponents([.day], from: startDate, to: endOfMonth).day! + 1
            } else { count = 30 }
        }
        return (0..<count).compactMap { Calendar.current.date(byAdding: .day, value: $0, to: startDate) }
    }

    private var totalHours: Double {
        myShifts.reduce(0) { $0 + $1.duration_hours }
    }

    var body: some View {
        NavigationStack {
            VStack(spacing: 0) {
                // Week Navigation
                HStack {
                    Button {
                        switch viewRange {
                        case .oneWeek: weekStart = DateHelper.addWeeks(-1, to: weekStart)
                        case .twoWeeks: weekStart = DateHelper.addWeeks(-2, to: weekStart)
                        case .month:
                            if let d = DateHelper.apiDateFormatter.date(from: weekStart),
                               let prev = Calendar.current.date(byAdding: .month, value: -1, to: d) {
                                weekStart = DateHelper.weekStart(for: prev)
                            }
                        }
                        Task { await loadData() }
                    } label: {
                        Image(systemName: "chevron.left")
                    }

                    Spacer()

                    VStack(spacing: 2) {
                        if let endDate = allDates.last {
                            Text("\(DateHelper.formatAPIDate(weekStart)) – \(DateHelper.displayDateFormatter.string(from: endDate))")
                                .font(.headline)
                        } else {
                            Text("Week of \(DateHelper.formatAPIDate(weekStart))")
                                .font(.headline)
                        }
                    }

                    Spacer()

                    Button {
                        switch viewRange {
                        case .oneWeek: weekStart = DateHelper.addWeeks(1, to: weekStart)
                        case .twoWeeks: weekStart = DateHelper.addWeeks(2, to: weekStart)
                        case .month:
                            if let d = DateHelper.apiDateFormatter.date(from: weekStart),
                               let next = Calendar.current.date(byAdding: .month, value: 1, to: d) {
                                weekStart = DateHelper.weekStart(for: next)
                            }
                        }
                        Task { await loadData() }
                    } label: {
                        Image(systemName: "chevron.right")
                    }
                }
                .padding()
                .background(Color(.systemBackground))

                HStack {
                    Button("This Week") {
                        weekStart = DateHelper.weekStart()
                        Task { await loadData() }
                    }
                    .font(.caption)
                    .foregroundColor(.brand)
                }
                .padding(.bottom, 4)

                Picker("View Range", selection: $viewRange) {
                    ForEach(ViewRange.allCases, id: \.self) { range in
                        Text(range.rawValue).tag(range)
                    }
                }
                .pickerStyle(.segmented)
                .padding(.horizontal)
                .padding(.bottom, 8)
                .onChange(of: viewRange) { _ in Task { await loadData() } }

                if isLoading {
                    LoadingView()
                } else {
                    ScrollView {
                        VStack(spacing: 12) {
                            // Weekly Summary
                            HStack {
                                Label("\(myShifts.count) shifts", systemImage: "calendar")
                                Spacer()
                                Label(String(format: "%.1f hours", totalHours), systemImage: "clock")
                            }
                            .font(.subheadline)
                            .foregroundColor(.secondary)
                            .padding(.horizontal)
                            .padding(.top, 8)

                            // Day-by-day
                            ForEach(Array(allDates.enumerated()), id: \.offset) { index, date in
                                let dateStr = DateHelper.apiDateFormatter.string(from: date)
                                let dayShifts = myShifts.filter { $0.date == dateStr }
                                let isToday = Calendar.current.isDateInToday(date)

                                VStack(alignment: .leading, spacing: 8) {
                                    HStack {
                                        Text(DateHelper.fullDayFormatter.string(from: date))
                                            .font(.subheadline)
                                            .fontWeight(.semibold)
                                            .foregroundColor(isToday ? .brand : .primary)
                                        Text(DateHelper.shortDateFormatter.string(from: date))
                                            .font(.caption)
                                            .foregroundColor(.secondary)
                                        if isToday {
                                            Text("TODAY")
                                                .font(.caption2)
                                                .fontWeight(.bold)
                                                .padding(.horizontal, 6)
                                                .padding(.vertical, 2)
                                                .background(Color.brand.opacity(0.15))
                                                .foregroundColor(.brand)
                                                .cornerRadius(4)
                                        }
                                        Spacer()
                                    }

                                    if dayShifts.isEmpty {
                                        Text("Off")
                                            .font(.subheadline)
                                            .foregroundColor(.secondary.opacity(0.6))
                                            .padding(.vertical, 8)
                                    } else {
                                        ForEach(dayShifts) { shift in
                                            Button {
                                                selectedShift = shift
                                                showHandover = true
                                            } label: {
                                                ShiftCard(shift: shift)
                                            }
                                            .buttonStyle(.plain)
                                        }
                                    }
                                }
                                .padding()
                                .background(isToday ? Color.brand.opacity(0.03) : Color(.systemBackground))
                                .cornerRadius(12)
                                .padding(.horizontal)
                            }
                        }
                        .padding(.bottom, 20)
                    }
                }
            }
            .background(Color(.systemGroupedBackground))
            .navigationTitle("My Schedule")
            .navigationBarTitleDisplayMode(.inline)
            .task { await loadData() }
            .sheet(isPresented: $showHandover) {
                if let shift = selectedShift {
                    HandoverSheet(shift: shift, notes: $handoverNotes) {
                        Task {
                            try? await ShiftsAPI.submitHandover(id: shift.id, notes: handoverNotes)
                            handoverNotes = ""
                            showHandover = false
                            await loadData()
                        }
                    }
                }
            }
        }
    }

    private func loadData() async {
        isLoading = true
        let weekEnd: String
        switch viewRange {
        case .oneWeek: weekEnd = DateHelper.addWeeks(1, to: weekStart)
        case .twoWeeks: weekEnd = DateHelper.addWeeks(2, to: weekStart)
        case .month:
            if let start = DateHelper.apiDateFormatter.date(from: weekStart),
               let end = Calendar.current.date(byAdding: .month, value: 1, to: start) {
                weekEnd = DateHelper.apiDateFormatter.string(from: end)
            } else { weekEnd = DateHelper.addWeeks(4, to: weekStart) }
        }
        do {
            shifts = try await ShiftsAPI.list(weekStart: weekStart, weekEnd: weekEnd)
        } catch {
            // Handle error
        }
        isLoading = false
    }
}

struct HandoverSheet: View {
    let shift: Shift
    @Binding var notes: String
    let onSubmit: () -> Void
    @Environment(\.dismiss) var dismiss

    var body: some View {
        NavigationStack {
            Form {
                Section("Shift Details") {
                    LabeledContent("Title", value: shift.title)
                    LabeledContent("Date", value: DateHelper.formatAPIDate(shift.date))
                    LabeledContent("Time", value: "\(DateHelper.formatTime(shift.start_time)) - \(DateHelper.formatTime(shift.end_time))")
                }

                if let existing = shift.handover_notes, !existing.isEmpty {
                    Section("Previous Handover Notes") {
                        Text(existing)
                            .foregroundColor(.secondary)
                    }
                }

                Section("Your Handover Notes") {
                    TextEditor(text: $notes)
                        .frame(minHeight: 100)
                }
            }
            .navigationTitle("Handover Notes")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Submit") { onSubmit() }
                        .disabled(notes.trimmingCharacters(in: .whitespaces).isEmpty)
                }
            }
        }
    }
}
