import SwiftUI

struct WorkerTypesView: View {
    @State private var types: [WorkerType] = []
    @State private var isLoading = true
    @State private var showEditSheet = false
    @State private var editingType: WorkerType?
    @State private var errorMessage: String?

    // Quick-add
    @State private var newName = ""
    @State private var newColor = "#6366f1"

    // Form
    @State private var formName = ""
    @State private var formColor = "#6366f1"
    @State private var formDescription = ""
    @State private var formSkills = ""

    let colorPalette = [
        "#ef4444", "#f97316", "#f59e0b", "#22c55e", "#14b8a6",
        "#3b82f6", "#6366f1", "#8b5cf6", "#ec4899", "#64748b"
    ]

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 20) {
                // Quick Add
                VStack(alignment: .leading, spacing: 12) {
                    Text("Quick Add")
                        .font(.headline)

                    HStack(spacing: 8) {
                        // Color Picker
                        ScrollView(.horizontal, showsIndicators: false) {
                            HStack(spacing: 6) {
                                ForEach(colorPalette, id: \.self) { color in
                                    Circle()
                                        .fill(Color(hex: color))
                                        .frame(width: 28, height: 28)
                                        .overlay(
                                            Circle()
                                                .stroke(newColor == color ? Color.primary : Color.clear, lineWidth: 2)
                                        )
                                        .onTapGesture { newColor = color }
                                }
                            }
                        }
                    }

                    HStack {
                        TextField("Type name", text: $newName)
                            .textFieldStyle(.roundedBorder)
                        Button {
                            Task { await quickAdd() }
                        } label: {
                            Image(systemName: "plus.circle.fill")
                                .font(.title2)
                                .foregroundColor(.brand)
                        }
                        .disabled(newName.isEmpty)
                    }
                }
                .padding()
                .background(Color(.systemBackground))
                .cornerRadius(12)
                .padding(.horizontal)

                // Types Grid
                if isLoading {
                    LoadingView()
                } else if types.isEmpty {
                    EmptyStateView(icon: "person.crop.rectangle.stack", title: "No Worker Types", message: "Add worker types to categorize your team")
                } else {
                    LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible())], spacing: 12) {
                        ForEach(types) { type in
                            WorkerTypeCard(type: type) {
                                prepareEdit(type)
                            } onDelete: {
                                Task { await deleteType(type) }
                            }
                        }
                    }
                    .padding(.horizontal)
                }
            }
            .padding(.vertical)
        }
        .background(Color(.systemGroupedBackground))
        .navigationTitle("Worker Types")
        .refreshable { await loadData() }
        .task { await loadData() }
        .sheet(isPresented: $showEditSheet) {
            WorkerTypeEditSheet(
                name: $formName, color: $formColor,
                description: $formDescription, skills: $formSkills,
                colorPalette: colorPalette
            ) {
                Task { await saveEdit() }
            }
        }
    }

    private func loadData() async {
        isLoading = types.isEmpty
        do {
            types = try await WorkerTypesAPI.list()
        } catch {
            errorMessage = error.localizedDescription
        }
        isLoading = false
    }

    private func quickAdd() async {
        do {
            _ = try await WorkerTypesAPI.create(payload: WorkerTypeCreatePayload(
                name: newName, color: newColor
            ))
            newName = ""
            await loadData()
        } catch { }
    }

    private func prepareEdit(_ type: WorkerType) {
        editingType = type
        formName = type.name
        formColor = type.color
        formDescription = type.description ?? ""
        formSkills = type.required_skills?.joined(separator: ", ") ?? ""
        showEditSheet = true
    }

    private func saveEdit() async {
        guard let type = editingType else { return }
        let skills = formSkills.split(separator: ",").map { $0.trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty }
        do {
            _ = try await WorkerTypesAPI.update(id: type.id, payload: WorkerTypeCreatePayload(
                name: formName, color: formColor,
                description: formDescription.isEmpty ? nil : formDescription,
                required_skills: skills.isEmpty ? nil : skills
            ))
            showEditSheet = false
            await loadData()
        } catch { }
    }

    private func deleteType(_ type: WorkerType) async {
        do {
            try await WorkerTypesAPI.remove(id: type.id)
            types.removeAll { $0.id == type.id }
        } catch { }
    }
}

struct WorkerTypeCard: View {
    let type: WorkerType
    let onEdit: () -> Void
    let onDelete: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack {
                Circle()
                    .fill(Color(hex: type.color))
                    .frame(width: 12, height: 12)
                Text(type.name)
                    .font(.subheadline)
                    .fontWeight(.semibold)
                Spacer()
                Menu {
                    Button(action: onEdit) { Label("Edit", systemImage: "pencil") }
                    Button(role: .destructive, action: onDelete) { Label("Delete", systemImage: "trash") }
                } label: {
                    Image(systemName: "ellipsis")
                        .font(.caption)
                        .foregroundColor(.secondary)
                }
            }

            if let desc = type.description, !desc.isEmpty {
                Text(desc)
                    .font(.caption)
                    .foregroundColor(.secondary)
                    .lineLimit(2)
            }

            if let skills = type.required_skills, !skills.isEmpty {
                FlowLayout(spacing: 4) {
                    ForEach(skills, id: \.self) { skill in
                        Text(skill)
                            .font(.caption2)
                            .padding(.horizontal, 6)
                            .padding(.vertical, 2)
                            .background(Color(.systemGray5))
                            .cornerRadius(4)
                    }
                }
            }

            Text("\(type.worker_count) workers")
                .font(.caption2)
                .foregroundColor(.secondary)
        }
        .padding()
        .background(Color(.systemBackground))
        .cornerRadius(10)
        .shadow(color: .black.opacity(0.03), radius: 2, y: 1)
    }
}

// Simple flow layout for tags
struct FlowLayout: Layout {
    var spacing: CGFloat = 4

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let result = layout(proposal: proposal, subviews: subviews)
        return result.size
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        let result = layout(proposal: proposal, subviews: subviews)
        for (index, subview) in subviews.enumerated() {
            subview.place(at: CGPoint(x: bounds.minX + result.positions[index].x, y: bounds.minY + result.positions[index].y), proposal: .unspecified)
        }
    }

    private func layout(proposal: ProposedViewSize, subviews: Subviews) -> (size: CGSize, positions: [CGPoint]) {
        let maxWidth = proposal.width ?? .infinity
        var positions: [CGPoint] = []
        var x: CGFloat = 0
        var y: CGFloat = 0
        var rowHeight: CGFloat = 0

        for subview in subviews {
            let size = subview.sizeThatFits(.unspecified)
            if x + size.width > maxWidth && x > 0 {
                x = 0
                y += rowHeight + spacing
                rowHeight = 0
            }
            positions.append(CGPoint(x: x, y: y))
            rowHeight = max(rowHeight, size.height)
            x += size.width + spacing
        }

        return (CGSize(width: maxWidth, height: y + rowHeight), positions)
    }
}

struct WorkerTypeEditSheet: View {
    @Binding var name: String
    @Binding var color: String
    @Binding var description: String
    @Binding var skills: String
    let colorPalette: [String]
    let onSubmit: () -> Void
    @Environment(\.dismiss) var dismiss

    var body: some View {
        NavigationStack {
            Form {
                Section("Name") {
                    TextField("Type Name", text: $name)
                }

                Section("Color") {
                    LazyVGrid(columns: Array(repeating: GridItem(.flexible()), count: 5), spacing: 12) {
                        ForEach(colorPalette, id: \.self) { c in
                            Circle()
                                .fill(Color(hex: c))
                                .frame(width: 36, height: 36)
                                .overlay(
                                    Circle().stroke(color == c ? Color.primary : Color.clear, lineWidth: 3)
                                )
                                .onTapGesture { color = c }
                        }
                    }
                }

                Section("Description (Optional)") {
                    TextEditor(text: $description)
                        .frame(minHeight: 60)
                }

                Section("Required Skills (comma-separated)") {
                    TextField("e.g. Barista, Latte Art", text: $skills)
                }
            }
            .navigationTitle("Edit Worker Type")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Save") { onSubmit() }
                        .disabled(name.isEmpty)
                }
            }
        }
    }
}
