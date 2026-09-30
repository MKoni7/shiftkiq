import SwiftUI

struct TimesheetView: View {
    @State private var tab = 0
    @State private var activeNow: [TimeClockEntry] = []
    @State private var entries: [TimeClockEntry] = []
    @State private var summary: [TimeClockSummary] = []
    @State private var weekStart = mondayOfWeek(Date())
    @State private var isLoading = false

    var body: some View {
        VStack(spacing: 0) {
            Picker("View", selection: $tab) {
                Text("Live").tag(0)
                Text("Entries").tag(1)
                Text("Summary").tag(2)
            }
            .pickerStyle(.segmented)
            .padding()

            ScrollView {
                switch tab {
                case 0: liveTab
                case 1: entriesTab
                case 2: summaryTab
                default: EmptyView()
                }
            }
        }
        .navigationTitle("Time Clock")
        .task { await load() }
        .onChange(of: tab) { _ in Task { await load() } }
        .onChange(of: weekStart) { _ in Task { await load() } }
    }

    // MARK: - Live Tab

    private var liveTab: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(spacing: 8) {
                Circle().fill(.green).frame(width: 8, height: 8)
                Text("Currently Clocked In (\(activeNow.count))")
                    .font(.headline)
            }
            .padding(.horizontal)
            .padding(.top, 4)

            if activeNow.isEmpty {
                Text("No one is currently clocked in")
                    .foregroundColor(.secondary)
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 40)
            } else {
                ForEach(activeNow) { entry in
                    HStack {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(entry.user_name ?? "Unknown")
                                .font(.subheadline.weight(.medium))
                            Text("Since \(formatTime(entry.clock_in))")
                                .font(.caption)
                                .foregroundColor(.secondary)
                        }
                        Spacer()
                        Text("Active")
                            .font(.caption.weight(.medium))
                            .foregroundColor(.green)
                            .padding(.horizontal, 8)
                            .padding(.vertical, 3)
                            .background(.green.opacity(0.1))
                            .clipShape(Capsule())
                    }
                    .padding(.horizontal)
                    .padding(.vertical, 6)
                }
            }
        }
    }

    // MARK: - Entries Tab

    private var entriesTab: some View {
        VStack(spacing: 12) {
            weekNavigator
            if entries.isEmpty {
                Text("No entries for this period")
                    .foregroundColor(.secondary)
                    .padding(.vertical, 40)
            } else {
                ForEach(entries) { entry in
                    EntryCard(entry: entry, onApprove: {
                        Task { await approve(entry.id) }
                    }, onFlag: {
                        Task { await flag(entry.id) }
                    })
                }
            }
        }
        .padding(.horizontal)
    }

    // MARK: - Summary Tab

    private var summaryTab: some View {
        VStack(spacing: 12) {
            weekNavigator
            if summary.isEmpty {
                Text("No data for this week")
                    .foregroundColor(.secondary)
                    .padding(.vertical, 40)
            } else {
                ForEach(summary) { row in
                    VStack(spacing: 6) {
                        HStack {
                            Text(row.user_name).font(.subheadline.weight(.medium))
                            Spacer()
                            Text(String(format: "%.1fh actual", row.actual_hours))
                                .font(.subheadline.weight(.semibold))
                        }
                        HStack {
                            Text(String(format: "%.1fh scheduled", row.scheduled_hours))
                                .font(.caption)
                                .foregroundColor(.secondary)
                            Spacer()
                            Text(String(format: "%@%.1fh", row.variance >= 0 ? "+" : "", row.variance))
                                .font(.caption.weight(.medium))
                                .foregroundColor(row.variance >= 0 ? .green : .red)
                        }
                        ProgressView(value: min(row.actual_hours, row.scheduled_hours > 0 ? row.scheduled_hours : 40), total: max(row.scheduled_hours, 1))
                            .tint(row.variance < -2 ? .red : .blue)
                    }
                    .padding()
                    .background(.regularMaterial)
                    .clipShape(RoundedRectangle(cornerRadius: 10))
                }
            }
        }
        .padding(.horizontal)
    }

    // MARK: - Helpers

    private var weekNavigator: some View {
        HStack {
            Button { weekStart = Calendar.current.date(byAdding: .day, value: -7, to: weekStart)! } label: {
                Image(systemName: "chevron.left")
            }
            Spacer()
            Text(weekLabel)
                .font(.subheadline.weight(.medium))
            Spacer()
            Button { weekStart = Calendar.current.date(byAdding: .day, value: 7, to: weekStart)! } label: {
                Image(systemName: "chevron.right")
            }
        }
        .padding(.vertical, 4)
    }

    private var weekLabel: String {
        let end = Calendar.current.date(byAdding: .day, value: 6, to: weekStart)!
        let f = DateFormatter()
        f.dateFormat = "MMM d"
        let f2 = DateFormatter()
        f2.dateFormat = "MMM d, yyyy"
        return "\(f.string(from: weekStart)) – \(f2.string(from: end))"
    }

    private func load() async {
        isLoading = true
        defer { isLoading = false }
        let fmt = DateFormatter()
        fmt.dateFormat = "yyyy-MM-dd"
        let s = fmt.string(from: weekStart)
        let e = fmt.string(from: Calendar.current.date(byAdding: .day, value: 6, to: weekStart)!)
        do {
            if tab == 0 {
                activeNow = try await TimeClockAPI.teamActive()
            } else if tab == 1 {
                entries = try await TimeClockAPI.teamEntries(start: s, end: e)
            } else {
                summary = try await TimeClockAPI.teamSummary(weekStart: s)
            }
        } catch {
            print("TimesheetView load error: \(error)")
        }
    }

    private func approve(_ id: String) async {
        do {
            _ = try await TimeClockAPI.approve(id: id)
            await load()
        } catch {
            print("Approve error: \(error)")
        }
    }

    private func flag(_ id: String) async {
        do {
            _ = try await TimeClockAPI.flag(id: id)
            await load()
        } catch {
            print("Flag error: \(error)")
        }
    }

    private func formatTime(_ str: String) -> String {
        let f = DateFormatter()
        f.dateFormat = "yyyy-MM-dd'T'HH:mm:ss.SSSSSS"
        if let d = f.date(from: str) ?? {
            f.dateFormat = "yyyy-MM-dd'T'HH:mm:ss"
            return f.date(from: str)
        }() {
            let df = DateFormatter()
            df.dateFormat = "h:mm a"
            return df.string(from: d)
        }
        return str
    }

    private static func mondayOfWeek(_ date: Date) -> Date {
        let cal = Calendar.current
        let weekday = cal.component(.weekday, from: date)
        let daysFromMonday = (weekday + 5) % 7
        return cal.date(byAdding: .day, value: -daysFromMonday, to: date)!
    }
}

private func mondayOfWeek(_ date: Date) -> Date {
    let cal = Calendar.current
    let weekday = cal.component(.weekday, from: date)
    let daysFromMonday = (weekday + 5) % 7
    return cal.date(byAdding: .day, value: -daysFromMonday, to: date)!
}

// MARK: - Entry Card

private struct EntryCard: View {
    let entry: TimeClockEntry
    let onApprove: () -> Void
    let onFlag: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack {
                Text(entry.user_name ?? "Unknown")
                    .font(.subheadline.weight(.medium))
                Spacer()
                Text(statusLabel)
                    .font(.caption.weight(.medium))
                    .foregroundColor(statusColor)
                    .padding(.horizontal, 8)
                    .padding(.vertical, 3)
                    .background(statusColor.opacity(0.1))
                    .clipShape(Capsule())
            }
            HStack {
                Text(formatDate(entry.clock_in))
                    .font(.caption)
                    .foregroundColor(.secondary)
                Spacer()
                if let hours = entry.total_hours {
                    Text(String(format: "%.1fh", hours))
                        .font(.caption.weight(.semibold))
                }
            }
            if entry.status == "clocked_out" {
                HStack(spacing: 8) {
                    Button { onApprove() } label: {
                        Label("Approve", systemImage: "checkmark.circle")
                            .font(.caption)
                    }
                    .buttonStyle(.bordered)
                    .tint(.green)

                    Button { onFlag() } label: {
                        Label("Flag", systemImage: "flag")
                            .font(.caption)
                    }
                    .buttonStyle(.bordered)
                    .tint(.red)
                }
                .padding(.top, 4)
            }
        }
        .padding()
        .background(.regularMaterial)
        .clipShape(RoundedRectangle(cornerRadius: 10))
    }

    private var statusColor: Color {
        switch entry.status {
        case "clocked_in": return .green
        case "approved": return .blue
        case "flagged": return .red
        default: return .orange
        }
    }

    private var statusLabel: String {
        switch entry.status {
        case "clocked_in": return "Active"
        case "clocked_out": return "Pending"
        default: return entry.status.capitalized
        }
    }

    private func formatDate(_ str: String) -> String {
        let f = DateFormatter()
        f.dateFormat = "yyyy-MM-dd'T'HH:mm:ss.SSSSSS"
        if let d = f.date(from: str) ?? {
            f.dateFormat = "yyyy-MM-dd'T'HH:mm:ss"
            return f.date(from: str)
        }() {
            let df = DateFormatter()
            df.dateFormat = "EEE, MMM d — h:mm a"
            return df.string(from: d)
        }
        return str
    }
}
