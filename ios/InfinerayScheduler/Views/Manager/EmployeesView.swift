import SwiftUI

struct EmployeesView: View {
    @State private var users: [User] = []
    @State private var workerTypes: [WorkerType] = []
    @State private var searchText = ""
    @State private var isLoading = true
    @State private var showAddSheet = false
    @State private var editingUser: User?
    @State private var errorMessage: String?

    // Form fields
    @State private var formFirstName = ""
    @State private var formLastName = ""
    @State private var formEmail = ""
    @State private var formPhone = ""
    @State private var formRole = "worker"
    @State private var formWorkerTypeIds: Set<String> = []
    @State private var formHourlyRate = ""
    @State private var formMaxHours = "40"
    @State private var formIsSchedulable = true

    private var filteredUsers: [User] {
        if searchText.isEmpty { return users }
        return users.filter {
            $0.full_name.localizedCaseInsensitiveContains(searchText) ||
            $0.email.localizedCaseInsensitiveContains(searchText)
        }
    }

    var body: some View {
        NavigationStack {
            Group {
                if isLoading {
                    LoadingView()
                } else {
                    List {
                        ForEach(filteredUsers) { user in
                            EmployeeRow(user: user, onEdit: {
                                prepareEdit(user)
                            }, onDeactivate: {
                                Task { await deactivate(user) }
                            })
                        }
                    }
                    .searchable(text: $searchText, prompt: "Search employees")
                    .listStyle(.plain)
                }
            }
            .navigationTitle("Employees")
            .toolbar {
                ToolbarItem(placement: .primaryAction) {
                    Button {
                        prepareAdd()
                    } label: {
                        Image(systemName: "plus")
                    }
                }
            }
            .refreshable { await loadData() }
            .task { await loadData() }
            .sheet(isPresented: $showAddSheet) {
                EmployeeFormSheet(
                    isEditing: editingUser != nil,
                    firstName: $formFirstName, lastName: $formLastName,
                    email: $formEmail, phone: $formPhone,
                    role: $formRole, workerTypeIds: $formWorkerTypeIds,
                    hourlyRate: $formHourlyRate, maxHours: $formMaxHours,
                    isSchedulable: $formIsSchedulable,
                    workerTypes: workerTypes
                ) {
                    Task {
                        if let user = editingUser {
                            await updateUser(user)
                        } else {
                            await addUser()
                        }
                    }
                }
            }
        }
    }

    private func loadData() async {
        isLoading = users.isEmpty
        do {
            async let usersTask = UsersAPI.list()
            async let typesTask = WorkerTypesAPI.list()
            users = try await usersTask
            workerTypes = try await typesTask
        } catch {
            errorMessage = error.localizedDescription
        }
        isLoading = false
    }

    private func prepareAdd() {
        editingUser = nil
        formFirstName = ""
        formLastName = ""
        formEmail = ""
        formPhone = ""
        formRole = "worker"
        formWorkerTypeIds = []
        formHourlyRate = ""
        formMaxHours = "40"
        formIsSchedulable = true
        showAddSheet = true
    }

    private func prepareEdit(_ user: User) {
        editingUser = user
        formFirstName = user.first_name
        formLastName = user.last_name
        formEmail = user.email
        formPhone = user.phone ?? ""
        formRole = user.role.rawValue
        formWorkerTypeIds = Set(user.worker_type_ids ?? (user.worker_type_id.map { [$0] } ?? []))
        formHourlyRate = user.hourly_rate.map { String(format: "%.2f", $0) } ?? ""
        formMaxHours = String(user.max_hours_per_week)
        formIsSchedulable = user.is_schedulable ?? true
        showAddSheet = true
    }

    private func addUser() async {
        let payload: [String: AnyCodable] = [
            "first_name": AnyCodable(formFirstName),
            "last_name": AnyCodable(formLastName),
            "email": AnyCodable(formEmail),
            "phone": AnyCodable(formPhone.isEmpty ? nil as String? : formPhone),
            "role": AnyCodable(formRole),
            "worker_type_ids": AnyCodable(Array(formWorkerTypeIds)),
            "hourly_rate": AnyCodable(Double(formHourlyRate)),
            "max_hours_per_week": AnyCodable(Int(formMaxHours) ?? 40),
            "is_schedulable": AnyCodable(formIsSchedulable),
        ]
        do {
            _ = try await UsersAPI.create(payload: payload)
            showAddSheet = false
            await loadData()
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    private func updateUser(_ user: User) async {
        let payload: [String: AnyCodable] = [
            "first_name": AnyCodable(formFirstName),
            "last_name": AnyCodable(formLastName),
            "phone": AnyCodable(formPhone.isEmpty ? nil as String? : formPhone),
            "role": AnyCodable(formRole),
            "worker_type_ids": AnyCodable(Array(formWorkerTypeIds)),
            "hourly_rate": AnyCodable(Double(formHourlyRate)),
            "max_hours_per_week": AnyCodable(Int(formMaxHours) ?? 40),
            "is_schedulable": AnyCodable(formIsSchedulable),
        ]
        do {
            _ = try await UsersAPI.update(id: user.id, payload: payload)
            showAddSheet = false
            await loadData()
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    private func deactivate(_ user: User) async {
        do {
            try await UsersAPI.deactivate(id: user.id)
            await loadData()
        } catch { }
    }
}

struct EmployeeRow: View {
    let user: User
    let onEdit: () -> Void
    let onDeactivate: () -> Void

    var body: some View {
        HStack(spacing: 12) {
            Circle()
                .fill(Color.brand.opacity(0.15))
                .frame(width: 40, height: 40)
                .overlay(
                    Text(String(user.first_name.prefix(1)) + String(user.last_name.prefix(1)))
                        .font(.subheadline)
                        .fontWeight(.semibold)
                        .foregroundColor(.brand)
                )

            VStack(alignment: .leading, spacing: 4) {
                HStack(spacing: 6) {
                    Text(user.full_name)
                        .font(.subheadline)
                        .fontWeight(.medium)
                    if !user.is_active {
                        StatusBadge(text: "Inactive", color: .secondary)
                    }
                }
                Text(user.email)
                    .font(.caption)
                    .foregroundColor(.secondary)
                HStack(spacing: 8) {
                    if let names = user.worker_type_names, !names.isEmpty {
                        ForEach(Array(names.enumerated()), id: \.offset) { i, name in
                            WorkerTypeBadge(name: name, colorHex: user.worker_type_colors?[safe: i])
                        }
                    } else if let typeName = user.worker_type_name {
                        WorkerTypeBadge(name: typeName, colorHex: user.worker_type_color)
                    }
                    Text("\(user.max_hours_per_week)h/wk")
                        .font(.caption2)
                        .foregroundColor(.secondary)
                    if let rate = user.hourly_rate {
                        Text(String(format: "$%.0f/hr", rate))
                            .font(.caption2)
                            .foregroundColor(.secondary)
                    }
                }
            }

            Spacer()

            Menu {
                Button { onEdit() } label: {
                    Label("Edit", systemImage: "pencil")
                }
                Button(role: .destructive) { onDeactivate() } label: {
                    Label("Deactivate", systemImage: "person.slash")
                }
            } label: {
                Image(systemName: "ellipsis")
                    .foregroundColor(.secondary)
            }
        }
        .padding(.vertical, 4)
    }
}

struct EmployeeFormSheet: View {
    let isEditing: Bool
    @Binding var firstName: String
    @Binding var lastName: String
    @Binding var email: String
    @Binding var phone: String
    @Binding var role: String
    @Binding var workerTypeIds: Set<String>
    @Binding var hourlyRate: String
    @Binding var maxHours: String
    @Binding var isSchedulable: Bool
    let workerTypes: [WorkerType]
    let onSubmit: () -> Void
    @Environment(\.dismiss) var dismiss

    var body: some View {
        NavigationStack {
            Form {
                Section("Personal Info") {
                    TextField("First Name", text: $firstName)
                    TextField("Last Name", text: $lastName)
                    if !isEditing {
                        TextField("Email", text: $email)
                            .keyboardType(.emailAddress)
                            .autocapitalization(.none)
                    }
                    TextField("Phone", text: $phone)
                        .keyboardType(.phonePad)
                }

                Section("Role & Type") {
                    Picker("Role", selection: $role) {
                        Text("Worker").tag("worker")
                        Text("Manager").tag("manager")
                    }
                    if !workerTypes.isEmpty {
                        ForEach(workerTypes) { type in
                            Button {
                                if workerTypeIds.contains(type.id) {
                                    workerTypeIds.remove(type.id)
                                } else {
                                    workerTypeIds.insert(type.id)
                                }
                            } label: {
                                HStack {
                                    Circle().fill(Color(hex: type.color)).frame(width: 10, height: 10)
                                    Text(type.name)
                                        .foregroundColor(.primary)
                                    Spacer()
                                    if workerTypeIds.contains(type.id) {
                                        Image(systemName: "checkmark")
                                            .foregroundColor(.brand)
                                    }
                                }
                            }
                        }
                    }
                }

                Section("Compensation") {
                    TextField("Hourly Rate", text: $hourlyRate)
                        .keyboardType(.decimalPad)
                    TextField("Max Hours/Week", text: $maxHours)
                        .keyboardType(.numberPad)
                }

                Section("Scheduling") {
                    Toggle("Include in auto-scheduling", isOn: $isSchedulable)
                }
            }
            .navigationTitle(isEditing ? "Edit Employee" : "Add Employee")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Save") { onSubmit() }
                        .disabled(firstName.isEmpty || lastName.isEmpty)
                }
            }
        }
    }
}
