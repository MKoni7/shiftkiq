import SwiftUI

// MARK: - Models

struct ShiftPreviewItem: Codable, Identifiable {
    var id: String { shift_id }
    let shift_id: String
    let title: String
    let date: String
    let day_of_week: String?
    let start_time: String
    let end_time: String
    let location: String?
    let worker_type_name: String?
    let required_count: Int
    let assigned_count: Int
    let worker_names: [String]
    let hours: Double
    let fully_covered: Bool
}

// MARK: - Main View

struct AlgorithmPanelView: View {
    @State private var algorithms: [AlgorithmInfo] = []
    @State private var selectedAlgorithm = ""
    @State private var weekStart = DateHelper.weekStart()
    @State private var isRunning = false
    @State private var result: AlgorithmResultFull?
    @State private var errorMessage: String?
    @State private var allowOvertime = false
    @State private var allowSameDayDouble = false
    @State private var budgetEnabled = false
    @State private var budgetLimit = ""
    @State private var isPublishing = false
    @State private var successBanner: String?

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 20) {

                // ── Week Picker ───────────────────────────────────────────
                VStack(alignment: .leading, spacing: 6) {
                    Text("Week")
                        .font(.subheadline).fontWeight(.semibold)
                    HStack {
                        Button { weekStart = DateHelper.addWeeks(-1, to: weekStart) } label: {
                            Image(systemName: "chevron.left").padding(8)
                        }
                        Spacer()
                        Text("Week of \(DateHelper.formatAPIDate(weekStart))")
                            .font(.subheadline)
                        Spacer()
                        Button { weekStart = DateHelper.addWeeks(1, to: weekStart) } label: {
                            Image(systemName: "chevron.right").padding(8)
                        }
                    }
                    .padding(.vertical, 4)
                    .background(Color(.systemGray6))
                    .cornerRadius(8)
                }
                .padding(.horizontal)

                // ── Algorithm Selection ───────────────────────────────────
                VStack(alignment: .leading, spacing: 10) {
                    Text("Algorithm")
                        .font(.subheadline).fontWeight(.semibold)
                        .padding(.horizontal)

                    if algorithms.isEmpty {
                        ProgressView().padding(.horizontal)
                    } else {
                        ForEach(algorithms, id: \.key) { algo in
                            Button { selectedAlgorithm = algo.key } label: {
                                HStack(spacing: 12) {
                                    Image(systemName: iconForAlgo(algo.key))
                                        .font(.title3)
                                        .foregroundColor(selectedAlgorithm == algo.key ? .brand : Color(.tertiaryLabel))
                                        .frame(width: 28)
                                    VStack(alignment: .leading, spacing: 2) {
                                        Text(algo.key.replacingOccurrences(of: "_", with: " ").capitalized)
                                            .font(.subheadline).fontWeight(.medium)
                                            .foregroundColor(.primary)
                                        Text(algo.description)
                                            .font(.caption).foregroundColor(.secondary)
                                            .lineLimit(2).multilineTextAlignment(.leading)
                                    }
                                    Spacer()
                                    if selectedAlgorithm == algo.key {
                                        Image(systemName: "checkmark.circle.fill").foregroundColor(.brand)
                                    }
                                }
                                .padding()
                                .background(selectedAlgorithm == algo.key ? Color.brand.opacity(0.08) : Color(.systemBackground))
                                .cornerRadius(10)
                                .overlay(
                                    RoundedRectangle(cornerRadius: 10)
                                        .stroke(selectedAlgorithm == algo.key ? Color.brand : Color.clear, lineWidth: 2)
                                )
                            }
                            .buttonStyle(.plain)
                            .padding(.horizontal)
                        }
                    }
                }

                // ── Configuration ─────────────────────────────────────────
                VStack(alignment: .leading, spacing: 14) {
                    Text("Configuration")
                        .font(.subheadline).fontWeight(.semibold)

                    Toggle("Allow overtime assignments", isOn: $allowOvertime).tint(.brand)
                    Toggle("Let the same employee work two shifts in one day", isOn: $allowSameDayDouble).tint(.brand)
                    Toggle("Set weekly budget limit", isOn: $budgetEnabled).tint(.brand)

                    if budgetEnabled {
                        HStack {
                            Text("$").foregroundColor(.secondary)
                            TextField("e.g. 5000", text: $budgetLimit)
                                .keyboardType(.decimalPad)
                                .textFieldStyle(.roundedBorder)
                        }
                        Text("Stop assigning when cost reaches this limit")
                            .font(.caption2).foregroundColor(.secondary)
                    }
                }
                .padding()
                .background(Color(.systemBackground))
                .cornerRadius(12)
                .padding(.horizontal)

                // ── Banners ───────────────────────────────────────────────
                if let msg = successBanner {
                    HStack(spacing: 8) {
                        Image(systemName: "checkmark.circle.fill").foregroundColor(.green)
                        Text(msg).font(.subheadline).foregroundColor(.green)
                        Spacer()
                        Button { successBanner = nil } label: {
                            Image(systemName: "xmark").font(.caption).foregroundColor(.secondary)
                        }
                    }
                    .padding()
                    .background(Color.green.opacity(0.1))
                    .cornerRadius(10)
                    .padding(.horizontal)
                }
                if let msg = errorMessage {
                    ErrorBanner(message: msg) { errorMessage = nil }.padding(.horizontal)
                }

                // ── Action Buttons ────────────────────────────────────────
                VStack(spacing: 10) {
                    Button {
                        Task { await runAlgorithm() }
                    } label: {
                        HStack(spacing: 8) {
                            if isRunning { ProgressView().tint(.white) } else {
                                Image(systemName: "play.fill")
                            }
                            Text(isRunning ? "Running…" : "Run Algorithm")
                                .fontWeight(.semibold)
                        }
                        .frame(maxWidth: .infinity)
                        .padding()
                        .background(selectedAlgorithm.isEmpty ? Color(.systemGray3) : Color.brand)
                        .foregroundColor(.white)
                        .cornerRadius(10)
                    }
                    .disabled(isRunning || selectedAlgorithm.isEmpty)
                }
                .padding(.horizontal)

                // ── Results ───────────────────────────────────────────────
                if let result {
                    AlgorithmResultsView(result: result, isPublishing: $isPublishing) {
                        Task { await publishSchedule(result.schedule_id) }
                    }
                }

                Spacer(minLength: 20)
            }
            .padding(.vertical)
        }
        .background(Color(.systemGroupedBackground))
        .navigationTitle("Scheduler")
        .task { await loadAlgorithms() }
    }

    private func iconForAlgo(_ key: String) -> String {
        switch key {
        case "basic":          return "bolt"
        case "balanced", "balanced_hours": return "scale.3d"
        case "seniority":      return "medal"
        case "min_cost":       return "dollarsign.circle"
        default:               return "gearshape"
        }
    }

    private func loadAlgorithms() async {
        do { algorithms = try await AlgorithmAPI.listAlgorithms() } catch {}
    }

    private func generateFromTemplates() async {
        errorMessage = nil
        do {
            let r = try await AlgorithmAPI.generateFromTemplates(weekStart: weekStart)
            successBanner = "\(r.shifts_created) shift\(r.shifts_created == 1 ? "" : "s") generated from templates."
        } catch { errorMessage = error.localizedDescription }
    }

    private func runAlgorithm() async {
        guard !selectedAlgorithm.isEmpty else { return }
        isRunning = true; errorMessage = nil; successBanner = nil; result = nil
        do {
            // Step 1 — clear existing shifts for the week
            let weekEnd = DateHelper.addDays(6, to: weekStart)
            try await ShiftsAPI.deleteWeek(weekStart: weekStart, weekEnd: weekEnd)

            // Step 2 — populate shifts from templates
            _ = try await AlgorithmAPI.generateFromTemplates(weekStart: weekStart)

            // Step 3 — run the algorithm to fill assignments
            var params: [String: AnyCodable] = [
                "allow_overtime": AnyCodable(allowOvertime),
                "allow_same_day_double": AnyCodable(allowSameDayDouble),
            ]
            if budgetEnabled, let parsed = Double(budgetLimit), parsed > 0 {
                params["budget_limit"] = AnyCodable(parsed)
            }
            let payload = AlgorithmRunPayload(
                week_start: weekStart,
                algorithm: selectedAlgorithm,
                schedule_id: nil,
                params: params
            )
            result = try await AlgorithmAPI.runFull(payload: payload)
            if let r = result {
                successBanner = "Schedule generated — \(Int(r.stats.coverage_pct))% coverage"
            }
        } catch let e as APIError {
            errorMessage = e.errorDescription
        } catch {
            errorMessage = error.localizedDescription
        }
        isRunning = false
    }

    private func publishSchedule(_ scheduleId: String) async {
        isPublishing = true
        do {
            try await ScheduleAPI.publish(id: scheduleId)
            successBanner = "Schedule published! Workers have been notified."
        } catch { errorMessage = error.localizedDescription }
        isPublishing = false
    }
}

// MARK: - Results View

struct AlgorithmResultsView: View {
    let result: AlgorithmResultFull
    @Binding var isPublishing: Bool
    let onPublish: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 16) {

            // Stats grid
            LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible())], spacing: 10) {
                StatCard(title: "Coverage",
                         value: String(format: "%.0f%%", result.stats.coverage_pct),
                         icon: "chart.pie.fill",
                         color: result.stats.coverage_pct >= 80 ? .success : .warning)
                StatCard(title: "Slots Filled",
                         value: "\(result.stats.filled_shifts)/\(result.stats.total_shifts)",
                         icon: "calendar.badge.checkmark",
                         color: .info)
                let hasCost = result.stats.estimated_cost > 0
                StatCard(title: "Est. Cost",
                         value: String(format: "$%.0f", result.stats.estimated_cost),
                         icon: "dollarsign.circle.fill",
                         color: hasCost ? .success : .secondary)
                let ot = result.stats.overtime_hours ?? 0
                if ot > 0 {
                    StatCard(title: "Overtime",
                             value: String(format: "%.0fh", ot),
                             icon: "exclamationmark.triangle.fill",
                             color: .danger)
                } else {
                    StatCard(title: "Unassigned",
                             value: "\(result.stats.unassigned_shifts)",
                             icon: "person.crop.circle.badge.exclamationmark",
                             color: result.stats.unassigned_shifts > 0 ? .danger : .success)
                }
            }

            // Budget bar
            if let limit = result.stats.budget_limit, limit > 0 {
                VStack(alignment: .leading, spacing: 6) {
                    HStack {
                        Text("Budget").font(.caption).fontWeight(.medium)
                        Spacer()
                        Text(String(format: "$%.0f of $%.0f", result.stats.estimated_cost, limit))
                            .font(.caption2).foregroundColor(.secondary)
                    }
                    GeometryReader { geo in
                        ZStack(alignment: .leading) {
                            RoundedRectangle(cornerRadius: 4).fill(Color(.systemGray5)).frame(height: 6)
                            RoundedRectangle(cornerRadius: 4)
                                .fill(result.stats.estimated_cost > limit ? Color.red : Color.success)
                                .frame(width: geo.size.width * min(1, CGFloat(result.stats.estimated_cost / limit)), height: 6)
                        }
                    }.frame(height: 6)
                }
                .padding()
                .background(Color(.systemGray6))
                .cornerRadius(10)
            }

            // Warnings
            if let warnings = result.stats.warnings, !warnings.isEmpty {
                VStack(alignment: .leading, spacing: 6) {
                    Label("Warnings", systemImage: "exclamationmark.triangle.fill")
                        .font(.caption).fontWeight(.semibold).foregroundColor(.warning)
                    ForEach(warnings, id: \.self) { w in
                        HStack(alignment: .top, spacing: 6) {
                            Text("•").font(.caption2).foregroundColor(.warning)
                            Text(w).font(.caption).foregroundColor(.secondary)
                        }
                    }
                }
                .padding()
                .background(Color.warning.opacity(0.08))
                .cornerRadius(10)
            }

            // Schedule Preview
            if !result.shift_preview.isEmpty {
                SchedulePreviewView(shiftPreview: result.shift_preview)
            }

            // Hours distribution
            if let dist = result.stats.hours_distribution, !dist.isEmpty {
                VStack(alignment: .leading, spacing: 10) {
                    Label("Hours Distribution", systemImage: "person.2")
                        .font(.subheadline).fontWeight(.semibold)
                    ForEach(dist.sorted { $0.value > $1.value }, id: \.key) { name, hours in
                        HStack(spacing: 8) {
                            Text(name).font(.caption).foregroundColor(.secondary).frame(width: 110, alignment: .leading)
                            GeometryReader { geo in
                                ZStack(alignment: .leading) {
                                    RoundedRectangle(cornerRadius: 3).fill(Color(.systemGray5)).frame(height: 6)
                                    RoundedRectangle(cornerRadius: 3).fill(Color.brand)
                                        .frame(width: geo.size.width * min(1, CGFloat(hours / 40)), height: 6)
                                }
                            }.frame(height: 6)
                            Text(String(format: "%.0fh", hours))
                                .font(.caption2).fontWeight(.medium).foregroundColor(.secondary)
                                .frame(width: 28, alignment: .trailing)
                        }
                    }
                }
                .padding()
                .background(Color(.systemBackground))
                .cornerRadius(12)
            }

            // Publish
            Button(action: onPublish) {
                HStack {
                    if isPublishing { ProgressView().tint(.white) }
                    Label(isPublishing ? "Publishing…" : "Publish Schedule to Workers",
                          systemImage: "paperplane.fill")
                        .fontWeight(.semibold)
                }
                .frame(maxWidth: .infinity)
                .padding()
                .background(Color.success)
                .foregroundColor(.white)
                .cornerRadius(10)
            }
            .disabled(isPublishing)
        }
        .padding()
        .background(Color(.systemBackground))
        .cornerRadius(12)
        .padding(.horizontal)
    }
}

// MARK: - Schedule Preview (grouped by day, expandable)

private struct SchedulePreviewView: View {
    let shiftPreview: [ShiftPreviewItem]
    @State private var expandedDays: Set<String> = []
    @State private var expandedShifts: Set<String> = []

    private var byDay: [(date: String, shifts: [ShiftPreviewItem])] {
        var order: [String] = []
        var map: [String: [ShiftPreviewItem]] = [:]
        for s in shiftPreview {
            if map[s.date] == nil { order.append(s.date) }
            map[s.date, default: []].append(s)
        }
        return order.sorted().map { d in
            (date: d, shifts: (map[d] ?? []).sorted { $0.start_time < $1.start_time })
        }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack {
                Text("Schedule Preview").font(.subheadline).fontWeight(.semibold)
                Spacer()
                Text("\(shiftPreview.count) shifts").font(.caption).foregroundColor(.secondary)
            }
            .padding(.horizontal, 14).padding(.vertical, 10)
            Divider()

            ForEach(byDay, id: \.date) { entry in
                DaySection(
                    date: entry.date,
                    shifts: entry.shifts,
                    isExpanded: expandedDays.contains(entry.date),
                    expandedShifts: $expandedShifts,
                    onToggleDay: { toggleDay(entry.date) }
                )
                Divider()
            }
        }
        .background(Color(.systemBackground))
        .cornerRadius(12)
        .onAppear {
            // Expand all days by default
            expandedDays = Set(byDay.map(\.date))
        }
    }

    private func toggleDay(_ date: String) {
        if expandedDays.contains(date) { expandedDays.remove(date) }
        else { expandedDays.insert(date) }
    }
}

private struct DaySection: View {
    let date: String
    let shifts: [ShiftPreviewItem]
    let isExpanded: Bool
    @Binding var expandedShifts: Set<String>
    let onToggleDay: () -> Void

    private var filledSlots: Int { shifts.reduce(0) { $0 + $1.assigned_count } }
    private var totalSlots: Int  { shifts.reduce(0) { $0 + $1.required_count } }
    private var dayCoverage: Double { totalSlots > 0 ? Double(filledSlots) / Double(totalSlots) : 0 }

    var body: some View {
        VStack(spacing: 0) {
            // Day header
            Button(action: onToggleDay) {
                HStack(spacing: 8) {
                    Image(systemName: isExpanded ? "chevron.down" : "chevron.right")
                        .font(.caption2).foregroundColor(.secondary)
                    Text(DateHelper.formatAPIDate(date)).font(.caption).fontWeight(.semibold)
                    Text("· \(shifts.count) shift\(shifts.count == 1 ? "" : "s")")
                        .font(.caption2).foregroundColor(.secondary)
                    Spacer()
                    // Mini coverage bar
                    GeometryReader { geo in
                        ZStack(alignment: .leading) {
                            RoundedRectangle(cornerRadius: 2).fill(Color(.systemGray5)).frame(height: 4)
                            RoundedRectangle(cornerRadius: 2)
                                .fill(dayCoverage >= 1 ? Color.success : dayCoverage >= 0.5 ? Color.warning : Color.danger)
                                .frame(width: geo.size.width * CGFloat(dayCoverage), height: 4)
                        }
                    }.frame(width: 50, height: 4)
                    Text("\(filledSlots)/\(totalSlots)")
                        .font(.caption2).fontWeight(.medium)
                        .foregroundColor(dayCoverage >= 1 ? .success : dayCoverage >= 0.5 ? .warning : .danger)
                }
                .padding(.horizontal, 14).padding(.vertical, 9)
                .background(Color(.systemGray6).opacity(0.6))
            }
            .buttonStyle(.plain)

            if isExpanded {
                ForEach(shifts) { shift in
                    ShiftPreviewRow(
                        shift: shift,
                        isExpanded: expandedShifts.contains(shift.shift_id),
                        onToggle: {
                            if expandedShifts.contains(shift.shift_id) { expandedShifts.remove(shift.shift_id) }
                            else { expandedShifts.insert(shift.shift_id) }
                        }
                    )
                }
            }
        }
    }
}

private struct ShiftPreviewRow: View {
    let shift: ShiftPreviewItem
    let isExpanded: Bool
    let onToggle: () -> Void

    private var coverageColor: Color {
        shift.fully_covered ? .success : shift.assigned_count > 0 ? .warning : .danger
    }

    var body: some View {
        VStack(spacing: 0) {
            Button(action: onToggle) {
                HStack(spacing: 10) {
                    // Coverage icon
                    Image(systemName: shift.fully_covered ? "person.crop.circle.badge.checkmark" : "person.crop.circle.badge.xmark")
                        .font(.caption).foregroundColor(coverageColor).frame(width: 20)

                    VStack(alignment: .leading, spacing: 3) {
                        HStack(spacing: 6) {
                            Text(shift.title).font(.caption).fontWeight(.medium)
                            if let wt = shift.worker_type_name, !wt.isEmpty {
                                Text(wt + (shift.required_count > 1 ? " ×\(shift.required_count)" : ""))
                                    .font(.system(size: 9, weight: .semibold))
                                    .padding(.horizontal, 5).padding(.vertical, 2)
                                    .background(Color(.systemGray5)).cornerRadius(4)
                            }
                        }
                        HStack(spacing: 8) {
                            Label("\(DateHelper.formatTime(shift.start_time)) – \(DateHelper.formatTime(shift.end_time))", systemImage: "clock")
                                .font(.caption2).foregroundColor(.secondary)
                            if let loc = shift.location, !loc.isEmpty {
                                Label(loc, systemImage: "mappin").font(.caption2).foregroundColor(.secondary)
                            }
                        }
                        // Slot fill bar
                        HStack(spacing: 6) {
                            GeometryReader { geo in
                                ZStack(alignment: .leading) {
                                    RoundedRectangle(cornerRadius: 2).fill(Color(.systemGray5)).frame(height: 4)
                                    RoundedRectangle(cornerRadius: 2)
                                        .fill(coverageColor)
                                        .frame(width: geo.size.width * min(1, CGFloat(shift.assigned_count) / CGFloat(max(1, shift.required_count))), height: 4)
                                }
                            }.frame(width: 80, height: 4)
                            Text("\(shift.assigned_count)/\(shift.required_count) slots")
                                .font(.system(size: 9)).foregroundColor(coverageColor)
                            Text("· \(String(format: "%.1f", shift.hours))h")
                                .font(.system(size: 9)).foregroundColor(.secondary)
                        }
                    }

                    Spacer()

                    // Worker avatars or OPEN badge
                    if shift.worker_names.isEmpty {
                        Text("OPEN").font(.system(size: 9, weight: .bold)).foregroundColor(.danger)
                    } else {
                        HStack(spacing: -6) {
                            ForEach(shift.worker_names.prefix(3), id: \.self) { name in
                                Circle()
                                    .fill(Color.brand.opacity(0.15))
                                    .frame(width: 22, height: 22)
                                    .overlay(
                                        Text(String(name.prefix(1)))
                                            .font(.system(size: 9, weight: .bold))
                                            .foregroundColor(.brand)
                                    )
                                    .overlay(Circle().stroke(Color(.systemBackground), lineWidth: 1.5))
                            }
                            if shift.worker_names.count > 3 {
                                Circle()
                                    .fill(Color(.systemGray5))
                                    .frame(width: 22, height: 22)
                                    .overlay(Text("+\(shift.worker_names.count - 3)").font(.system(size: 8)).foregroundColor(.secondary))
                                    .overlay(Circle().stroke(Color(.systemBackground), lineWidth: 1.5))
                            }
                        }
                    }

                    Image(systemName: isExpanded ? "chevron.down" : "chevron.right")
                        .font(.caption2).foregroundColor(Color(.tertiaryLabel))
                }
                .padding(.horizontal, 14).padding(.vertical, 8)
                .background(shift.assigned_count == 0 ? Color.danger.opacity(0.04) : shift.fully_covered ? Color.clear : Color.warning.opacity(0.04))
            }
            .buttonStyle(.plain)

            // Expanded detail
            if isExpanded {
                VStack(alignment: .leading, spacing: 6) {
                    if !shift.worker_names.isEmpty {
                        Text("ASSIGNED").font(.system(size: 9, weight: .semibold)).foregroundColor(.secondary)
                        ForEach(shift.worker_names, id: \.self) { name in
                            HStack(spacing: 6) {
                                Image(systemName: "checkmark.circle.fill").font(.caption2).foregroundColor(.success)
                                Text(name).font(.caption)
                            }
                        }
                    } else {
                        Text("No workers assigned — needs \(shift.required_count) \(shift.required_count == 1 ? "person" : "people")")
                            .font(.caption).foregroundColor(.danger)
                    }
                    if !shift.fully_covered {
                        HStack(spacing: 6) {
                            Image(systemName: "exclamationmark.circle").font(.caption2).foregroundColor(.warning)
                            Text("\(shift.required_count - shift.assigned_count) slot\(shift.required_count - shift.assigned_count > 1 ? "s" : "") still open")
                                .font(.caption2).foregroundColor(.warning)
                        }
                    }
                }
                .padding(.horizontal, 44)
                .padding(.vertical, 8)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(Color(.systemGray6).opacity(0.5))
            }
            Divider().padding(.leading, 44)
        }
    }
}
