import Foundation

enum SubscriptionAPI {
    static func getSubscription() async throws -> Subscription {
        try await APIClient.shared.request(method: "GET", path: "/subscription")
    }

    static func getPlans() async throws -> PlansResponse {
        try await APIClient.shared.request(method: "GET", path: "/subscription/plans")
    }

    static func createCheckout(plan: String, interval: String) async throws -> CheckoutResponse {
        let body: [String: String] = ["plan": plan, "interval": interval]
        return try await APIClient.shared.request(method: "POST", path: "/subscription/checkout", body: body)
    }

    static func createPortalSession() async throws -> PortalResponse {
        return try await APIClient.shared.request(method: "POST", path: "/subscription/portal")
    }
}
