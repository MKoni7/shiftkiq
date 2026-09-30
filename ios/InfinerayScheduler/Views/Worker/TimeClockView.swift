import SwiftUI
import CoreLocation

// MARK: - Location helper (single-shot)
private final class LocationHelper: NSObject, CLLocationManagerDelegate {
    private let manager = CLLocationManager()
    private var continuation: CheckedContinuation<CLLocation, Error>?

    override init() {
        super.init()
        manager.delegate = self
        manager.desiredAccuracy = kCLLocationAccuracyBest
    }

    func requestLocation() async throws -> CLLocation {
        try await withCheckedThrowingContinuation { cont in
            self.continuation = cont
            switch manager.authorizationStatus {
            case .notDetermined:
                manager.requestWhenInUseAuthorization()
                // will call locationManagerDidChangeAuthorization after
            case .authorizedWhenInUse, .authorizedAlways:
                manager.requestLocation()
            default:
                cont.resume(throwing: LocationError.denied)
            }
        }
    }

    func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        guard let loc = locations.first else { return }
        continuation?.resume(returning: loc)
        continuation = nil
    }

    func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {
        continuation?.resume(throwing: error)
        continuation = nil
    }

    func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
        switch manager.authorizationStatus {
        case .authorizedWhenInUse, .authorizedAlways:
            manager.requestLocation()
        case .denied, .restricted:
            continuation?.resume(throwing: LocationError.denied)
            continuation = nil
        default:
            break
        }
    }

    enum LocationError: LocalizedError {
        case denied
        var errorDescription: String? { "Location access is required to clock in. Enable it in Settings." }
    }
}

struct TimeClockView: View {
    @State private var active: TimeClockEntry?
    @State private var history: [TimeClockEntry] = []
    @State private var geofence: GeofenceSettings?
    @State private var isLoading = true
    @State private var isClocking = false
    @State private var elapsed = ""
    @State private var timer: Timer?
    @State private var clockError: String?

    // Retain location helper for the view's lifetime
    @State private var locationHelper = LocationHelper()

    var body: some View {
        ScrollView {
            VStack(spacing: 20) {
                // Geofence notice
                if geofence?.enabled == true {
                    HStack(spacing: 8) {
                        Image(systemName: "location.fill")
                            .font(.caption)
                        Text("Location verification required — you must be at the store to clock in.")
                            .font(.caption)
                    }
                    .foregroundColor(.blue)
                    .padding(.horizontal, 14)
                    .padding(.vertical, 10)
                    .background(.blue.opacity(0.08))
                    .clipShape(RoundedRectangle(cornerRadius: 10))
                    .padding(.horizontal)
                }

                // Error banner
                if let err = clockError {
                    HStack(spacing: 8) {
                        Image(systemName: "exclamationmark.triangle.fill")
                            .font(.caption)
                        Text(err)
                            .font(.caption)
                    }
                    .foregroundColor(.red)
                    .padding(.horizontal, 14)
                    .padding(.vertical, 10)
                    .background(.red.opacity(0.08))
                    .clipShape(RoundedRectangle(cornerRadius: 10))
                    .padding(.horizontal)
                }

                // Clock card
                VStack(spacing: 16) {
                    if let active {
                        HStack(spacing: 6) {
                            Circle()
                                .fill(.green)
                                .frame(width: 8, height: 8)
                            Text("Clocked In")
                                .font(.subheadline.weight(.medium))
                                .foregroundColor(.green)
                        }
                        .padding(.horizontal, 16)
                        .padding(.vertical, 8)
                        .background(.green.opacity(0.1))
                        .clipShape(Capsule())

                        Text(elapsed)
                            .font(.system(size: 48, weight: .bold, design: .rounded))
                            .monospacedDigit()

                        if let title = active.shift_title {
                            Text(title)
                                .font(.subheadline)
                                .foregroundColor(.secondary)
                        }

                        Button {
                            Task { await clockOut() }
                        } label: {
                            Label("Clock Out", systemImage: "stop.fill")
                                .font(.headline)
                                .frame(maxWidth: .infinity)
                                .padding(.vertical, 14)
                        }
                        .buttonStyle(.borderedProminent)
                        .tint(.red)
                        .disabled(isClocking)
                    } else {
                        Image(systemName: "clock")
                            .font(.system(size: 40))
                            .foregroundColor(.secondary)

                        Text("Not Clocked In")
                            .font(.headline)
                            .foregroundColor(.secondary)

                        Button {
                            Task { await clockIn() }
                        } label: {
                            Label(
                                isClocking ? "Verifying location…" : "Clock In",
                                systemImage: geofence?.enabled == true ? "location.fill" : "play.fill"
                            )
                            .font(.headline)
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 14)
                        }
                        .buttonStyle(.borderedProminent)
                        .tint(.green)
                        .disabled(isClocking)
                    }
                }
                .padding(24)
                .background(.regularMaterial)
                .clipShape(RoundedRectangle(cornerRadius: 16))
                .padding(.horizontal)

                // Week stats
                HStack(spacing: 12) {
                    TimeClockStatCard(
                        value: String(format: "%.1f", weekHours),
                        unit: "h",
                        label: "This Week"
                    )
                    TimeClockStatCard(
                        value: "\(history.count)",
                        unit: "",
                        label: "Entries"
                    )
                    TimeClockStatCard(
                        value: "\(history.filter { $0.status == "approved" }.count)",
                        unit: "",
                        label: "Approved"
                    )
                }
                .padding(.horizontal)

                // History
                VStack(alignment: .leading, spacing: 0) {
                    Text("This Week")
                        .font(.headline)
                        .padding(.horizontal)
                        .padding(.bottom, 8)

                    if history.isEmpty {
                        Text("No entries this week")
                            .font(.subheadline)
                            .foregroundColor(.secondary)
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 32)
                    } else {
                        ForEach(history) { entry in
                            EntryRow(entry: entry)
                            if entry.id != history.last?.id {
                                Divider().padding(.leading, 16)
                            }
                        }
                    }
                }
                .padding(.vertical, 12)
                .background(.regularMaterial)
                .clipShape(RoundedRectangle(cornerRadius: 12))
                .padding(.horizontal)
            }
            .padding(.vertical)
        }
        .navigationTitle("Time Clock")
        .refreshable { await load() }
        .task { await load() }
        .onDisappear { timer?.invalidate() }
    }

    private var weekHours: Double {
        history.compactMap(\.total_hours).reduce(0, +)
    }

    private func load() async {
        isLoading = true
        defer { isLoading = false }

        do {
            async let activeResult = TimeClockAPI.active()
            async let geofenceResult = TimeClockAPI.geofence()
            active = try await activeResult
            geofence = try? await geofenceResult

            let cal = Calendar.current
            let now = Date()
            let weekday = cal.component(.weekday, from: now)
            let daysFromMonday = (weekday + 5) % 7
            let monday = cal.date(byAdding: .day, value: -daysFromMonday, to: now)!
            let sunday = cal.date(byAdding: .day, value: 6, to: monday)!
            let fmt = DateFormatter()
            fmt.dateFormat = "yyyy-MM-dd"
            history = try await TimeClockAPI.myEntries(start: fmt.string(from: monday), end: fmt.string(from: sunday))
            startTimer()
        } catch {
            print("TimeClockView load error: \(error)")
        }
    }

    private func startTimer() {
        timer?.invalidate()
        guard let a = active, let clockIn = ISO8601DateFormatter().date(from: a.clock_in) ?? parseDateTime(a.clock_in) else { return }
        timer = Timer.scheduledTimer(withTimeInterval: 1, repeats: true) { _ in
            let interval = Date().timeIntervalSince(clockIn)
            let h = Int(interval) / 3600
            let m = (Int(interval) % 3600) / 60
            let s = Int(interval) % 60
            elapsed = String(format: "%d:%02d:%02d", h, m, s)
        }
        timer?.fire()
    }

    private func parseDateTime(_ str: String) -> Date? {
        let f = DateFormatter()
        f.dateFormat = "yyyy-MM-dd'T'HH:mm:ss.SSSSSS"
        return f.date(from: str) ?? {
            f.dateFormat = "yyyy-MM-dd'T'HH:mm:ss"
            return f.date(from: str)
        }()
    }

    private func clockIn() async {
        isClocking = true
        clockError = nil
        defer { isClocking = false }
        do {
            var lat: Double? = nil
            var lng: Double? = nil
            if geofence?.enabled == true {
                let loc = try await locationHelper.requestLocation()
                lat = loc.coordinate.latitude
                lng = loc.coordinate.longitude
            }
            active = try await TimeClockAPI.clockIn(latitude: lat, longitude: lng)
            startTimer()
        } catch {
            clockError = error.localizedDescription
        }
    }

    private func clockOut() async {
        isClocking = true
        defer { isClocking = false }
        do {
            _ = try await TimeClockAPI.clockOut()
            active = nil
            timer?.invalidate()
            elapsed = ""
            await load()
        } catch {
            print("Clock out error: \(error)")
        }
    }
}

private struct TimeClockStatCard: View {
    let value: String
    let unit: String
    let label: String

    var body: some View {
        VStack(spacing: 4) {
            HStack(alignment: .firstTextBaseline, spacing: 1) {
                Text(value).font(.title2.bold())
                if !unit.isEmpty {
                    Text(unit).font(.subheadline).foregroundColor(.secondary)
                }
            }
            Text(label).font(.caption).foregroundColor(.secondary)
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 12)
        .background(.regularMaterial)
        .clipShape(RoundedRectangle(cornerRadius: 10))
    }
}

private struct EntryRow: View {
    let entry: TimeClockEntry

    var body: some View {
        HStack {
            RoundedRectangle(cornerRadius: 2)
                .fill(statusColor)
                .frame(width: 3, height: 36)

            VStack(alignment: .leading, spacing: 2) {
                Text(formatClockIn)
                    .font(.subheadline.weight(.medium))
                if let hours = entry.total_hours {
                    Text(String(format: "%.1fh", hours))
                        .font(.caption)
                        .foregroundColor(.secondary)
                } else {
                    Text("In progress")
                        .font(.caption)
                        .foregroundColor(.green)
                }
            }

            Spacer()

            Text(statusLabel)
                .font(.caption.weight(.medium))
                .foregroundColor(statusColor)
                .padding(.horizontal, 8)
                .padding(.vertical, 3)
                .background(statusColor.opacity(0.1))
                .clipShape(Capsule())
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 6)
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

    private var formatClockIn: String {
        let f = DateFormatter()
        f.dateFormat = "yyyy-MM-dd'T'HH:mm:ss.SSSSSS"
        if let d = f.date(from: entry.clock_in) ?? {
            f.dateFormat = "yyyy-MM-dd'T'HH:mm:ss"
            return f.date(from: entry.clock_in)
        }() {
            let df = DateFormatter()
            df.dateFormat = "EEE, MMM d — h:mm a"
            return df.string(from: d)
        }
        return entry.clock_in
    }
}
