import SwiftUI

struct ReportsView: View {
    @State private var shifts: [Shift] = []
    @State private var workerTypes: [WorkerType] = []
    @State private var weekStart = DateHelper.weekStart()
    @State private var isLoading = true

    private var totalShifts: Int { shifts.count }
    private var filledShifts: Int { shifts.filter { $0.assigned_to != nil }.count }
    private var coveragePct: Int {
        guard totalShifts > 0 else { return 0 }
        return Int(Double(filledShifts) / Double(totalShifts) * 100)
    }
    private var totalHours: Double {
        shifts.reduce(0) { $0 + $1.duration_hours }
    }
    private var estCost: Double {
        // Simplified - ideally would use per-worker rates
        shifts.reduce(0) { $0 + $1.duration_hours * 15 }
    }

    // Hours per worker
    private var hoursPerWorker: [(String, Double)] {
        var dict: [String: Double] = [:]
        for shift in shifts where shift.assigned_worker_name != nil {
            dict[shift.assigned_worker_name!, default: 0] += shift.duration_hours
        }
        return dict.sorted { $0.value > $1.value }
    }

    // Shifts per type
    private var shiftsPerType: [(String, String, Int)] {
        var dict: [String: (color: String, count: Int)] = [:]
        for shift in shifts {
            let name = shift.worker_type_name ?? "Unknown"
            let color = shift.worker_type_color ?? "6366f1"
            dict[name, default: (color, 0)].count += 1
        }
        return dict.map { ($0.key, $0.value.color, $0.value.count) }.sorted { $0.2 > $1.2 }
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 20) {
                // Week nav
                HStack {
                    Button {
                        weekStart = DateHelper.addWeeks(-1, to: weekStart)
                        Task { await loadData() }
                    } label: {
                        Image(systemName: "chevron.left")
                    }
                    Spacer()
                    Text("Week of \(DateHelper.formatAPIDate(weekStart))")
                        .font(.headline)
                    Spacer()
                    Button {
                        weekStart = DateHelper.addWeeks(1, to: weekStart)
                        Task { await loadData() }
                    } label: {
                        Image(systemName: "chevron.right")
                    }
                }
                .padding(.horizontal)

                // KPIs
                LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible())], spacing: 12) {
                    StatCard(title: "Coverage", value: "\(coveragePct)%", icon: "chart.pie.fill", color: coveragePct >= 80 ? .success : .warning)
                    StatCard(title: "Total Shifts", value: "\(totalShifts)", icon: "calendar", color: .info)
                    StatCard(title: "Est. Labour Cost", value: String(format: "$%.0f", estCost), icon: "dollarsign.circle.fill", color: .success)
                    StatCard(title: "Total Hours", value: String(format: "%.0f", totalHours), icon: "clock.fill", color: .brand)
                }
                .padding(.horizontal)

                // Hours per Worker
                if !hoursPerWorker.isEmpty {
                    VStack(alignment: .leading, spacing: 12) {
                        Text("Hours per Worker")
                            .font(.headline)
                            .padding(.horizontal)

                        ForEach(hoursPerWorker, id: \.0) { name, hours in
                            HStack {
                                Text(name)
                                    .font(.subheadline)
                                    .frame(width: 100, alignment: .leading)
                                GeometryReader { geo in
                                    let maxHours = hoursPerWorker.first?.1 ?? 1
                                    RoundedRectangle(cornerRadius: 4)
                                        .fill(Color.brand)
                                        .frame(width: max(geo.size.width * CGFloat(hours / maxHours), 4))
                                }
                                .frame(height: 20)
                                Text(String(format: "%.1fh", hours))
                                    .font(.caption)
                                    .foregroundColor(.secondary)
                                    .frame(width: 40)
                            }
                            .padding(.horizontal)
                        }
                    }
                    .padding()
                    .background(Color(.systemBackground))
                    .cornerRadius(12)
                    .padding(.horizontal)
                }

                // Shifts by Type
                if !shiftsPerType.isEmpty {
                    VStack(alignment: .leading, spacing: 12) {
                        Text("Shifts by Worker Type")
                            .font(.headline)
                            .padding(.horizontal)

                        ForEach(shiftsPerType, id: \.0) { name, color, count in
                            HStack {
                                Circle().fill(Color(hex: color)).frame(width: 10, height: 10)
                                Text(name)
                                    .font(.subheadline)
                                Spacer()
                                Text("\(count) shifts")
                                    .font(.caption)
                                    .foregroundColor(.secondary)
                            }
                            .padding(.horizontal)
                        }
                    }
                    .padding()
                    .background(Color(.systemBackground))
                    .cornerRadius(12)
                    .padding(.horizontal)
                }
            }
            .padding(.vertical)
        }
        .background(Color(.systemGroupedBackground))
        .navigationTitle("Reports")
        .refreshable { await loadData() }
        .task { await loadData() }
    }

    private func loadData() async {
        isLoading = true
        let weekEnd = DateHelper.addWeeks(1, to: weekStart)
        do {
            shifts = try await ShiftsAPI.list(weekStart: weekStart, weekEnd: weekEnd)
        } catch { }
        isLoading = false
    }
}
