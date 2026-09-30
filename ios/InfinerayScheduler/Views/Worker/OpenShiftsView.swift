import SwiftUI

struct OpenShiftsView: View {
    @State private var shifts: [Shift] = []
    @State private var isLoading = true
    @State private var errorMessage: String?
    @State private var showBidSheet = false
    @State private var selectedShift: Shift?
    @State private var bidMessage = ""
    @State private var actionInProgress: String?

    var body: some View {
        NavigationStack {
            Group {
                if isLoading {
                    LoadingView()
                } else if shifts.isEmpty {
                    EmptyStateView(
                        icon: "briefcase",
                        title: "No Open Shifts",
                        message: "There are no shifts available for pickup right now"
                    )
                } else {
                    ScrollView {
                        LazyVStack(spacing: 12) {
                            ForEach(shifts) { shift in
                                OpenShiftCard(shift: shift, actionInProgress: actionInProgress) {
                                    await claimShift(shift)
                                } onBid: {
                                    selectedShift = shift
                                    bidMessage = ""
                                    showBidSheet = true
                                }
                                .padding(.horizontal)
                            }
                        }
                        .padding(.vertical)
                    }
                }
            }
            .background(Color(.systemGroupedBackground))
            .navigationTitle("Open Shifts")
            .refreshable { await loadData() }
            .task { await loadData() }
            .alert("Error", isPresented: .init(
                get: { errorMessage != nil },
                set: { if !$0 { errorMessage = nil } }
            )) {
                Button("OK") { errorMessage = nil }
            } message: {
                Text(errorMessage ?? "")
            }
            .sheet(isPresented: $showBidSheet) {
                BidSheet(shift: selectedShift, message: $bidMessage) {
                    if let shift = selectedShift {
                        Task { await placeBid(shift) }
                    }
                }
            }
        }
    }

    private func loadData() async {
        isLoading = shifts.isEmpty
        do {
            shifts = try await ShiftsAPI.listOpen()
        } catch {
            errorMessage = error.localizedDescription
        }
        isLoading = false
    }

    private func claimShift(_ shift: Shift) async {
        actionInProgress = shift.id
        do {
            _ = try await ShiftsAPI.claim(id: shift.id)
            shifts.removeAll { $0.id == shift.id }
        } catch let error as APIError {
            errorMessage = error.errorDescription
        } catch {
            errorMessage = error.localizedDescription
        }
        actionInProgress = nil
    }

    private func placeBid(_ shift: Shift) async {
        actionInProgress = shift.id
        do {
            _ = try await SwapAPI.placeBid(payload: BidCreatePayload(
                shift_id: shift.id,
                priority: nil,
                message: bidMessage.isEmpty ? nil : bidMessage
            ))
            showBidSheet = false
            errorMessage = nil
            // Optionally show success
        } catch let error as APIError {
            errorMessage = error.errorDescription
        } catch {
            errorMessage = error.localizedDescription
        }
        actionInProgress = nil
    }
}

struct OpenShiftCard: View {
    let shift: Shift
    let actionInProgress: String?
    let onClaim: () async -> Void
    let onBid: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack {
                VStack(alignment: .leading, spacing: 4) {
                    Text(DateHelper.formatAPIDate(shift.date))
                        .font(.caption)
                        .foregroundColor(.secondary)
                    Text(shift.title)
                        .font(.headline)
                }
                Spacer()
                Text(String(format: "%.1fh", shift.duration_hours))
                    .font(.title3)
                    .fontWeight(.bold)
                    .foregroundColor(.brand)
            }

            HStack(spacing: 12) {
                Label(
                    "\(DateHelper.formatTime(shift.start_time)) - \(DateHelper.formatTime(shift.end_time))",
                    systemImage: "clock"
                )
                .font(.subheadline)
                .foregroundColor(.secondary)

                if let type = shift.worker_type_name {
                    WorkerTypeBadge(name: type, colorHex: shift.worker_type_color)
                }
            }

            if let handover = shift.handover_notes, !handover.isEmpty {
                HStack(alignment: .top, spacing: 6) {
                    Image(systemName: "doc.text")
                        .font(.caption)
                        .foregroundColor(.secondary)
                    Text(handover)
                        .font(.caption)
                        .foregroundColor(.secondary)
                        .lineLimit(2)
                }
                .padding(8)
                .background(Color(.systemGray6))
                .cornerRadius(6)
            }

            HStack(spacing: 12) {
                Button {
                    Task { await onClaim() }
                } label: {
                    HStack {
                        if actionInProgress == shift.id {
                            ProgressView().tint(.white)
                        }
                        Text("Claim Now")
                            .fontWeight(.semibold)
                    }
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 10)
                    .background(Color.brand)
                    .foregroundColor(.white)
                    .cornerRadius(8)
                }
                .disabled(actionInProgress == shift.id)

                Button(action: onBid) {
                    Text("Bid")
                        .fontWeight(.semibold)
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 10)
                        .background(Color.brand.opacity(0.1))
                        .foregroundColor(.brand)
                        .cornerRadius(8)
                }
            }
        }
        .padding()
        .background(Color(.systemBackground))
        .cornerRadius(12)
        .shadow(color: .black.opacity(0.05), radius: 4, y: 2)
    }
}

struct BidSheet: View {
    let shift: Shift?
    @Binding var message: String
    let onSubmit: () -> Void
    @Environment(\.dismiss) var dismiss

    var body: some View {
        NavigationStack {
            Form {
                if let shift {
                    Section("Shift") {
                        LabeledContent("Title", value: shift.title)
                        LabeledContent("Date", value: DateHelper.formatAPIDate(shift.date))
                        LabeledContent("Time", value: "\(DateHelper.formatTime(shift.start_time)) - \(DateHelper.formatTime(shift.end_time))")
                    }
                }

                Section("Your Bid") {
                    TextEditor(text: $message)
                        .frame(minHeight: 80)
                    Text("Optional message to the manager")
                        .font(.caption)
                        .foregroundColor(.secondary)
                }
            }
            .navigationTitle("Place Bid")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Submit Bid") { onSubmit() }
                }
            }
        }
    }
}
