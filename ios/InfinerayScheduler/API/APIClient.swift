import Foundation

enum APIError: LocalizedError {
    case invalidURL
    case unauthorized
    case serverError(Int, String)
    case decodingError(Error)
    case networkError(Error)
    case unknown

    var errorDescription: String? {
        switch self {
        case .invalidURL: return "Invalid URL"
        case .unauthorized: return "Session expired. Please login again."
        case .serverError(let code, let msg): return "Server error (\(code)): \(msg)"
        case .decodingError(let err): return "Data error: \(err.localizedDescription)"
        case .networkError(let err): return "Network error: \(err.localizedDescription)"
        case .unknown: return "An unknown error occurred"
        }
    }
}

struct ErrorResponse: Codable {
    let detail: String?
}

@MainActor
class APIClient {
    static let shared = APIClient()

    let baseURL = "https://shiftkiq.com/api"
    private let session: URLSession
    private let decoder: JSONDecoder
    private let encoder: JSONEncoder

    private init() {
        let config = URLSessionConfiguration.default
        config.timeoutIntervalForRequest = 30
        session = URLSession(configuration: config)

        decoder = JSONDecoder()
        encoder = JSONEncoder()
    }

    private var token: String? {
        AuthStore.shared.token
    }

    // MARK: - Core Request Methods

    func request<T: Decodable>(
        method: String,
        path: String,
        body: (any Encodable)? = nil,
        queryParams: [String: String]? = nil
    ) async throws -> T {
        let data = try await rawRequest(method: method, path: path, body: body, queryParams: queryParams)
        do {
            return try decoder.decode(T.self, from: data)
        } catch {
            #if DEBUG
            let preview = String(data: data, encoding: .utf8) ?? "<binary>"
            print("⚠️ Decode error for \(T.self) at \(path): \(error)")
            print("⚠️ Response body: \(preview.prefix(500))")
            #endif
            throw APIError.decodingError(error)
        }
    }

    func requestVoid(
        method: String,
        path: String,
        body: (any Encodable)? = nil,
        queryParams: [String: String]? = nil
    ) async throws {
        _ = try await rawRequest(method: method, path: path, body: body, queryParams: queryParams)
    }

    private func rawRequest(
        method: String,
        path: String,
        body: (any Encodable)? = nil,
        queryParams: [String: String]? = nil
    ) async throws -> Data {
        var urlString = "\(baseURL)\(path)"

        if let queryParams, !queryParams.isEmpty {
            var components = URLComponents(string: urlString)!
            components.queryItems = queryParams.map { URLQueryItem(name: $0.key, value: $0.value) }
            urlString = components.url!.absoluteString
        }

        guard let url = URL(string: urlString) else {
            throw APIError.invalidURL
        }

        var request = URLRequest(url: url)
        request.httpMethod = method
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")

        if let token {
            request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        }

        if let body {
            request.httpBody = try encoder.encode(AnyEncodable(body))
        }

        let (data, response): (Data, URLResponse)
        do {
            (data, response) = try await session.data(for: request)
        } catch {
            throw APIError.networkError(error)
        }

        guard let httpResponse = response as? HTTPURLResponse else {
            throw APIError.unknown
        }

        switch httpResponse.statusCode {
        case 200...299:
            return data
        case 401:
            AuthStore.shared.logout()
            throw APIError.unauthorized
        default:
            let errorMsg: String
            if let errResp = try? decoder.decode(ErrorResponse.self, from: data) {
                errorMsg = errResp.detail ?? "Unknown error"
            } else {
                errorMsg = String(data: data, encoding: .utf8) ?? "Unknown error"
            }
            throw APIError.serverError(httpResponse.statusCode, errorMsg)
        }
    }

    // MARK: - Convenience Methods

    func get<T: Decodable>(_ path: String, queryParams: [String: String]? = nil) async throws -> T {
        try await request(method: "GET", path: path, queryParams: queryParams)
    }

    func post<T: Decodable>(_ path: String, body: (any Encodable)? = nil, queryParams: [String: String]? = nil) async throws -> T {
        try await request(method: "POST", path: path, body: body, queryParams: queryParams)
    }

    func put<T: Decodable>(_ path: String, body: (any Encodable)? = nil, queryParams: [String: String]? = nil) async throws -> T {
        try await request(method: "PUT", path: path, body: body, queryParams: queryParams)
    }

    func delete(_ path: String) async throws {
        try await requestVoid(method: "DELETE", path: path)
    }

    func postVoid(_ path: String, body: (any Encodable)? = nil, queryParams: [String: String]? = nil) async throws {
        try await requestVoid(method: "POST", path: path, body: body, queryParams: queryParams)
    }

    func putVoid(_ path: String, body: (any Encodable)? = nil, queryParams: [String: String]? = nil) async throws {
        try await requestVoid(method: "PUT", path: path, body: body, queryParams: queryParams)
    }
}

// MARK: - AnyEncodable Wrapper

private struct AnyEncodable: Encodable {
    private let _encode: (Encoder) throws -> Void

    init(_ wrapped: any Encodable) {
        _encode = { encoder in
            try wrapped.encode(to: encoder)
        }
    }

    func encode(to encoder: Encoder) throws {
        try _encode(encoder)
    }
}
