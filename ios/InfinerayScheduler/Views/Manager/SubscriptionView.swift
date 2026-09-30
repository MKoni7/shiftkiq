import SwiftUI

struct SubscriptionView: View {
    @ObservedObject var authStore = AuthStore.shared
    @State private var subscription: Subscription?
    @State private var plans: [SubscriptionPlan] = []
    @State private var isLoading = true
    @State private var interval = "monthly"
    @State private var error: String?

    private var isOwner: Bool {
        authStore.user?.role == .owner || authStore.user?.role == .manager
    }

    var body: some View {
        ScrollView {
            VStack(spacing: 20) {
                if isLoading {
                    ProgressView("Loading subscription…")
                        .padding(.top, 40)
                } else if let error = error {
                    VStack(spacing: 8) {
                        Image(systemName: "exclamationmark.triangle")
                            .font(.largeTitle)
                            .foregroundStyle(.orange)
                        Text(error)
                            .foregroundStyle(.secondary)
                    }
                    .padding(.top, 40)
                } else {
                    currentPlanSection
                    planSelectionSection
                }
            }
            .padding()
        }
        .navigationTitle("Subscription")
        .task { await loadData() }
    }

    // MARK: - Current Plan

    @ViewBuilder
    private var currentPlanSection: some View {
        if let sub = subscription {
            VStack(alignment: .leading, spacing: 12) {
                HStack {
                    VStack(alignment: .leading, spacing: 4) {
                        Text("Current Plan")
                            .font(.headline)
                        Text(sub.plan.capitalized)
                            .font(.title2)
                            .fontWeight(.bold)
                            .foregroundStyle(.indigo)
                    }
                    Spacer()
                    StatusBadge(text: sub.status)
                }

                Text("\(sub.employee_limit >= 9999 ? "Unlimited" : "Up to \(sub.employee_limit)") employees")
                    .font(.subheadline)
                    .foregroundStyle(.secondary)

                if let end = sub.current_period_end {
                    Text("\(sub.status == "trialing" ? "Trial ends" : "Renews"): \(formatDate(end))")
                        .font(.subheadline)
                        .foregroundStyle(.secondary)
                }

                if isOwner && sub.stripe_customer_id != nil {
                    Button {
                        Task { await openBillingPortal() }
                    } label: {
                        Label("Manage Billing", systemImage: "creditcard")
                            .frame(maxWidth: .infinity)
                    }
                    .buttonStyle(.bordered)
                }
            }
            .padding()
            .background(Color(.systemBackground))
            .cornerRadius(12)
            .shadow(color: .black.opacity(0.05), radius: 4, y: 2)
        }
    }

    // MARK: - Plan Selection

    @ViewBuilder
    private var planSelectionSection: some View {
        VStack(alignment: .leading, spacing: 16) {
            HStack {
                Text(subscription?.status == "active" ? "Change Plan" : "Choose a Plan")
                    .font(.headline)
                Spacer()
                Picker("Billing", selection: $interval) {
                    Text("Monthly").tag("monthly")
                    Text("Yearly").tag("yearly")
                }
                .pickerStyle(.segmented)
                .frame(width: 200)
            }

            ForEach(plans) { plan in
                PlanCard(
                    plan: plan,
                    interval: interval,
                    isCurrent: subscription?.plan == plan.id,
                    isOwner: isOwner,
                    onSelect: {
                        Task { await selectPlan(plan.id) }
                    }
                )
            }
        }
    }

    // MARK: - Data Loading

    private func loadData() async {
        do {
            async let subTask = SubscriptionAPI.getSubscription()
            async let plansTask = SubscriptionAPI.getPlans()

            let (sub, plansResp) = try await (subTask, plansTask)
            await MainActor.run {
                subscription = sub
                plans = plansResp.plans.sorted { planOrder($0.id) < planOrder($1.id) }
                isLoading = false
            }
        } catch {
            await MainActor.run {
                self.error = "Failed to load subscription data"
                isLoading = false
            }
        }
    }

    private func selectPlan(_ planId: String) async {
        do {
            let resp = try await SubscriptionAPI.createCheckout(plan: planId, interval: interval)
            if let url = URL(string: resp.checkout_url) {
                await MainActor.run {
                    UIApplication.shared.open(url)
                }
            }
        } catch {
            // Handle silently — user may not be owner
        }
    }

    private func openBillingPortal() async {
        do {
            let resp = try await SubscriptionAPI.createPortalSession()
            if let url = URL(string: resp.portal_url) {
                await MainActor.run {
                    UIApplication.shared.open(url)
                }
            }
        } catch {
            // Handle silently
        }
    }

    private func planOrder(_ id: String) -> Int {
        switch id {
        case "standard": return 0
        case "enterprise": return 1
        default: return 2
        }
    }

    private func formatDate(_ str: String) -> String {
        let iso = ISO8601DateFormatter()

        // Try with fractional seconds first, then without
        for opts: ISO8601DateFormatter.Options in [
            [.withInternetDateTime, .withFractionalSeconds],
            [.withInternetDateTime]
        ] {
            iso.formatOptions = opts
            if let date = iso.date(from: str) {
                let display = DateFormatter()
                display.dateStyle = .medium
                display.timeStyle = .none
                return display.string(from: date)
            }
        }

        // Fallback: try DateFormatter with common formats
        let fallback = DateFormatter()
        fallback.locale = Locale(identifier: "en_US_POSIX")
        for fmt in ["yyyy-MM-dd'T'HH:mm:ss", "yyyy-MM-dd"] {
            fallback.dateFormat = fmt
            if let date = fallback.date(from: str) {
                let display = DateFormatter()
                display.dateStyle = .medium
                display.timeStyle = .none
                return display.string(from: date)
            }
        }

        return str
    }
}

// MARK: - Plan Card

private struct PlanCard: View {
    let plan: SubscriptionPlan
    let interval: String
    let isCurrent: Bool
    let isOwner: Bool
    let onSelect: () -> Void

    private var price: Int {
        interval == "monthly" ? plan.price_monthly : plan.price_yearly
    }

    private var perMonth: Int {
        interval == "monthly" ? plan.price_monthly : plan.price_yearly / 12
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack {
                VStack(alignment: .leading, spacing: 2) {
                    HStack {
                        Text(plan.name)
                            .font(.headline)
                        if isCurrent {
                            Text("Current")
                                .font(.caption)
                                .fontWeight(.semibold)
                                .foregroundStyle(.white)
                                .padding(.horizontal, 8)
                                .padding(.vertical, 2)
                                .background(Color.indigo)
                                .cornerRadius(8)
                        }
                    }
                    Text("\(plan.employee_limit >= 9999 ? "Unlimited" : "Up to \(plan.employee_limit)") employees")
                        .font(.subheadline)
                        .foregroundStyle(.secondary)
                }
                Spacer()
                VStack(alignment: .trailing) {
                    Text("$\(perMonth / 100)")
                        .font(.title2)
                        .fontWeight(.bold)
                    + Text("/mo")
                        .font(.caption)
                        .foregroundColor(.secondary)
                    if interval == "yearly" {
                        Text("$\(price / 100)/yr")
                            .font(.caption)
                            .foregroundStyle(.secondary)
                    }
                }
            }

            if isOwner {
                Button {
                    onSelect()
                } label: {
                    Text(isCurrent ? "Current Plan" : "Select Plan")
                        .frame(maxWidth: .infinity)
                }
                .buttonStyle(.borderedProminent)
                .tint(isCurrent ? .gray : .indigo)
                .disabled(isCurrent)
            }
        }
        .padding()
        .background(isCurrent ? Color.indigo.opacity(0.05) : Color(.systemBackground))
        .overlay(
            RoundedRectangle(cornerRadius: 12)
                .stroke(isCurrent ? Color.indigo : Color(.separator), lineWidth: isCurrent ? 2 : 1)
        )
        .cornerRadius(12)
    }
}
