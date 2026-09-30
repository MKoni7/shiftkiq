import SwiftUI

struct AvailabilityView: View {
    @State private var slots: [DaySlot] = (0..<7).map { DaySlot(dayOfWeek: $0) }
    @State private var isLoading = true
    @State private var isSaving = false
    @State private var errorMessage: String?
    @State private var successMessage: String?
    @State private var weekStart = DateHelper.weekStart()

    struct DaySlot: Identifiable {
        let id = UUID()
        var dayOfWeek: Int
        var isEnabled: Bool = false
        var startTime: String = "09:00"
        var endTime: String = "17:00"
    }

    let timeOptions: [String] = {
        var times: [String] = []
        for hour in 0..<24 {
            for minute in stride(from: 0, to: 60, by: 30) {
                times.append(String(format: "%02d:%02d", hour, minute))
            }
        }
        return times
    }()

    var body: some View {
        NavigationStack {
            if isLoading {
                LoadingView()
            } else {
                Form {
                    if let errorMessage {
                        Section { ErrorBanner(message: errorMessage) { self.errorMessage = nil } }
                    }
                    if let successMessage {
                        Section {
                            HStack {
                                Image(systemName: "checkmark.circle.fill")
                                    .foregroundColor(.success)
                                Text(successMessage)
                                    .foregroundColor(.success)
                            }
                        }
                    }

                    Section("Week of \(DateHelper.formatAPIDate(weekStart))") {
                        HStack {
                            Button {
                                weekStart = DateHelper.addWeeks(-1, to: weekStart)
                                Task { await loadData() }
                            } label: {
                                Image(systemName: "chevron.left")
                            }
                            Spacer()
                            Text("Navigate Weeks")
                                .font(.caption)
                                .foregroundColor(.secondary)
                            Spacer()
                            Button {
                                weekStart = DateHelper.addWeeks(1, to: weekStart)
                                Task { await loadData() }
                            } label: {
                                Image(systemName: "chevron.right")
                            }
                        }
                    }

                    ForEach($slots) { $slot in
                        Section {
                            Toggle(DateHelper.fullDayName(for: slot.dayOfWeek), isOn: $slot.isEnabled)
                                .tint(.brand)

                            if slot.isEnabled {
                                Picker("Start", selection: $slot.startTime) {
                                    ForEach(timeOptions, id: \.self) { time in
                                        Text(DateHelper.formatTime(time)).tag(time)
                                    }
                                }
                                Picker("End", selection: $slot.endTime) {
                                    ForEach(timeOptions, id: \.self) { time in
                                        Text(DateHelper.formatTime(time)).tag(time)
                                    }
                                }

                                let hours = calculateHours(start: slot.startTime, end: slot.endTime)
                                Text("\(String(format: "%.1f", hours)) hours")
                                    .font(.caption)
                                    .foregroundColor(.secondary)
                            }
                        }
                    }

                    Section {
                        HStack(spacing: 12) {
                            Button {
                                Task { await loadTemplate() }
                            } label: {
                                Label("Load Template", systemImage: "arrow.down.doc")
                                    .font(.subheadline)
                            }

                            Spacer()

                            Button {
                                Task { await saveTemplate() }
                            } label: {
                                Label("Save Template", systemImage: "arrow.up.doc")
                                    .font(.subheadline)
                            }
                        }

                        Button {
                            Task { await saveAvailability() }
                        } label: {
                            HStack {
                                if isSaving { ProgressView().tint(.white) }
                                Text("Save Availability")
                                    .fontWeight(.semibold)
                            }
                            .frame(maxWidth: .infinity)
                            .padding()
                            .background(Color.brand)
                            .foregroundColor(.white)
                            .cornerRadius(10)
                        }
                        .listRowInsets(EdgeInsets())
                        .listRowBackground(Color.clear)
                    }
                }
                .navigationTitle("Availability")
                .refreshable { await loadData() }
            }
        }
        .task { await loadData() }
    }

    private func loadData() async {
        isLoading = true
        successMessage = nil
        do {
            let availability = try await AvailabilityAPI.getMy(weekStart: weekStart)
            // Reset slots
            var newSlots = (0..<7).map { DaySlot(dayOfWeek: $0) }
            for avail in availability {
                if avail.day_of_week >= 0 && avail.day_of_week < 7 {
                    newSlots[avail.day_of_week].isEnabled = true
                    newSlots[avail.day_of_week].startTime = String(avail.start_time.prefix(5))
                    newSlots[avail.day_of_week].endTime = String(avail.end_time.prefix(5))
                }
            }
            slots = newSlots
        } catch {
            // Fresh week, use defaults
        }
        isLoading = false
    }

    private func loadTemplate() async {
        do {
            let templateSlots = try await AvailabilityAPI.getTemplate()
            var newSlots = (0..<7).map { DaySlot(dayOfWeek: $0) }
            for t in templateSlots {
                if t.day_of_week >= 0 && t.day_of_week < 7 && t.is_available {
                    newSlots[t.day_of_week].isEnabled = true
                    newSlots[t.day_of_week].startTime = String(t.start_time.prefix(5))
                    newSlots[t.day_of_week].endTime = String(t.end_time.prefix(5))
                }
            }
            slots = newSlots
            successMessage = "Template loaded"
        } catch {
            errorMessage = "Failed to load template"
        }
    }

    private func saveTemplate() async {
        do {
            let templateSlots = slots.map { slot in
                AvailabilityTemplateSlot(
                    day_of_week: slot.dayOfWeek,
                    start_time: slot.startTime,
                    end_time: slot.endTime,
                    is_available: slot.isEnabled
                )
            }
            try await AvailabilityAPI.saveTemplate(slots: templateSlots)
            successMessage = "Template saved"
        } catch {
            errorMessage = "Failed to save template"
        }
    }

    private func saveAvailability() async {
        isSaving = true
        errorMessage = nil
        do {
            let activeSlots = slots.filter { $0.isEnabled }.map { slot in
                AvailabilitySlot(day_of_week: slot.dayOfWeek, start_time: slot.startTime, end_time: slot.endTime)
            }
            try await AvailabilityAPI.submit(payload: AvailabilitySubmitPayload(week_start: weekStart, slots: activeSlots))
            successMessage = "Availability saved!"
        } catch let error as APIError {
            errorMessage = error.errorDescription
        } catch {
            errorMessage = error.localizedDescription
        }
        isSaving = false
    }

    private func calculateHours(start: String, end: String) -> Double {
        let startParts = start.split(separator: ":").compactMap { Double($0) }
        let endParts = end.split(separator: ":").compactMap { Double($0) }
        guard startParts.count >= 2, endParts.count >= 2 else { return 0 }
        var hours = (endParts[0] + endParts[1] / 60) - (startParts[0] + startParts[1] / 60)
        if hours < 0 { hours += 24 }
        return hours
    }
}
