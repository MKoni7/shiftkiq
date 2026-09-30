import SwiftUI

struct TimeOffManagerView: View {
    @State private var requests: [TimeOffRequest] = []
    @State private var isLoading = true
    @State private var errorMessage: String?

    private var pendingRequests: [TimeOffRequest] {
        requests.filter { $0.status == .pending }
    }
    private var historyRequests: [TimeOffRequest] {
        requests.filter { $0.status != .pending }
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 20) {
                // Pending
                if !pendingRequests.isEmpty {
                    VStack(alignment: .leading, spacing: 12) {
                        HStack {
                            SectionHeader(title: "Pending Requests (\(pendingRequests.count))")
                            Spacer()
                            Button("Approve All") {
                                Task { await approveAll() }
                            }
                            .font(.caption)
                            .foregroundColor(.success)
                        }
                        .padding(.horizontal)

                        ForEach(pendingRequests) { req in
                            ManagerTimeOffCard(request: req) { status in
                                Task { await review(req, status: status) }
                            }
                            .padding(.horizontal)
                        }
                    }
                }

                // History
                VStack(alignment: .leading, spacing: 12) {
                    SectionHeader(title: "History")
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
        .background(Color(.systemGroupedBackground))
        .navigationTitle("Time Off Requests")
        .refreshable { await loadData() }
        .task { await loadData() }
    }

    private func loadData() async {
        isLoading = requests.isEmpty
        do { requests = try await TimeOffAPI.listAll() } catch { }
        isLoading = false
    }

    private func review(_ req: TimeOffRequest, status: String) async {
        do {
            try await TimeOffAPI.review(id: req.id, payload: TimeOffReviewPayload(status: status, manager_notes: nil))
            await loadData()
        } catch { }
    }

    private func approveAll() async {
        for req in pendingRequests {
            try? await TimeOffAPI.review(id: req.id, payload: TimeOffReviewPayload(status: "approved", manager_notes: nil))
        }
        await loadData()
    }
}

struct ManagerTimeOffCard: View {
    let request: TimeOffRequest
    let onAction: (String) -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack {
                VStack(alignment: .leading, spacing: 4) {
                    Text(request.worker_name ?? "Worker")
                        .font(.subheadline)
                        .fontWeight(.medium)
                    Text("\(DateHelper.formatAPIDate(request.start_date)) — \(DateHelper.formatAPIDate(request.end_date))")
                        .font(.caption)
                        .foregroundColor(.secondary)
                    if let reason = request.reason, !reason.isEmpty {
                        Text(reason)
                            .font(.caption)
                            .foregroundColor(.secondary)
                    }
                }
                Spacer()
            }

            HStack(spacing: 8) {
                Button {
                    onAction("approved")
                } label: {
                    Label("Approve", systemImage: "checkmark")
                        .font(.caption)
                        .fontWeight(.semibold)
                        .padding(.horizontal, 12)
                        .padding(.vertical, 6)
                        .background(Color.success)
                        .foregroundColor(.white)
                        .cornerRadius(6)
                }

                Button {
                    onAction("denied")
                } label: {
                    Label("Deny", systemImage: "xmark")
                        .font(.caption)
                        .fontWeight(.semibold)
                        .padding(.horizontal, 12)
                        .padding(.vertical, 6)
                        .background(Color.danger)
                        .foregroundColor(.white)
                        .cornerRadius(6)
                }
            }
        }
        .padding()
        .background(Color.warning.opacity(0.05))
        .cornerRadius(10)
    }
}
