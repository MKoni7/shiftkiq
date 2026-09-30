import SwiftUI

struct CustomRolesView: View {
    @ObservedObject var authStore = AuthStore.shared
    @State private var roles: [CustomRoleModel] = []
    @State private var isLoading = false
    @State private var errorMessage: String?
    @State private var showCreate = false
    @State private var editingRole: CustomRoleModel?
    @State private var deletingRole: CustomRoleModel?

    var isOwner: Bool {
        authStore.user?.role == .owner || authStore.user?.role == .admin
    }

    var body: some View {
        Group {
            if isLoading && roles.isEmpty {
                ProgressView("Loading...")
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
            } else if roles.isEmpty {
                ContentUnavailableView(
                    "No Privilege Levels",
                    systemImage: "shield.slash",
                    description: Text(isOwner
                        ? "Create custom roles to define specific permissions for your team members."
                        : "No custom privilege levels have been defined yet.")
                )
            } else {
                List {
                    Section {
                        ForEach(roles) { role in
                            RoleRow(role: role, isOwner: isOwner) {
                                editingRole = role
                            }
                            .swipeActions(edge: .trailing) {
                                if isOwner {
                                    Button(role: .destructive) {
                                        deletingRole = role
                                    } label: {
                                        Label("Delete", systemImage: "trash")
                                    }
                                    Button {
                                        editingRole = role
                                    } label: {
                                        Label("Edit", systemImage: "pencil")
                                    }
                                    .tint(.blue)
                                }
                            }
                        }
                    } footer: {
                        Text("Privilege levels grant extra permissions on top of a team member's base role.")
                            .font(.caption)
                    }
                }
            }
        }
        .navigationTitle("Privilege Levels")
        .toolbar {
            if isOwner {
                ToolbarItem(placement: .topBarTrailing) {
                    Button {
                        showCreate = true
                    } label: {
                        Image(systemName: "plus")
                    }
                }
            }
        }
        .sheet(isPresented: $showCreate, onDismiss: loadRoles) {
            RoleFormView(existingRole: nil)
        }
        .sheet(item: $editingRole, onDismiss: loadRoles) { role in
            RoleFormView(existingRole: role)
        }
        .alert("Delete Role", isPresented: Binding(
            get: { deletingRole != nil },
            set: { if !$0 { deletingRole = nil } }
        )) {
            Button("Delete", role: .destructive) {
                if let r = deletingRole { deleteRole(r) }
            }
            Button("Cancel", role: .cancel) {}
        } message: {
            if let r = deletingRole {
                Text("Delete '\(r.name)'? Any team members with this role will have it removed.")
            }
        }
        .task { await loadRolesAsync() }
        .refreshable { await loadRolesAsync() }
    }

    @discardableResult
    func loadRolesAsync() async {
        isLoading = true
        do {
            roles = try await RolesAPI.list()
        } catch {
            errorMessage = error.localizedDescription
        }
        isLoading = false
    }

    func loadRoles() {
        Task { await loadRolesAsync() }
    }

    func deleteRole(_ role: CustomRoleModel) {
        Task {
            do {
                try await RolesAPI.remove(id: role.id)
                await loadRolesAsync()
            } catch {
                errorMessage = error.localizedDescription
            }
        }
    }
}

// ── Role Row ─────────────────────────────────────────────────────────────────

struct RoleRow: View {
    let role: CustomRoleModel
    let isOwner: Bool
    let onEdit: () -> Void

    private let permLabels: [(String, Bool)] = []

    var activePerms: [String] {
        var result: [String] = []
        if role.can_manage_schedule { result.append("Schedule") }
        if role.can_manage_employees { result.append("Employees") }
        if role.can_approve_requests { result.append("Requests") }
        if role.can_view_reports { result.append("Reports") }
        if role.can_manage_settings { result.append("Settings") }
        if role.can_manage_billing { result.append("Billing") }
        return result
    }

    var body: some View {
        HStack(alignment: .top, spacing: 12) {
            // Color indicator
            RoundedRectangle(cornerRadius: 8)
                .fill(Color(hex: role.color) ?? .indigo)
                .frame(width: 40, height: 40)
                .overlay {
                    Image(systemName: "shield.lefthalf.filled")
                        .font(.system(size: 18, weight: .medium))
                        .foregroundColor(.white)
                }

            VStack(alignment: .leading, spacing: 4) {
                HStack {
                    Text(role.name)
                        .font(.headline)
                    Spacer()
                    Text("\(activePerms.count)/6")
                        .font(.caption)
                        .foregroundColor(.secondary)
                }

                if let desc = role.description, !desc.isEmpty {
                    Text(desc)
                        .font(.caption)
                        .foregroundColor(.secondary)
                }

                // Permission chips
                if !activePerms.isEmpty {
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 4) {
                            ForEach(activePerms, id: \.self) { perm in
                                Text(perm)
                                    .font(.caption2)
                                    .padding(.horizontal, 8)
                                    .padding(.vertical, 3)
                                    .background((Color(hex: role.color) ?? .indigo).opacity(0.12))
                                    .foregroundColor(Color(hex: role.color) ?? .indigo)
                                    .clipShape(Capsule())
                            }
                        }
                    }
                } else {
                    Text("No permissions")
                        .font(.caption2)
                        .foregroundColor(.secondary)
                }
            }
        }
        .padding(.vertical, 4)
        .contentShape(Rectangle())
        .onTapGesture { if isOwner { onEdit() } }
    }
}

// ── Role Form View ────────────────────────────────────────────────────────────

struct RoleFormView: View {
    @Environment(\.dismiss) var dismiss
    let existingRole: CustomRoleModel?

    @State private var name: String = ""
    @State private var description: String = ""
    @State private var color: String = "#6366f1"
    @State private var canManageSchedule: Bool = false
    @State private var canManageEmployees: Bool = false
    @State private var canApproveRequests: Bool = false
    @State private var canViewReports: Bool = false
    @State private var canManageSettings: Bool = false
    @State private var canManageBilling: Bool = false
    @State private var isSaving = false
    @State private var errorMessage: String?

    let presetColors = [
        "#6366f1", "#8b5cf6", "#ec4899", "#ef4444",
        "#f97316", "#eab308", "#22c55e", "#14b8a6",
        "#3b82f6", "#06b6d4", "#64748b", "#1e293b",
    ]

    var isEditing: Bool { existingRole != nil }

    var body: some View {
        NavigationStack {
            Form {
                Section("Details") {
                    TextField("Name (e.g. Supervisor, Lead)", text: $name)
                    TextField("Description (optional)", text: $description)
                }

                Section("Color") {
                    LazyVGrid(columns: Array(repeating: GridItem(.flexible()), count: 6), spacing: 12) {
                        ForEach(presetColors, id: \.self) { c in
                            Circle()
                                .fill(Color(hex: c) ?? .indigo)
                                .frame(width: 36, height: 36)
                                .overlay(
                                    Circle().stroke(color == c ? Color.primary : Color.clear, lineWidth: 2)
                                )
                                .onTapGesture { color = c }
                        }
                    }
                    .padding(.vertical, 4)
                }

                Section("Permissions") {
                    Toggle("Manage Schedule", isOn: $canManageSchedule)
                    Toggle("Manage Employees", isOn: $canManageEmployees)
                    Toggle("Approve Requests", isOn: $canApproveRequests)
                    Toggle("View Reports", isOn: $canViewReports)
                    Toggle("Manage Settings", isOn: $canManageSettings)
                    Toggle("Manage Billing", isOn: $canManageBilling)
                }

                if let err = errorMessage {
                    Section {
                        Text(err).foregroundColor(.red).font(.caption)
                    }
                }
            }
            .navigationTitle(isEditing ? "Edit Role" : "New Role")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button { dismiss() } label: {
                        Text("Cancel").lineLimit(1).fixedSize()
                    }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button(isSaving ? "Saving..." : "Save") {
                        save()
                    }
                    .disabled(name.trimmingCharacters(in: .whitespaces).isEmpty || isSaving)
                }
            }
            .onAppear { prefillFromExisting() }
        }
    }

    func prefillFromExisting() {
        guard let r = existingRole else { return }
        name = r.name
        description = r.description ?? ""
        color = r.color
        canManageSchedule = r.can_manage_schedule
        canManageEmployees = r.can_manage_employees
        canApproveRequests = r.can_approve_requests
        canViewReports = r.can_view_reports
        canManageSettings = r.can_manage_settings
        canManageBilling = r.can_manage_billing
    }

    func save() {
        let trimmedName = name.trimmingCharacters(in: .whitespaces)
        guard !trimmedName.isEmpty else { return }
        isSaving = true
        Task {
            do {
                let payload: [String: AnyCodable] = [
                    "name": AnyCodable(trimmedName),
                    "description": AnyCodable(description.isEmpty ? nil : description as Any),
                    "color": AnyCodable(color),
                    "can_manage_schedule": AnyCodable(canManageSchedule),
                    "can_manage_employees": AnyCodable(canManageEmployees),
                    "can_approve_requests": AnyCodable(canApproveRequests),
                    "can_view_reports": AnyCodable(canViewReports),
                    "can_manage_settings": AnyCodable(canManageSettings),
                    "can_manage_billing": AnyCodable(canManageBilling),
                ]
                if let existing = existingRole {
                    _ = try await RolesAPI.update(id: existing.id, payload: payload)
                } else {
                    _ = try await RolesAPI.create(
                        name: trimmedName,
                        description: description.isEmpty ? nil : description,
                        color: color,
                        canManageSchedule: canManageSchedule,
                        canManageEmployees: canManageEmployees,
                        canApproveRequests: canApproveRequests,
                        canViewReports: canViewReports,
                        canManageSettings: canManageSettings,
                        canManageBilling: canManageBilling
                    )
                }
                dismiss()
            } catch {
                errorMessage = error.localizedDescription
            }
            isSaving = false
        }
    }
}
