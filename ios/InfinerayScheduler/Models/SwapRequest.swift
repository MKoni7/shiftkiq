import Foundation

struct SwapRequest: Codable, Identifiable {
    let id: String
    let shift_id: String
    let shift_title: String?
    let shift_date: String?
    let requester_id: String
    let requester_name: String?
    let target_worker_id: String?
    let target_worker_name: String?
    let responder_id: String?
    let responder_name: String?
    let status: SwapStatus
    let reason: String?
    let manager_notes: String?
    let created_at: String
}

enum SwapStatus: String, Codable {
    case pending
    case pendingApproval = "pending_approval"
    case approved
    case denied
    case cancelled
}

struct SwapCreatePayload: Codable {
    let shift_id: String
    let target_worker_id: String?
    let reason: String?
}

struct SwapReviewPayload: Codable {
    let status: String
    let manager_notes: String?
}

struct ShiftBid: Codable, Identifiable {
    let id: String
    let shift_id: String
    let worker_id: String
    let worker_name: String?
    let priority: Int
    let message: String?
    let status: BidStatus
    let created_at: String
}

enum BidStatus: String, Codable {
    case pending
    case accepted
    case rejected
}

struct BidCreatePayload: Codable {
    let shift_id: String
    let priority: Int?
    let message: String?
}
