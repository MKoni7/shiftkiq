import SwiftUI

struct TimeOffWorkerView: View {
    @State private var requests: [TimeOffRequest] = []
    @State private var isLoading = true
    @State private var showCreateSheet = false
    @State private var errorMessage: String?

    // Create form
    @State private var startDate = Date()
    @State private var endDate = Date()
    @State private var reason = ""

    private var pendingRequests: [TimeOffRequest] {
        requests.filter { $0.status == .pending }
    }

    private var historyRequests: [TimeOffRequest] {
        requests.filter { $0.status != .pending }
    }

    var body: some View {
        NavigationStack {
            Group {
                if isLoading {
                    LoadingView()
                } else {
                    ScrollView {
                        VStack(alignment: .leading, spacing: 20) {
                            // Pending
                            if !pendingRequests.isEmpty {
                                VStack(alignment: .leading, spacing: 12) {
                                    SectionHeader(title: "Pending Requests")
                                        .padding(.horizontal)
                                    ForEach(pendingRequests) { req in
                                        TimeOffRequestCard(request: req)
                                            .padding(.horizontal)
                                    }
                                }
                            }

                            // History
                            VStack(alignment: .leading, spacing: 12) {
                                SectionHeader(title: "Request History")
                                    .padding(.horizontal)

                                if historyRequests.isEmpty && pendingRequests.isEmpty {
                                    EmptyStateView(icon: "calendar.badge.minus", title: "No Time Off Requests")
                                } else {
                                    ForEach(historyRequests) { req in
                                        TimeOffRequestCard(request: req)
                                            .padding(.horizontal)
                                    }
                                }
                            }
                        }
                        .padding(.vertical)
                    }
                }
            }
            .background(Color(.systemGroupedBackground))
            .navigationTitle("Time Off")
            .toolbar {
                ToolbarItem(placement: .primaryAction) {
                    Button {
                        showCreateSheet = true
                    } label: {
                        Image(systemName: "plus")
                    }
                }
            }
            .refreshable { await loadData() }
            .task { await loadData() }
            .sheet(isPresented: $showCreateSheet) {
                CreateTimeOffSheet(startDate: $startDate, endDate: $endDate, reason: $reason) {
                    Task { await createRequest() }
                }
            }
        }
    }

    private func loadData() async {
        isLoading = requests.isEmpty
        do {
            requests = try await TimeOffAPI.listMy()
        } catch {
            errorMessage = error.localizedDescription
        }
        isLoading = false
    }

    private func createRequest() async {
        do {
            let payload = TimeOffCreatePayload(
                start_date: DateHelper.apiDateFormatter.string(from: startDate),
                end_date: DateHelper.apiDateFormatter.string(from: endDate),
                reason: reason.isEmpty ? nil : reason
            )
            _ = try await TimeOffAPI.create(payload: payload)
            showCreateSheet = false
            reason = ""
            await loadData()
        } catch let error as APIError {
            errorMessage = error.errorDescription
        } catch {
            errorMessage = error.localizedDescription
        }
    }
}

struct TimeOffRequestCard: View {
    let request: TimeOffRequest

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack {
                VStack(alignment: .leading, spacing: 4) {
                    Text("\(DateHelper.formatAPIDate(request.start_date)) — \(DateHelper.formatAPIDate(request.end_date))")
                        .font(.subheadline)
                        .fontWeight(.medium)
                    if let reason = request.reason, !reason.isEmpty {
                        Text(reason)
                            .font(.caption)
                            .foregroundColor(.secondary)
                    }
                }
                Spacer()
                StatusBadge(text: request.status.rawValue)
            }

            if let notes = request.manager_notes, !notes.isEmpty {
                HStack(alignment: .top, spacing: 6) {
                    Image(systemName: "bubble.left")
                        .font(.caption2)
                        .foregroundColor(.secondary)
                    Text(notes)
                        .font(.caption)
                        .foregroundColor(.secondary)
                }
            }

            Text("Requested \(DateHelper.formatAPIDate(request.created_at.prefix(10).description))")
                .font(.caption2)
                .foregroundColor(.secondary.opacity(0.7))
        }
        .padding()
        .background(request.status == .pending ? Color.warning.opacity(0.05) : Color(.systemBackground))
        .cornerRadius(10)
        .shadow(color: .black.opacity(0.03), radius: 2, y: 1)
    }
}

struct CreateTimeOffSheet: View {
    @Binding var startDate: Date
    @Binding var endDate: Date
    @Binding var reason: String
    let onSubmit: () -> Void
    @Environment(\.dismiss) var dismiss

    var body: some View {
        NavigationStack {
            Form {
                DatePicker("Start Date", selection: $startDate, displayedComponents: .date)
                DatePicker("End Date", selection: $endDate, in: startDate..., displayedComponents: .date)

                Section("Reason (Optional)") {
                    TextEditor(text: $reason)
                        .frame(minHeight: 80)
                }
            }
            .navigationTitle("Request Time Off")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Submit") { onSubmit() }
                }
            }
        }
    }
}
