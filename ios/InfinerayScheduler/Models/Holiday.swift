import Foundation

struct Holiday: Codable, Identifiable {
    let id: String
    let name: String
    let date: String
    let is_closed: Bool
    let custom_open_time: String?
    let custom_close_time: String?
    let notes: String?
    let recurring: Bool
}
