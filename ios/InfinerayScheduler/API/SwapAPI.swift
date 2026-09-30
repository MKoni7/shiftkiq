import Foundation

struct SwapAPI {
    private static let api = APIClient.shared

    static func requestSwap(payload: SwapCreatePayload) async throws -> SwapRequest {
        try await api.post("/shift-requests/swap", body: payload)
    }

    static func mySwaps() async throws -> [SwapRequest] {
        try await api.get("/shift-requests/swap/my")
    }

    static func allSwaps() async throws -> [SwapRequest] {
        try await api.get("/shift-requests/swap/all")
    }

    static func reviewSwap(id: String, payload: SwapReviewPayload) async throws {
        try await api.putVoid("/shift-requests/swap/\(id)/review", body: payload)
    }

    static func placeBid(payload: BidCreatePayload) async throws -> ShiftBid {
        try await api.post("/shift-requests/bid", body: payload)
    }

    static func getShiftBids(shiftId: String) async throws -> [ShiftBid] {
        try await api.get("/shift-requests/bid/shift/\(shiftId)")
    }

    static func acceptBid(bidId: String) async throws {
        try await api.postVoid("/shift-requests/bid/\(bidId)/accept")
    }
}
