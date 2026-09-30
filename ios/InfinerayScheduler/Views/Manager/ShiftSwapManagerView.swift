import SwiftUI

struct ShiftSwapManagerView: View {
    @State private var swaps: [SwapRequest] = []
    @State private var isLoading = true

    private var pendingSwaps: [SwapRequest] { swaps.filter { $0.status == .pending || $0.status == .pendingApproval } }
    private var historySwaps: [SwapRequest] { swaps.filter { $0.status != .pending && $0.status != .pendingApproval } }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 20) {
                if !pendingSwaps.isEmpty {
                    VStack(alignment: .leading, spacing: 12) {
                        HStack {
                            SectionHeader(title: "Pending Requests (\(pendingSwaps.count))")
                            Spacer()
                            Button("Approve All") {
                                Task { await approveAll() }
                            }
                            .font(.caption)
                            .foregroundColor(.success)
                        }
                        .padding(.horizontal)

                        ForEach(pendingSwaps) { swap in
                            ManagerSwapCard(swap: swap) { status in
                                Task { await review(swap, status: status) }
                            }
                            .padding(.horizontal)
                        }
                    }
                }

                VStack(alignment: .leading, spacing: 12) {
                    SectionHeader(title: "History")
                        .padding(.horizontal)

                    if historySwaps.isEmpty && pendingSwaps.isEmpty {
                        EmptyStateView(icon: "arrow.left.arrow.right", title: "No Swap Requests")
                    } else {
                        ForEach(historySwaps) { swap in
                            SwapCardView(swap: swap)
                                .padding(.horizontal)
                        }
                    }
                }
            }
            .padding(.vertical)
        }
        .background(Color(.systemGroupedBackground))
        .navigationTitle("Shift Swaps")
        .refreshable { await loadData() }
        .task { await loadData() }
    }

    private func loadData() async {
        isLoading = swaps.isEmpty
        do { swaps = try await SwapAPI.allSwaps() } catch { }
        isLoading = false
    }

    private func review(_ swap: SwapRequest, status: String) async {
        do {
            try await SwapAPI.reviewSwap(id: swap.id, payload: SwapReviewPayload(status: status, manager_notes: nil))
            await loadData()
        } catch { }
    }

    private func approveAll() async {
        for swap in pendingSwaps {
            try? await SwapAPI.reviewSwap(id: swap.id, payload: SwapReviewPayload(status: "approved", manager_notes: nil))
        }
        await loadData()
    }
}

struct ManagerSwapCard: View {
    let swap: SwapRequest
    let onAction: (String) -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack {
                VStack(alignment: .leading, spacing: 4) {
                    Text(swap.requester_name ?? "Worker")
                        .font(.subheadline)
                        .fontWeight(.medium)
                    if let title = swap.shift_title {
                        Text(title)
                            .font(.caption)
                            .foregroundColor(.primary)
                    }
                    if let date = swap.shift_date {
                        Text(DateHelper.formatAPIDate(date))
                            .font(.caption)
                            .foregroundColor(.secondary)
                    }
                    if let target = swap.target_worker_name {
                        Text("→ \(target)")
                            .font(.caption)
                            .foregroundColor(.brand)
                    } else if let responder = swap.responder_name {
                        Text("\(responder) wants to pick up")
                            .font(.caption)
                            .fontWeight(.medium)
                            .foregroundColor(.blue)
                    } else {
                        Text("Open for anyone")
                            .font(.caption)
                            .foregroundColor(.secondary)
                    }
                    if let reason = swap.reason, !reason.isEmpty {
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
