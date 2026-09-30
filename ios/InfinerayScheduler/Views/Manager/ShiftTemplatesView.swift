import SwiftUI

struct ShiftTemplatesView: View {
    @State private var templates: [ShiftTemplate] = []
    @State private var workerTypes: [WorkerType] = []
    @State private var customRoles: [CustomRoleModel] = []
    @State private var isLoading = true
    @State private var showCreateSheet = false
    @State private var errorMessage: String?

    // Form
    @State private var formName = ""
    @State private var formDays: Set<Int> = []
    @State private var formStartTime = "09:00"
    @State private var formEndTime = "17:00"
    @State private var formLocation = ""
    @State private var formMinSupervisors: Int = 0
    @State private var formSlots: [(workerTypeId: String, count: Int)] = []
    @State private var formRoleRequirements: [(customRoleId: String, count: Int)] = []

    let dayNames = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
    let timeOptions: [String] = {
        var t: [String] = []
        for h in 0..<24 { for m in stride(from: 0, to: 60, by: 30) { t.append(String(format: "%02d:%02d", h, m)) } }
        return t
    }()

    private var groupedTemplates: [(Int, [ShiftTemplate])] {
        let grouped = Dictionary(grouping: templates) { $0.day_of_week }
        return grouped.sorted { $0.key < $1.key }
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 20) {
                if isLoading {
                    LoadingView()
                } else if templates.isEmpty {
                    EmptyStateView(icon: "doc.on.doc", title: "No Templates", message: "Create recurring shift patterns")
                } else {
                    ForEach(groupedTemplates, id: \.0) { day, dayTemplates in
                        VStack(alignment: .leading, spacing: 8) {
                            Text(DateHelper.fullDayName(for: day))
                                .font(.headline)
                                .padding(.horizontal)

                            ForEach(dayTemplates) { template in
                                TemplateCard(template: template) {
                                    Task { await deleteTemplate(template) }
                                }
                                .padding(.horizontal)
                            }
                        }
                    }
                }
            }
            .padding(.vertical)
        }
        .background(Color(.systemGroupedBackground))
        .navigationTitle("Shift Templates")
        .toolbar {
            ToolbarItem(placement: .primaryAction) {
                Button { showCreateSheet = true } label: {
                    Image(systemName: "plus")
                }
            }
        }
        .refreshable { await loadData() }
        .task { await loadData() }
        .sheet(isPresented: $showCreateSheet) {
            CreateTemplateSheet(
                name: $formName, days: $formDays,
                startTime: $formStartTime, endTime: $formEndTime,
                location: $formLocation, minSupervisors: $formMinSupervisors,
                slots: $formSlots,
                roleRequirements: $formRoleRequirements,
                workerTypes: workerTypes,
                customRoles: customRoles,
                dayNames: dayNames,
                timeOptions: timeOptions
            ) {
                Task { await createTemplate() }
            }
        }
    }

    private func loadData() async {
        isLoading = templates.isEmpty
        do {
            async let tTask = ShiftsAPI.listTemplates()
            async let wTask = WorkerTypesAPI.list()
            async let rTask = RolesAPI.list()
            templates = try await tTask
            workerTypes = try await wTask
            customRoles = (try? await rTask) ?? []
        } catch { }
        isLoading = false
    }

    private func createTemplate() async {
        for day in formDays.sorted() {
            var payload: [String: AnyCodable] = [
                "name": AnyCodable(formName),
                "day_of_week": AnyCodable(day),
                "start_time": AnyCodable(formStartTime),
                "end_time": AnyCodable(formEndTime),
                "required_count": AnyCodable(formSlots.reduce(0) { $0 + $1.count }),
                "min_supervisors": AnyCodable(formMinSupervisors),
                "slots": AnyCodable(formSlots.map { ["worker_type_id": $0.workerTypeId, "required_count": $0.count] }),
                "role_requirements": AnyCodable(formRoleRequirements.map { ["custom_role_id": $0.customRoleId, "required_count": $0.count] }),
            ]
            if !formLocation.isEmpty {
                payload["location"] = AnyCodable(formLocation)
            }
            if let firstSlot = formSlots.first {
                payload["worker_type_id"] = AnyCodable(firstSlot.workerTypeId)
            }
            _ = try? await ShiftsAPI.createTemplate(payload: payload)
        }
        showCreateSheet = false
        formRoleRequirements = []
        await loadData()
    }

    private func deleteTemplate(_ template: ShiftTemplate) async {
        do {
            try await ShiftsAPI.deleteTemplate(id: template.id)
            templates.removeAll { $0.id == template.id }
        } catch { }
    }
}

struct TemplateCard: View {
    let template: ShiftTemplate
    let onDelete: () -> Void

    var body: some View {
        HStack(spacing: 10) {
            RoundedRectangle(cornerRadius: 3)
                .fill(Color(hex: template.worker_type_color ?? "6366f1"))
                .frame(width: 4)

            VStack(alignment: .leading, spacing: 4) {
                Text(template.name)
                    .font(.subheadline)
                    .fontWeight(.medium)
                HStack(spacing: 8) {
                    Text("\(DateHelper.formatTime(template.start_time)) - \(DateHelper.formatTime(template.end_time))")
                        .font(.caption)
                        .foregroundColor(.secondary)
                    Text("\(template.required_count)× \(template.worker_type_name ?? "Staff")")
                        .font(.caption)
                        .foregroundColor(.brand)
                }
                if let loc = template.location, !loc.isEmpty {
                    Label(loc, systemImage: "mappin")
                        .font(.caption2)
                        .foregroundColor(.secondary)
                }
                if template.min_supervisors > 0 {
                    Label("\(template.min_supervisors) supervisor\(template.min_supervisors != 1 ? "s" : "") req.", systemImage: "person.badge.shield.checkmark")
                        .font(.caption2)
                        .foregroundColor(.secondary)
                }
            }

            Spacer()

            Button(role: .destructive) {
                onDelete()
            } label: {
                Image(systemName: "trash")
                    .font(.caption)
                    .foregroundColor(.danger)
            }
        }
        .padding()
        .background(Color(.systemBackground))
        .cornerRadius(10)
    }
}

struct CreateTemplateSheet: View {
    @Binding var name: String
    @Binding var days: Set<Int>
    @Binding var startTime: String
    @Binding var endTime: String
    @Binding var location: String
    @Binding var minSupervisors: Int
    @Binding var slots: [(workerTypeId: String, count: Int)]
    @Binding var roleRequirements: [(customRoleId: String, count: Int)]
    let workerTypes: [WorkerType]
    let customRoles: [CustomRoleModel]
    let dayNames: [String]
    let timeOptions: [String]
    let onSubmit: () -> Void
    @Environment(\.dismiss) var dismiss

    var body: some View {
        NavigationStack {
            Form {
                Section("Template Name") {
                    TextField("e.g. Morning Shift", text: $name)
                }

                Section("Days") {
                    HStack {
                        ForEach(0..<7, id: \.self) { day in
                            Button {
                                if days.contains(day) { days.remove(day) }
                                else { days.insert(day) }
                            } label: {
                                Text(dayNames[day])
                                    .font(.caption)
                                    .fontWeight(.semibold)
                                    .frame(maxWidth: .infinity)
                                    .padding(.vertical, 8)
                                    .background(days.contains(day) ? Color.brand : Color(.systemGray5))
                                    .foregroundColor(days.contains(day) ? .white : .primary)
                                    .cornerRadius(6)
                            }
                            .buttonStyle(.borderless)
                        }
                    }
                }

                Section("Time") {
                    Picker("Start", selection: $startTime) {
                        ForEach(timeOptions, id: \.self) { t in Text(DateHelper.formatTime(t)).tag(t) }
                    }
                    Picker("End", selection: $endTime) {
                        ForEach(timeOptions, id: \.self) { t in Text(DateHelper.formatTime(t)).tag(t) }
                    }
                }

                Section("Staff Needed (by worker type)") {
                    ForEach(workerTypes) { type in
                        HStack {
                            Circle().fill(Color(hex: type.color)).frame(width: 10, height: 10)
                            Text(type.name)
                            Spacer()
                            Stepper(
                                "\(slotCount(for: type.id))",
                                value: Binding(
                                    get: { slotCount(for: type.id) },
                                    set: { setSlotCount(for: type.id, count: $0) }
                                ),
                                in: 0...20
                            )
                        }
                    }
                }

                if !customRoles.isEmpty {
                    Section {
                        ForEach(customRoles) { role in
                            HStack {
                                RoundedRectangle(cornerRadius: 4)
                                    .fill(Color(hex: role.color) ?? .indigo)
                                    .frame(width: 12, height: 12)
                                Text(role.name)
                                Spacer()
                                Stepper(
                                    "\(roleReqCount(for: role.id))",
                                    value: Binding(
                                        get: { roleReqCount(for: role.id) },
                                        set: { setRoleReqCount(for: role.id, count: $0) }
                                    ),
                                    in: 0...20
                                )
                            }
                        }
                    } header: {
                        Text("Minimum by Privilege Level")
                    } footer: {
                        Text("Set the minimum number of employees with each privilege level required on this shift.")
                            .font(.caption)
                    }
                }

                Section {
                    TextField("Location (optional)", text: $location)
                    Stepper("Min. supervisors: \(minSupervisors)", value: $minSupervisors, in: 0...20)
                }
            }
            .navigationTitle("Create Template")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button { dismiss() } label: {
                        Text("Cancel").lineLimit(1).fixedSize()
                    }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Create") { onSubmit() }
                        .disabled(name.isEmpty || days.isEmpty)
                }
            }
        }
    }

    private func slotCount(for typeId: String) -> Int {
        slots.first(where: { $0.workerTypeId == typeId })?.count ?? 0
    }

    private func setSlotCount(for typeId: String, count: Int) {
        if let idx = slots.firstIndex(where: { $0.workerTypeId == typeId }) {
            if count == 0 { slots.remove(at: idx) }
            else { slots[idx].count = count }
        } else if count > 0 {
            slots.append((workerTypeId: typeId, count: count))
        }
    }

    private func roleReqCount(for roleId: String) -> Int {
        roleRequirements.first(where: { $0.customRoleId == roleId })?.count ?? 0
    }

    private func setRoleReqCount(for roleId: String, count: Int) {
        if let idx = roleRequirements.firstIndex(where: { $0.customRoleId == roleId }) {
            if count == 0 { roleRequirements.remove(at: idx) }
            else { roleRequirements[idx].count = count }
        } else if count > 0 {
            roleRequirements.append((customRoleId: roleId, count: count))
        }
    }
}
