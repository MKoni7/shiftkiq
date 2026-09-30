import SwiftUI

struct SwapRequestsView: View {
    @ObservedObject var authStore = AuthStore.shared
    @State private var swaps: [SwapRequest] = []
    @State private var myShifts: [Shift] = []
    @State private var isLoading = true
    @State private var showCreateSheet = false
    @State private var errorMessage: String?

    // Create form
    @State private var selectedShiftId = ""
    @State private var swapReason = ""

    private var pendingSwaps: [SwapRequest] {
        swaps.filter { $0.status == .pending || $0.status == .pendingApproval }
    }

    private var historySwaps: [SwapRequest] {
        swaps.filter { $0.status != .pending && $0.status != .pendingApproval }
    }

    var body: some View {
        NavigationStack {
            Group {
                if isLoading {
                    LoadingView()
                } else {
                    ScrollView {
                        VStack(alignment: .leading, spacing: 20) {
                            if !pendingSwaps.isEmpty {
                                VStack(alignment: .leading, spacing: 12) {
                                    SectionHeader(title: "Pending Requests")
                                        .padding(.horizontal)
                                    ForEach(pendingSwaps) { swap in
                                        SwapCardView(swap: swap)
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
                }
            }
            .background(Color(.systemGroupedBackground))
            .navigationTitle("Shift Swaps")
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
                CreateSwapSheet(
                    shifts: myShifts,
                    selectedShiftId: $selectedShiftId,
                    reason: $swapReason
                ) {
                    Task { await createSwap() }
                }
            }
        }
    }

    private func loadData() async {
        isLoading = swaps.isEmpty
        do {
            async let swapsTask = SwapAPI.mySwaps()
            async let shiftsTask = ShiftsAPI.list(weekStart: DateHelper.weekStart())
            swaps = try await swapsTask
            let allShifts = try await shiftsTask
            myShifts = allShifts.filter { $0.assigned_to == authStore.user?.id }
        } catch {
            errorMessage = error.localizedDescription
        }
        isLoading = false
    }

    private func createSwap() async {
        guard !selectedShiftId.isEmpty else { return }
        do {
            _ = try await SwapAPI.requestSwap(payload: SwapCreatePayload(
                shift_id: selectedShiftId,
                target_worker_id: nil,
                reason: swapReason.isEmpty ? nil : swapReason
            ))
            showCreateSheet = false
            swapReason = ""
            selectedShiftId = ""
            await loadData()
        } catch let error as APIError {
            errorMessage = error.errorDescription
        } catch {
            errorMessage = error.localizedDescription
        }
    }
}

struct SwapCardView: View {
    let swap: SwapRequest

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack {
                VStack(alignment: .leading, spacing: 4) {
                    if let title = swap.shift_title {
                        Text(title)
                            .font(.subheadline)
                            .fontWeight(.medium)
                    }
                    if let date = swap.shift_date {
                        Text(DateHelper.formatAPIDate(date))
                            .font(.caption)
                            .foregroundColor(.secondary)
                    }
                }
                Spacer()
                StatusBadge(text: swap.status.rawValue)
            }

            if let reason = swap.reason, !reason.isEmpty {
                Text(reason)
                    .font(.caption)
                    .foregroundColor(.secondary)
            }

            if let target = swap.target_worker_name {
                Label("Swap with: \(target)", systemImage: "person.2")
                    .font(.caption)
                    .foregroundColor(.secondary)
            }

            if let responder = swap.responder_name {
                Label("\(responder) wants to pick up", systemImage: "person.fill.checkmark")
                    .font(.caption)
                    .foregroundColor(.blue)
            }
        }
        .padding()
        .background(swap.status == .pending ? Color.warning.opacity(0.05) : Color(.systemBackground))
        .cornerRadius(10)
        .shadow(color: .black.opacity(0.03), radius: 2, y: 1)
    }
}

struct CreateSwapSheet: View {
    let shifts: [Shift]
    @Binding var selectedShiftId: String
    @Binding var reason: String
    let onSubmit: () -> Void
    @Environment(\.dismiss) var dismiss

    var body: some View {
        NavigationStack {
            Form {
                Section("Select Shift") {
                    Picker("Shift", selection: $selectedShiftId) {
                        Text("Select a shift").tag("")
                        ForEach(shifts) { shift in
                            Text("\(shift.title) — \(DateHelper.formatAPIDate(shift.date))")
                                .tag(shift.id)
                        }
                    }
                }

                Section("Reason (Optional)") {
                    TextEditor(text: $reason)
                        .frame(minHeight: 80)
                }
            }
            .navigationTitle("New Swap Request")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Submit") { onSubmit() }
                        .disabled(selectedShiftId.isEmpty)
                }
            }
        }
    }
}
