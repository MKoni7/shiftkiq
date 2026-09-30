import SwiftUI

struct TeamAvailabilityView: View {
    @State private var response: OrgAvailabilityResponse?
    @State private var weekStart = DateHelper.weekStart()
    @State private var isLoading = true
    @State private var errorMessage: String?
    @State private var editContext: EditContext?
    @State private var copiedSlots: [OrgAvailabilityEntry] = []
    @State private var copiedFromName: String?

    let dayNames = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]

    struct EditContext: Identifiable {
        let id: String
        let name: String
        let currentSlots: [OrgAvailabilityEntry]
        let weekStart: String
    }

    private var workerGroups: [(id: String, name: String, slots: [OrgAvailabilityEntry])] {
        guard let response else { return [] }
        var map: [String: (name: String, slots: [OrgAvailabilityEntry])] = [:]
        for entry in response.availability {
            if map[entry.worker_id] == nil {
                map[entry.worker_id] = (name: entry.worker_name, slots: [])
            }
            map[entry.worker_id]!.slots.append(entry)
        }
        for missing in response.workers_without_availability {
            if map[missing.id] == nil {
                map[missing.id] = (name: missing.name, slots: [])
            }
        }
        return map.map { (id: $0.key, name: $0.value.name, slots: $0.value.slots) }
            .sorted { $0.name < $1.name }
    }

    var body: some View {
        VStack(spacing: 0) {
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
            .padding()
            .background(Color(.systemBackground))

            if isLoading {
                LoadingView()
            } else if let msg = errorMessage {
                VStack {
                    ErrorBanner(message: msg) { errorMessage = nil }
                    Spacer()
                }
                .padding()
            } else {
                ScrollView {
                    VStack(alignment: .leading, spacing: 12) {
                        if workerGroups.isEmpty {
                            EmptyStateView(
                                icon: "person.3",
                                title: "No Workers",
                                message: "Add workers to see their availability"
                            )
                        } else {
                            Text("Tap to edit · Hold to copy")
                                .font(.caption)
                                .foregroundColor(.secondary)
                                .padding(.horizontal)

                            ForEach(workerGroups, id: \.id) { worker in
                                WorkerAvailabilityRow(
                                    name: worker.name,
                                    slots: worker.slots,
                                    dayNames: dayNames
                                )
                                .contentShape(Rectangle())
                                .onTapGesture {
                                    editContext = EditContext(
                                        id: worker.id,
                                        name: worker.name,
                                        currentSlots: worker.slots,
                                        weekStart: weekStart
                                    )
                                }
                                .contextMenu {
                                    Button {
                                        editContext = EditContext(
                                            id: worker.id,
                                            name: worker.name,
                                            currentSlots: worker.slots,
                                            weekStart: weekStart
                                        )
                                    } label: {
                                        Label("Edit Availability", systemImage: "pencil")
                                    }
                                    Button {
                                        copiedSlots = worker.slots
                                        copiedFromName = worker.name
                                    } label: {
                                        Label("Copy Availability", systemImage: "doc.on.doc")
                                    }
                                }
                            }
                        }
                    }
                    .padding(.vertical)
                }
            }
        }
        .background(Color(.systemGroupedBackground))
        .navigationTitle("Team Availability")
        .task { await loadData() }
        .refreshable { await loadData() }
        .sheet(item: $editContext) { ctx in
            ManagerEditAvailabilitySheet(
                workerId: ctx.id,
                workerName: ctx.name,
                weekStart: ctx.weekStart,
                initialSlots: ctx.currentSlots,
                copiedSlots: copiedSlots,
                copiedFromName: copiedFromName
            ) {
                Task { await loadData() }
            }
        }
    }

    private func loadData() async {
        isLoading = true
        errorMessage = nil
        do {
            response = try await AvailabilityAPI.getOrgAvailability(weekStart: weekStart)
        } catch {
            errorMessage = error.localizedDescription
        }
        isLoading = false
    }
}

// MARK: - Worker row

struct WorkerAvailabilityRow: View {
    let name: String
    let slots: [OrgAvailabilityEntry]
    let dayNames: [String]

    private func slotForDay(_ day: Int) -> OrgAvailabilityEntry? {
        slots.first { $0.day_of_week == day }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack {
                Circle()
                    .fill(Color.brand.opacity(0.15))
                    .frame(width: 32, height: 32)
                    .overlay(
                        Text(String(name.prefix(1)))
                            .font(.caption)
                            .fontWeight(.bold)
                            .foregroundColor(.brand)
                    )
                VStack(alignment: .leading, spacing: 1) {
                    Text(name)
                        .font(.subheadline)
                        .fontWeight(.medium)
                    Text(slots.isEmpty ? "No availability set" : "\(slots.count) day\(slots.count == 1 ? "" : "s") available")
                        .font(.caption2)
                        .foregroundColor(.secondary)
                }
                Spacer()
                Image(systemName: "pencil")
                    .font(.caption)
                    .foregroundColor(.secondary)
            }

            HStack(spacing: 4) {
                ForEach(0..<7, id: \.self) { day in
                    VStack(spacing: 2) {
                        Text(dayNames[day])
                            .font(.caption2)
                            .foregroundColor(.secondary)
                        if let slot = slotForDay(day) {
                            RoundedRectangle(cornerRadius: 4)
                                .fill(Color.success.opacity(0.3))
                                .frame(height: 24)
                                .overlay(
                                    Text(shortTime(slot.start_time))
                                        .font(.system(size: 8))
                                        .foregroundColor(Color.success)
                                )
                        } else {
                            RoundedRectangle(cornerRadius: 4)
                                .fill(Color(.systemGray5))
                                .frame(height: 24)
                                .overlay(
                                    Text("—")
                                        .font(.caption2)
                                        .foregroundColor(.secondary)
                                )
                        }
                    }
                    .frame(maxWidth: .infinity)
                }
            }
        }
        .padding()
        .background(Color(.systemBackground))
        .cornerRadius(10)
        .padding(.horizontal)
    }

    private func shortTime(_ t: String) -> String {
        let parts = t.split(separator: ":")
        guard parts.count >= 2, let h = Int(parts[0]) else { return "" }
        let hour12 = h == 0 ? 12 : h > 12 ? h - 12 : h
        return "\(hour12)\(h >= 12 ? "p" : "a")"
    }
}

// MARK: - Manager edit sheet

struct ManagerEditAvailabilitySheet: View {
    let workerId: String
    let workerName: String
    let weekStart: String
    let initialSlots: [OrgAvailabilityEntry]
    let copiedSlots: [OrgAvailabilityEntry]
    let copiedFromName: String?
    let onSaved: () -> Void

    @Environment(\.dismiss) private var dismiss
    @State private var slots: [DaySlot] = (0..<7).map { DaySlot(dayOfWeek: $0) }
    @State private var isSaving = false
    @State private var errorMessage: String?

    struct DaySlot: Identifiable {
        let id = UUID()
        var dayOfWeek: Int
        var isEnabled: Bool = false
        var startTime: String = "09:00"
        var endTime: String = "17:00"
    }

    let timeOptions: [String] = {
        var t: [String] = []
        for h in 0..<24 {
            for m in stride(from: 0, to: 60, by: 30) {
                t.append(String(format: "%02d:%02d", h, m))
            }
        }
        return t
    }()

    let dayNames = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    Text("Week of \(DateHelper.formatAPIDate(weekStart))")
                        .font(.subheadline)
                        .foregroundColor(.secondary)
                }

                if !copiedSlots.isEmpty, let fromName = copiedFromName, fromName != workerName {
                    Section {
                        Button {
                            pasteFromCopied()
                        } label: {
                            Label("Paste from \(fromName)", systemImage: "doc.on.clipboard")
                                .foregroundColor(.brand)
                        }
                    }
                }

                if let msg = errorMessage {
                    Section {
                        ErrorBanner(message: msg) { errorMessage = nil }
                    }
                }

                ForEach($slots) { $slot in
                    Section {
                        Toggle(dayNames[slot.dayOfWeek], isOn: $slot.isEnabled)
                            .tint(.brand)

                        if slot.isEnabled {
                            Picker("Start", selection: $slot.startTime) {
                                ForEach(timeOptions, id: \.self) { t in
                                    Text(DateHelper.formatTime(t)).tag(t)
                                }
                            }
                            Picker("End", selection: $slot.endTime) {
                                ForEach(timeOptions, id: \.self) { t in
                                    Text(DateHelper.formatTime(t)).tag(t)
                                }
                            }
                        }
                    }
                }

                Section {
                    Button {
                        Task { await save() }
                    } label: {
                        HStack {
                            if isSaving { ProgressView().tint(.white) }
                            Text("Save Availability")
                                .fontWeight(.semibold)
                        }
                        .frame(maxWidth: .infinity)
                        .padding()
                        .background(isSaving ? Color.brand.opacity(0.6) : Color.brand)
                        .foregroundColor(.white)
                        .cornerRadius(10)
                    }
                    .listRowInsets(EdgeInsets())
                    .listRowBackground(Color.clear)
                    .disabled(isSaving)
                }
            }
            .navigationTitle(workerName)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel") { dismiss() }
                }
            }
            .onAppear { populateSlots() }
        }
    }

    private func populateSlots() {
        var newSlots = (0..<7).map { DaySlot(dayOfWeek: $0) }
        for entry in initialSlots {
            let day = entry.day_of_week
            guard day >= 0 && day < 7 else { continue }
            newSlots[day].isEnabled = true
            newSlots[day].startTime = String(entry.start_time.prefix(5))
            newSlots[day].endTime = String(entry.end_time.prefix(5))
        }
        slots = newSlots
    }

    private func pasteFromCopied() {
        var newSlots = (0..<7).map { DaySlot(dayOfWeek: $0) }
        for entry in copiedSlots {
            let day = entry.day_of_week
            guard day >= 0 && day < 7 else { continue }
            newSlots[day].isEnabled = true
            newSlots[day].startTime = String(entry.start_time.prefix(5))
            newSlots[day].endTime = String(entry.end_time.prefix(5))
        }
        slots = newSlots
    }

    private func save() async {
        isSaving = true
        errorMessage = nil
        do {
            let activeSlots = slots.filter { $0.isEnabled }.map { slot in
                AvailabilitySlot(
                    day_of_week: slot.dayOfWeek,
                    start_time: slot.startTime,
                    end_time: slot.endTime
                )
            }
            try await AvailabilityAPI.managerSubmit(
                workerId: workerId,
                weekStart: weekStart,
                slots: activeSlots
            )
            await MainActor.run {
                onSaved()
                dismiss()
            }
        } catch let error as APIError {
            errorMessage = error.errorDescription
        } catch {
            errorMessage = error.localizedDescription
        }
        isSaving = false
    }
}
