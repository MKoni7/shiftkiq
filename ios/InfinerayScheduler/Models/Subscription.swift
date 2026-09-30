import Foundation

struct Subscription: Codable, Identifiable {
    let id: String
    let organization_id: String
    let plan: String
    let status: String
    let employee_limit: Int
    let current_period_start: String?
    let current_period_end: String?
    let stripe_customer_id: String?
    let created_at: String
}

struct SubscriptionPlan: Codable, Identifiable {
    let id: String
    let name: String
    let employee_limit: Int
    let price_monthly: Int
    let price_yearly: Int
    let stripe_price_monthly: String
    let stripe_price_yearly: String
}

struct PlansResponse: Codable {
    let plans: [SubscriptionPlan]
}

struct CheckoutResponse: Codable {
    let checkout_url: String
}

struct PortalResponse: Codable {
    let portal_url: String
}
