import SwiftUI

// MARK: - Group models

private struct TimeSlotGroup: Identifiable {
    var id: String { "\(startTime):\(endTime)" }
    let startTime: String
    let endTime: String
    var roleGroups: [RoleGroup]
}

private struct RoleGroup: Identifiable {
    let id: String
    let workerTypeName: String?
    let workerTypeColor: String?
    let requiredCount: Int
    var shifts: [Shift]
}

// MARK: - Main View

struct ScheduleBuilderView: View {
    @State private var shifts: [Shift] = []
    @State private var workerTypes: [WorkerType] = []
    @State private var weekStart = DateHelper.weekStart()
    @State private var viewRange: ViewRange = .oneWeek
    @State private var isLoading = true
    @State private var errorMessage: String?

    @State private var holidays: [Holiday] = []
    @State private var dismissedHolidayIds: Set<String> = []
    @State private var selectedHoliday: Holiday?
    @State private var showHolidayAction = false
    @State private var customOpenTime = "10:00"
    @State private var customCloseTime = "16:00"

    @State private var showAddShift = false
    @State private var showDeleteConfirm = false
    @State private var isActionLoading = false
    @State private var actionBanner: String?

    @State private var newTitle = ""
    @State private var newDate = Date()
    @State private var newStartTime = "09:00"
    @State private var newEndTime = "17:00"
    @State private var newWorkerTypeId = ""
    @State private var newLocation = ""
    @State private var newRequiredCount = 1

    enum ViewRange: String, CaseIterable {
        case oneWeek  = "1W"
        case twoWeeks = "2W"
        case month    = "Mo"
    }

    private var allDates: [Date] {
        guard let startDate = DateHelper.apiDateFormatter.date(from: weekStart) else { return [] }
        let count: Int
        switch viewRange {
        case .oneWeek:  count = 7
        case .twoWeeks: count = 14
        case .month:
            let cal = Calendar.current
            if let end = cal.date(byAdding: DateComponents(month: 1, day: -1), to: startDate) {
                count = (cal.dateComponents([.day], from: startDate, to: end).day ?? 29) + 1
            } else { count = 30 }
        }
        return (0..<count).compactMap { Calendar.current.date(byAdding: .day, value: $0, to: startDate) }
    }

    private var coverage: Int {
        guard !shifts.isEmpty else { return 0 }
        return Int(Double(shifts.filter { $0.assigned_to != nil }.count) / Double(shifts.count) * 100)
    }

    private var coverageColor: Color {
        coverage >= 80 ? .green : coverage >= 50 ? Color.orange : .red
    }

    let timeOptions: [String] = {
        (0..<24).flatMap { h in stride(from: 0, to: 60, by: 30).map { m in String(format: "%02d:%02d", h, m) } }
    }()

    let quickPresets: [(String, String, String, String)] = [
        ("sun.max",     "Morning",   "06:00", "14:00"),
        ("sun.horizon", "Afternoon", "14:00", "22:00"),
        ("moon.stars",  "Night",     "22:00", "06:00"),
    ]

    private func groupByTimeSlot(_ dayShifts: [Shift]) -> [TimeSlotGroup] {
        var slotOrder: [String] = []
        var slotMap: [String: [Shift]] = [:]
        for s in dayShifts {
            let key = "\(s.start_time):\(s.end_time)"
            if slotMap[key] == nil { slotOrder.append(key) }
            slotMap[key, default: []].append(s)
        }
        return slotOrder.sorted().map { key in
            let group = slotMap[key] ?? []
            var roleOrder: [String] = []
            var roleMap: [String: [Shift]] = [:]
            for s in group {
                let rid = s.worker_type_id ?? "title:\(s.title)"
                if roleMap[rid] == nil { roleOrder.append(rid) }
                roleMap[rid, default: []].append(s)
            }
            let roleGroups: [RoleGroup] = roleOrder.map { rid in
                let rs = roleMap[rid] ?? []
                let primary = rs[0]
                return RoleGroup(id: rid, workerTypeName: primary.worker_type_name,
                                 workerTypeColor: primary.worker_type_color,
                                 requiredCount: rs.count, shifts: rs)
            }
            let parts = key.split(separator: ":").map(String.init)
            return TimeSlotGroup(startTime: parts[0], endTime: parts.count > 1 ? parts[1] : "", roleGroups: roleGroups)
        }
    }

    private func workerShiftCounts(_ dayShifts: [Shift]) -> [String: Int] {
        var seen: Set<String> = []
        var counts: [String: Int] = [:]
        for s in dayShifts {
            guard let w = s.assigned_to else { continue }
            let key = "\(w)|\(s.start_time)|\(s.end_time)"
            if seen.contains(key) { continue }
            seen.insert(key)
            counts[w, default: 0] += 1
        }
        return counts
    }

    var body: some View {
        NavigationStack {
            VStack(spacing: 0) {
                // Nav + coverage
                HStack(spacing: 12) {
                    Button { weekStart = navigateBack(); Task { await loadData() } } label: {
                        Image(systemName: "chevron.left")
                            .font(.system(size: 14, weight: .semibold))
                            .frame(width: 32, height: 32)
                            .background(Color(.systemGray6))
                            .clipShape(Circle())
                    }
                    VStack(spacing: 1) {
                        Text(navigationTitle)
                            .font(.subheadline.weight(.semibold))
                            .lineLimit(1)
                        if !shifts.isEmpty {
                            Text("Coverage: \(coverage)%")
                                .font(.caption2.weight(.medium))
                                .foregroundColor(coverageColor)
                        }
                    }
                    .frame(maxWidth: .infinity)
                    Button { weekStart = navigateForward(); Task { await loadData() } } label: {
                        Image(systemName: "chevron.right")
                            .font(.system(size: 14, weight: .semibold))
                            .frame(width: 32, height: 32)
                            .background(Color(.systemGray6))
                            .clipShape(Circle())
                    }
                }
                .padding(.horizontal, 16)
                .padding(.vertical, 10)

                Picker("Range", selection: $viewRange) {
                    ForEach(ViewRange.allCases, id: \.self) { Text($0.rawValue).tag($0) }
                }
                .pickerStyle(.segmented)
                .padding(.horizontal, 16)
                .padding(.bottom, 10)
                .onChange(of: viewRange) { _ in Task { await loadData() } }

                if let msg = actionBanner {
                    HStack(spacing: 8) {
                        Image(systemName: "sparkles").font(.caption.weight(.semibold))
                        Text(msg).font(.caption).lineLimit(2)
                        Spacer()
                        Button { actionBanner = nil } label: {
                            Image(systemName: "xmark").font(.caption2).foregroundColor(.secondary)
                        }
                    }
                    .foregroundColor(.brand)
                    .padding(.horizontal, 14).padding(.vertical, 9)
                    .background(Color.brand.opacity(0.08))
                    .padding(.horizontal, 16).padding(.bottom, 8)
                }

                ForEach(holidays.filter { !dismissedHolidayIds.contains($0.id) }) { holiday in
                    HStack(spacing: 10) {
                        Image(systemName: "exclamationmark.triangle.fill")
                            .foregroundColor(.orange).font(.subheadline)
                        VStack(alignment: .leading, spacing: 1) {
                            Text(holiday.name).font(.caption.weight(.semibold))
                            if holiday.is_closed {
                                Text("CLOSED").font(.caption2.weight(.bold)).foregroundColor(.red)
                            } else if let open = holiday.custom_open_time, let close = holiday.custom_close_time {
                                Text("\(open) \u{2013} \(close)").font(.caption2).foregroundColor(.blue)
                            } else {
                                Text(DateHelper.formatAPIDate(holiday.date)).font(.caption2).foregroundColor(.secondary)
                            }
                        }
                        Spacer()
                        Button("Set Hours") {
                            selectedHoliday = holiday
                            customOpenTime = holiday.custom_open_time ?? "10:00"
                            customCloseTime = holiday.custom_close_time ?? "16:00"
                            showHolidayAction = true
                        }
                        .font(.caption.weight(.semibold))
                        .padding(.horizontal, 10).padding(.vertical, 5)
                        .background(Color.orange).foregroundColor(.white).cornerRadius(7)
                        Button { dismissedHolidayIds.insert(holiday.id) } label: {
                            Image(systemName: "xmark").font(.caption2).foregroundColor(.secondary)
                        }
                    }
                    .padding(.horizontal, 14).padding(.vertical, 9)
                    .background(Color.orange.opacity(0.1))
                    .cornerRadius(10)
                    .padding(.horizontal, 16).padding(.bottom, 4)
                }

                if isLoading {
                    LoadingView()
                } else {
                    ScrollView {
                        LazyVStack(spacing: 12) {
                            ForEach(Array(allDates.enumerated()), id: \.offset) { _, date in
                                let dateStr = DateHelper.apiDateFormatter.string(from: date)
                                let dayShifts = shifts.filter { $0.date == dateStr }.sorted { $0.start_time < $1.start_time }
                                let holiday = holidays.first { $0.date == dateStr }
                                DayCard(
                                    date: date, dayShifts: dayShifts, holiday: holiday,
                                    slotGroups: groupByTimeSlot(dayShifts),
                                    workerCounts: workerShiftCounts(dayShifts),
                                    onAdd: { newDate = date; showAddShift = true },
                                    onSickCall:       { shift in Task { await sickCall(shift) } },
                                    onOpenForPickup:  { shift in Task { await openForPickup(shift) } },
                                    onDelete:         { shift in Task { await deleteShift(shift) } }
                                )
                            }
                        }
                        .padding(.horizontal, 16).padding(.vertical, 12)
                    }
                    .refreshable { await loadData() }
                }
            }
            .background(Color(.systemGroupedBackground))
            .navigationTitle("Schedule")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .primaryAction) {
                    Menu {
                        Button { newDate = allDates.first ?? Date(); showAddShift = true } label: {
                            Label("Add Shift", systemImage: "plus")
                        }
                        Divider()
                        Button { Task { await copyPrevWeek() } } label: {
                            Label("Copy Last Week", systemImage: "doc.on.doc")
                        }
                        Button { Task { await generateFromTemplates() } } label: {
                            Label("From Templates", systemImage: "doc.text")
                        }
                        Divider()
                        Button(role: .destructive) { showDeleteConfirm = true } label: {
                            Label("Delete All Shifts", systemImage: "trash")
                        }
                    } label: {
                        Image(systemName: isActionLoading ? "ellipsis.circle.fill" : "ellipsis.circle")
                    }
                }
            }
            .task { await loadData() }
            .sheet(isPresented: $showAddShift) {
                AddShiftSheet(
                    title: $newTitle, date: $newDate,
                    startTime: $newStartTime, endTime: $newEndTime,
                    workerTypeId: $newWorkerTypeId, location: $newLocation,
                    requiredCount: $newRequiredCount,
                    workerTypes: workerTypes, timeOptions: timeOptions,
                    quickPresets: quickPresets
                ) { Task { await addShift() } }
            }
            .sheet(isPresented: $showHolidayAction) {
                if let holiday = selectedHoliday {
                    HolidayActionSheet(
                        holiday: holiday,
                        customOpenTime: $customOpenTime,
                        customCloseTime: $customCloseTime,
                        timeOptions: timeOptions
                    ) { action in
                        Task { await handleHolidayAction(holiday: holiday, action: action); showHolidayAction = false }
                    }
                }
            }
            .confirmationDialog(
                "Delete all \(shifts.count) shift\(shifts.count == 1 ? "" : "s") for this period?",
                isPresented: $showDeleteConfirm, titleVisibility: .visible
            ) {
                Button("Delete All Shifts", role: .destructive) { Task { await deleteAllShifts() } }
                Button("Cancel", role: .cancel) { }
            } message: { Text("This cannot be undone.") }
            .alert("Error", isPresented: .constant(errorMessage != nil)) {
                Button("OK") { errorMessage = nil }
            } message: { Text(errorMessage ?? "") }
        }
    }

    private var navigationTitle: String {
        let start = DateHelper.formatAPIDate(weekStart)
        if let endDate = allDates.last {
            return "\(start) \u{2013} \(DateHelper.displayDateFormatter.string(from: endDate))"
        }
        return start
    }

    private func navigateBack() -> String {
        switch viewRange {
        case .oneWeek:  return DateHelper.addWeeks(-1, to: weekStart)
        case .twoWeeks: return DateHelper.addWeeks(-2, to: weekStart)
        case .month:
            if let d = DateHelper.apiDateFormatter.date(from: weekStart),
               let prev = Calendar.current.date(byAdding: .month, value: -1, to: d) {
                return DateHelper.weekStart(for: prev)
            }
            return DateHelper.addWeeks(-4, to: weekStart)
        }
    }

    private func navigateForward() -> String {
        switch viewRange {
        case .oneWeek:  return DateHelper.addWeeks(1, to: weekStart)
        case .twoWeeks: return DateHelper.addWeeks(2, to: weekStart)
        case .month:
            if let d = DateHelper.apiDateFormatter.date(from: weekStart),
               let next = Calendar.current.date(byAdding: .month, value: 1, to: d) {
                return DateHelper.weekStart(for: next)
            }
            return DateHelper.addWeeks(4, to: weekStart)
        }
    }

    private func loadData() async {
        isLoading = shifts.isEmpty
        let weekEnd: String
        switch viewRange {
        case .oneWeek:  weekEnd = DateHelper.addWeeks(1, to: weekStart)
        case .twoWeeks: weekEnd = DateHelper.addWeeks(2, to: weekStart)
        case .month:
            if let start = DateHelper.apiDateFormatter.date(from: weekStart),
               let end = Calendar.current.date(byAdding: .month, value: 1, to: start) {
                weekEnd = DateHelper.apiDateFormatter.string(from: end)
            } else { weekEnd = DateHelper.addWeeks(4, to: weekStart) }
        }
        do {
            async let s = ShiftsAPI.list(weekStart: weekStart, weekEnd: weekEnd)
            async let t = WorkerTypesAPI.list()
            shifts = try await s
            workerTypes = try await t
            if let endStr = allDates.last.map({ DateHelper.apiDateFormatter.string(from: $0) }) {
                holidays = (try? await HolidaysAPI.check(start: weekStart, end: endStr)) ?? []
            }
            if newWorkerTypeId.isEmpty, let first = workerTypes.first { newWorkerTypeId = first.id }
            if shifts.isEmpty {
                if let result = try? await ShiftsAPI.propagateWeek(weekStart: weekStart), result.propagated == true {
                    shifts = try await ShiftsAPI.list(weekStart: weekStart, weekEnd: weekEnd)
                    actionBanner = "Shifts auto-filled from a previous week \u{2014} edit as needed."
                }
            }
        } catch { errorMessage = error.localizedDescription }
        isLoading = false
    }

    private func addShift() async {
        do {
            let payload = ShiftCreatePayload(
                title: newTitle, date: DateHelper.apiDateFormatter.string(from: newDate),
                start_time: newStartTime, end_time: newEndTime,
                worker_type_id: newWorkerTypeId,
                location: newLocation.isEmpty ? nil : newLocation
            )
            _ = try await ShiftsAPI.create(payload: payload)
            showAddShift = false
            newTitle = ""; newLocation = ""; newRequiredCount = 1
            await loadData()
        } catch { errorMessage = error.localizedDescription }
    }

    private func openForPickup(_ shift: Shift) async {
        do { _ = try await ShiftsAPI.openForPickup(id: shift.id); await loadData() } catch {}
    }
    private func sickCall(_ shift: Shift) async {
        do { _ = try await ShiftsAPI.sickCall(id: shift.id); await loadData() } catch {}
    }
    private func deleteShift(_ shift: Shift) async {
        do { try await ShiftsAPI.remove(id: shift.id); shifts.removeAll { $0.id == shift.id } } catch {}
    }

    private func deleteAllShifts() async {
        isActionLoading = true; defer { isActionLoading = false }
        guard let endDate = allDates.last else { return }
        let weekEnd = DateHelper.apiDateFormatter.string(from: endDate)
        do {
            try await APIClient.shared.delete("/shifts/week?week_start=\(weekStart)&week_end=\(weekEnd)")
            await loadData()
        } catch { errorMessage = error.localizedDescription }
    }

    private func copyPrevWeek() async {
        isActionLoading = true; defer { isActionLoading = false }
        let prevStart = DateHelper.addWeeks(-1, to: weekStart)
        let prevEnd   = (allDates.last.map { DateHelper.addWeeks(-1, to: DateHelper.apiDateFormatter.string(from: $0)) }) ?? prevStart
        do {
            let prevShifts = try await ShiftsAPI.list(weekStart: prevStart, weekEnd: prevEnd)
            guard !prevShifts.isEmpty else { errorMessage = "No shifts last week to copy."; return }
            let prevStartDate = DateHelper.apiDateFormatter.date(from: prevStart) ?? Date()
            let curStartDate  = DateHelper.apiDateFormatter.date(from: weekStart)  ?? Date()
            var created = 0
            for s in prevShifts {
                guard let oldDate = DateHelper.apiDateFormatter.date(from: s.date) else { continue }
                let offset = Calendar.current.dateComponents([.day], from: prevStartDate, to: oldDate).day ?? 0
                guard let newDateObj = Calendar.current.date(byAdding: .day, value: offset, to: curStartDate) else { continue }
                _ = try? await ShiftsAPI.create(payload: ShiftCreatePayload(
                    title: s.title, date: DateHelper.apiDateFormatter.string(from: newDateObj),
                    start_time: s.start_time, end_time: s.end_time,
                    worker_type_id: s.worker_type_id, location: s.location
                ))
                created += 1
            }
            await loadData()
            actionBanner = "Copied \(created) shift\(created == 1 ? "" : "s") from last week."
        } catch { errorMessage = error.localizedDescription }
    }

    private func generateFromTemplates() async {
        isActionLoading = true; defer { isActionLoading = false }
        do {
            try await AlgorithmAPI.generateFromTemplates(weekStart: weekStart)
            await loadData()
            actionBanner = "Shifts generated from templates."
        } catch { errorMessage = "No templates found \u{2014} create templates first." }
    }

    enum HolidayAction { case closed; case customHours(open: String, close: String); case normal }

    private func handleHolidayAction(holiday: Holiday, action: HolidayAction) async {
        do {
            switch action {
            case .closed:
                _ = try await HolidaysAPI.update(id: holiday.id, payload: [
                    "is_closed": AnyCodable(true),
                    "custom_open_time": AnyCodable(nil as String?),
                    "custom_close_time": AnyCodable(nil as String?),
                ])
                for s in shifts.filter({ $0.date == holiday.date }) { try? await ShiftsAPI.remove(id: s.id) }
            case .customHours(let open, let close):
                _ = try await HolidaysAPI.update(id: holiday.id, payload: [
                    "is_closed": AnyCodable(false),
                    "custom_open_time": AnyCodable(open),
                    "custom_close_time": AnyCodable(close),
                ])
            case .normal: break
            }
            dismissedHolidayIds.insert(holiday.id)
            await loadData()
        } catch { errorMessage = error.localizedDescription }
    }
}

// MARK: - Day Card

private struct DayCard: View {
    let date: Date
    let dayShifts: [Shift]
    let holiday: Holiday?
    let slotGroups: [TimeSlotGroup]
    let workerCounts: [String: Int]
    let onAdd: () -> Void
    let onSickCall: (Shift) -> Void
    let onOpenForPickup: (Shift) -> Void
    let onDelete: (Shift) -> Void

    private var isToday: Bool { Calendar.current.isDateInToday(date) }
    private var dayName: String { let f = DateFormatter(); f.dateFormat = "EEE"; return f.string(from: date) }
    private var dayDate: String { let f = DateFormatter(); f.dateFormat = "MMM d"; return f.string(from: date) }

    var body: some View {
        VStack(spacing: 0) {
            // Header
            HStack(spacing: 6) {
                Text(dayName.uppercased())
                    .font(.caption2.weight(.bold))
                    .foregroundColor(isToday ? .brand : .secondary)
                    .tracking(0.5)
                Text(dayDate)
                    .font(.subheadline.weight(.semibold))
                    .foregroundColor(isToday ? .brand : .primary)
                if isToday {
                    Text("TODAY")
                        .font(.system(size: 9, weight: .bold))
                        .foregroundColor(.white)
                        .padding(.horizontal, 5).padding(.vertical, 2)
                        .background(Color.brand).clipShape(Capsule())
                }
                if let h = holiday {
                    Text(h.is_closed ? "Closed" : h.name)
                        .font(.system(size: 9, weight: .semibold))
                        .foregroundColor(h.is_closed ? .red : .orange)
                        .padding(.horizontal, 5).padding(.vertical, 2)
                        .background((h.is_closed ? Color.red : Color.orange).opacity(0.12))
                        .clipShape(Capsule())
                }
                Spacer()
                Text("\(dayShifts.count) shift\(dayShifts.count == 1 ? "" : "s")")
                    .font(.caption2).foregroundColor(.secondary)
            }
            .padding(.horizontal, 14).padding(.vertical, 9)
            .background(Color(.systemGray6))

            // Content
            VStack(spacing: 8) {
                if slotGroups.isEmpty {
                    Text("No shifts")
                        .font(.caption).foregroundColor(Color(.tertiaryLabel))
                        .frame(maxWidth: .infinity, alignment: .center)
                        .padding(.vertical, 4)
                } else {
                    ForEach(slotGroups) { slot in
                        TimeSlotCard(slot: slot, workerCounts: workerCounts,
                                     onSickCall: onSickCall, onOpenForPickup: onOpenForPickup, onDelete: onDelete)
                    }
                }
                Button(action: onAdd) {
                    HStack(spacing: 5) {
                        Image(systemName: "plus").font(.caption.weight(.semibold))
                        Text("Add Shift").font(.caption.weight(.medium))
                    }
                    .foregroundColor(.secondary)
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 8)
                    .overlay(RoundedRectangle(cornerRadius: 8)
                        .strokeBorder(style: StrokeStyle(lineWidth: 1, dash: [4]))
                        .foregroundColor(Color(.separator)))
                }
            }
            .padding(12)
        }
        .background(Color(.systemBackground))
        .clipShape(RoundedRectangle(cornerRadius: 14))
        .overlay(RoundedRectangle(cornerRadius: 14)
            .strokeBorder(isToday ? Color.brand.opacity(0.4) : Color.clear, lineWidth: 1.5))
        .shadow(color: .black.opacity(0.05), radius: 3, x: 0, y: 1)
    }
}

// MARK: - Time Slot Card

private struct TimeSlotCard: View {
    let slot: TimeSlotGroup
    let workerCounts: [String: Int]
    let onSickCall: (Shift) -> Void
    let onOpenForPickup: (Shift) -> Void
    let onDelete: (Shift) -> Void

    var body: some View {
        VStack(spacing: 0) {
            HStack {
                HStack(spacing: 4) {
                    Image(systemName: "clock").font(.caption2).foregroundColor(Color(.tertiaryLabel))
                    Text("\(slot.startTime.prefix(5)) \u{2013} \(slot.endTime.prefix(5))")
                        .font(.caption.weight(.semibold)).foregroundColor(.secondary)
                }
                Spacer()
                if slot.roleGroups.count > 1 {
                    Text("\(slot.roleGroups.count) roles").font(.caption2).foregroundColor(Color(.tertiaryLabel))
                }
            }
            .padding(.horizontal, 10).padding(.vertical, 7)
            .background(Color(.systemGray6))

            VStack(spacing: 0) {
                ForEach(Array(slot.roleGroups.enumerated()), id: \.element.id) { idx, rg in
                    RoleGroupView(rg: rg, workerCounts: workerCounts,
                                  onSickCall: onSickCall, onOpenForPickup: onOpenForPickup, onDelete: onDelete)
                    if idx < slot.roleGroups.count - 1 {
                        Divider().padding(.leading, 10)
                    }
                }
            }
        }
        .clipShape(RoundedRectangle(cornerRadius: 10))
        .overlay(RoundedRectangle(cornerRadius: 10)
            .strokeBorder(Color(.separator).opacity(0.6), lineWidth: 0.5))
    }
}

// MARK: - Role Group

private struct RoleGroupView: View {
    let rg: RoleGroup
    let workerCounts: [String: Int]
    let onSickCall: (Shift) -> Void
    let onOpenForPickup: (Shift) -> Void
    let onDelete: (Shift) -> Void

    private var accent: Color { Color(hex: rg.workerTypeColor ?? "6366f1") }
    private var roleLabel: String {
        let base = rg.workerTypeName ?? rg.shifts.first?.title ?? "Shift"
        return rg.requiredCount > 1 ? "\(base)  \u{00d7}\(rg.requiredCount)" : base
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack {
                Text(roleLabel)
                    .font(.system(size: 11, weight: .semibold))
                    .foregroundColor(accent)
                    .padding(.horizontal, 8).padding(.vertical, 3)
                    .background(accent.opacity(0.12)).clipShape(Capsule())
                Spacer()
            }
            .padding(.horizontal, 10).padding(.top, 8).padding(.bottom, 4)

            ForEach(rg.shifts) { shift in
                ShiftRow(shift: shift, accentColor: accent, workerCounts: workerCounts,
                         onSickCall: { onSickCall(shift) },
                         onOpenForPickup: { onOpenForPickup(shift) },
                         onDelete: { onDelete(shift) })
            }
            Spacer(minLength: 6)
        }
        .background(accent.opacity(0.025))
    }
}

// MARK: - Shift Row

private struct ShiftRow: View {
    let shift: Shift
    let accentColor: Color
    let workerCounts: [String: Int]
    let onSickCall: () -> Void
    let onOpenForPickup: () -> Void
    let onDelete: () -> Void

    var body: some View {
        HStack(spacing: 0) {
            Rectangle()
                .fill(accentColor.opacity(0.4))
                .frame(width: 2)
                .padding(.vertical, 3)
                .padding(.leading, 12)
            HStack(spacing: 6) {
                Group {
                    if let name = shift.assigned_worker_name {
                        Text(name).foregroundColor(.primary)
                    } else {
                        Text("Unassigned").foregroundColor(.orange)
                    }
                }
                .font(.caption).lineLimit(1)

                if let wid = shift.assigned_to, let count = workerCounts[wid], count > 1 {
                    Text("\u{00d7}\(count)")
                        .font(.system(size: 10, weight: .bold))
                        .foregroundColor(accentColor)
                        .padding(.horizontal, 4).padding(.vertical, 1)
                        .background(accentColor.opacity(0.15)).cornerRadius(3)
                }
                if shift.is_urgent {
                    Image(systemName: "thermometer.medium").font(.caption2).foregroundColor(.red)
                }
                Spacer()
                if shift.is_open_for_pickup {
                    Text("Open")
                        .font(.system(size: 9, weight: .semibold)).foregroundColor(.blue)
                        .padding(.horizontal, 5).padding(.vertical, 2)
                        .background(Color.blue.opacity(0.1)).clipShape(Capsule())
                }
                if shift.status != .assigned && shift.status != .open {
                    StatusBadge(text: shift.status.rawValue)
                }
                Menu {
                    if shift.assigned_to != nil && !shift.is_open_for_pickup {
                        Button { onSickCall() } label: {
                            Label("Sick Call \u{2014} Urgent Coverage", systemImage: "thermometer.medium")
                        }
                        Button { onOpenForPickup() } label: {
                            Label("Open for Pickup", systemImage: "briefcase")
                        }
                    }
                    Button(role: .destructive) { onDelete() } label: {
                        Label("Delete Shift", systemImage: "trash")
                    }
                } label: {
                    Image(systemName: "ellipsis")
                        .font(.caption).foregroundColor(Color(.tertiaryLabel))
                        .padding(.horizontal, 6).padding(.vertical, 4)
                }
            }
            .padding(.leading, 8).padding(.trailing, 4).padding(.vertical, 5)
        }
    }
}

// MARK: - Add Shift Sheet

struct AddShiftSheet: View {
    @Binding var title: String
    @Binding var date: Date
    @Binding var startTime: String
    @Binding var endTime: String
    @Binding var workerTypeId: String
    @Binding var location: String
    @Binding var requiredCount: Int
    let workerTypes: [WorkerType]
    let timeOptions: [String]
    let quickPresets: [(String, String, String, String)]
    let onSubmit: () -> Void
    @Environment(\.dismiss) var dismiss

    var body: some View {
        NavigationStack {
            Form {
                Section("Quick Presets") {
                    HStack(spacing: 8) {
                        ForEach(quickPresets, id: \.1) { preset in
                            Button {
                                title = preset.1; startTime = preset.2; endTime = preset.3
                            } label: {
                                VStack(spacing: 4) {
                                    Image(systemName: preset.0).font(.system(size: 16))
                                    Text(preset.1).font(.caption.weight(.semibold))
                                }
                                .frame(maxWidth: .infinity).padding(.vertical, 8)
                                .background(Color.brand.opacity(0.08))
                                .foregroundColor(.brand).cornerRadius(9)
                            }
                            .buttonStyle(.plain)
                        }
                    }
                    .listRowInsets(EdgeInsets(top: 8, leading: 16, bottom: 8, trailing: 16))
                }
                Section("Shift Details") {
                    TextField("Title, e.g. Morning Shift", text: $title)
                    DatePicker("Date", selection: $date, displayedComponents: .date)
                    Picker("Start Time", selection: $startTime) {
                        ForEach(timeOptions, id: \.self) { Text(DateHelper.formatTime($0)).tag($0) }
                    }
                    Picker("End Time", selection: $endTime) {
                        ForEach(timeOptions, id: \.self) { Text(DateHelper.formatTime($0)).tag($0) }
                    }
                    Picker("Worker Type", selection: $workerTypeId) {
                        ForEach(workerTypes) { wt in
                            HStack {
                                Circle().fill(Color(hex: wt.color)).frame(width: 10, height: 10)
                                Text(wt.name)
                            }.tag(wt.id)
                        }
                    }
                }
                Section("More Options") {
                    TextField("Location (optional)", text: $location)
                    Stepper("Employees needed: \(requiredCount)", value: $requiredCount, in: 1...50)
                }
            }
            .navigationTitle("Add Shift")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Create") { onSubmit() }
                        .disabled(title.isEmpty || workerTypeId.isEmpty)
                        .fontWeight(.semibold)
                }
            }
        }
    }
}

// MARK: - Holiday Action Sheet

struct HolidayActionSheet: View {
    let holiday: Holiday
    @Binding var customOpenTime: String
    @Binding var customCloseTime: String
    let timeOptions: [String]
    let onAction: (ScheduleBuilderView.HolidayAction) -> Void
    @Environment(\.dismiss) var dismiss
    @State private var mode: Mode = .choose
    enum Mode { case choose, customHours }

    var body: some View {
        NavigationStack {
            Group {
                if mode == .customHours {
                    Form {
                        Section("Custom Hours for \(holiday.name)") {
                            Picker("Open Time", selection: $customOpenTime) {
                                ForEach(timeOptions, id: \.self) { Text(DateHelper.formatTime($0)).tag($0) }
                            }
                            Picker("Close Time", selection: $customCloseTime) {
                                ForEach(timeOptions, id: \.self) { Text(DateHelper.formatTime($0)).tag($0) }
                            }
                        }
                        Section {
                            Button("Save Custom Hours") { onAction(.customHours(open: customOpenTime, close: customCloseTime)); dismiss() }
                                .fontWeight(.semibold).foregroundColor(.brand)
                            Button("Back") { mode = .choose }.foregroundColor(.secondary)
                        }
                    }
                } else {
                    List {
                        Section {
                            Text("\(holiday.name) falls on \(DateHelper.formatAPIDate(holiday.date)). How would you like to handle scheduling?")
                                .font(.subheadline).foregroundColor(.secondary)
                        }
                        Section {
                            HolidayOptionRow(icon: "lock.fill", iconColor: .red, title: "Mark as Closed",
                                             subtitle: "No shifts needed. Existing shifts will be removed.") { onAction(.closed); dismiss() }
                            HolidayOptionRow(icon: "clock.fill", iconColor: .blue, title: "Set Custom Hours",
                                             subtitle: "Open with reduced hours for the day.") { mode = .customHours }
                            HolidayOptionRow(icon: "sun.max.fill", iconColor: .orange, title: "Normal Schedule",
                                             subtitle: "Keep the regular schedule, no changes.") { onAction(.normal); dismiss() }
                        }
                    }
                }
            }
            .navigationTitle("Holiday: \(holiday.name)")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } } }
        }
    }
}

private struct HolidayOptionRow: View {
    let icon: String; let iconColor: Color
    let title: String; let subtitle: String
    let action: () -> Void
    var body: some View {
        Button(action: action) {
            HStack(spacing: 12) {
                Image(systemName: icon).foregroundColor(iconColor).frame(width: 28)
                VStack(alignment: .leading, spacing: 2) {
                    Text(title).fontWeight(.semibold).foregroundColor(.primary)
                    Text(subtitle).font(.caption).foregroundColor(.secondary)
                }
            }
        }
    }
}
