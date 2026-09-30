import Foundation

struct CountryInfo: Codable, Identifiable {
    var id: String { code }
    let code: String
    let name: String
    let count: Int
}

struct CountryHolidayPreview: Codable, Identifiable {
    var id: String { date + name }
    let name: String
    let date: String
    let recurring: Bool
}

struct HolidaysAPI {
    private static let api = APIClient.shared

    static func list(year: Int? = nil) async throws -> [Holiday] {
        var params: [String: String] = [:]
        if let year { params["year"] = String(year) }
        return try await api.get("/holidays/", queryParams: params.isEmpty ? nil : params)
    }

    static func check(start: String, end: String) async throws -> [Holiday] {
        try await api.get("/holidays/check", queryParams: ["start": start, "end": end])
    }

    static func create(payload: [String: AnyCodable]) async throws -> Holiday {
        try await api.post("/holidays/", body: payload)
    }

    static func update(id: String, payload: [String: AnyCodable]) async throws -> Holiday {
        try await api.put("/holidays/\(id)", body: payload)
    }

    static func remove(id: String) async throws {
        try await api.delete("/holidays/\(id)")
    }

    // Country import
    static func countries() async throws -> [CountryInfo] {
        try await api.get("/holidays/countries")
    }

    static func previewCountry(code: String, year: Int) async throws -> [CountryHolidayPreview] {
        try await api.get("/holidays/countries/\(code)", queryParams: ["year": String(year)])
    }

    static func importCountry(code: String, year: Int) async throws -> [Holiday] {
        try await api.post("/holidays/countries/\(code)/import", queryParams: ["year": String(year)])
    }
}
