import SwiftUI

// MARK: - Safe Array Subscript

extension Collection {
    subscript(safe index: Index) -> Element? {
        indices.contains(index) ? self[index] : nil
    }
}

// MARK: - Color Extensions

extension Color {
    init(hex: String) {
        let hex = hex.trimmingCharacters(in: CharacterSet.alphanumerics.inverted)
        var int: UInt64 = 0
        Scanner(string: hex).scanHexInt64(&int)
        let a, r, g, b: UInt64
        switch hex.count {
        case 3:
            (a, r, g, b) = (255, (int >> 8) * 17, (int >> 4 & 0xF) * 17, (int & 0xF) * 17)
        case 6:
            (a, r, g, b) = (255, int >> 16, int >> 8 & 0xFF, int & 0xFF)
        case 8:
            (a, r, g, b) = (int >> 24, int >> 16 & 0xFF, int >> 8 & 0xFF, int & 0xFF)
        default:
            (a, r, g, b) = (255, 0, 0, 0)
        }
        self.init(
            .sRGB,
            red: Double(r) / 255,
            green: Double(g) / 255,
            blue: Double(b) / 255,
            opacity: Double(a) / 255
        )
    }
}

// MARK: - Brand Colors

extension Color {
    static let brand = Color(hex: "6366f1")       // Indigo-500
    static let brandLight = Color(hex: "818cf8")   // Indigo-400
    static let brandDark = Color(hex: "4f46e5")    // Indigo-600
    static let success = Color(hex: "22c55e")
    static let warning = Color(hex: "f59e0b")
    static let danger = Color(hex: "ef4444")
    static let info = Color(hex: "3b82f6")
}

// MARK: - Date Helpers

struct DateHelper {
    static let apiDateFormatter: DateFormatter = {
        let f = DateFormatter()
        f.dateFormat = "yyyy-MM-dd"
        f.locale = Locale(identifier: "en_US_POSIX")
        return f
    }()

    static let displayDateFormatter: DateFormatter = {
        let f = DateFormatter()
        f.dateFormat = "MMM d, yyyy"
        return f
    }()

    static let shortDateFormatter: DateFormatter = {
        let f = DateFormatter()
        f.dateFormat = "MMM d"
        return f
    }()

    static let dayFormatter: DateFormatter = {
        let f = DateFormatter()
        f.dateFormat = "EEE"
        return f
    }()

    static let fullDayFormatter: DateFormatter = {
        let f = DateFormatter()
        f.dateFormat = "EEEE"
        return f
    }()

    static let timeFormatter: DateFormatter = {
        let f = DateFormatter()
        f.dateFormat = "h:mm a"
        return f
    }()

    static func weekStart(for date: Date = Date()) -> String {
        let calendar = Calendar.current
        let weekday = calendar.component(.weekday, from: date)
        let daysToMonday = (weekday == 1) ? -6 : (2 - weekday)
        let monday = calendar.date(byAdding: .day, value: daysToMonday, to: date)!
        return apiDateFormatter.string(from: monday)
    }

    static func weekDates(from weekStart: String) -> [Date] {
        guard let startDate = apiDateFormatter.date(from: weekStart) else { return [] }
        return (0..<7).compactMap { Calendar.current.date(byAdding: .day, value: $0, to: startDate) }
    }

    static func formatAPIDate(_ dateString: String) -> String {
        guard let date = apiDateFormatter.date(from: dateString) else { return dateString }
        return displayDateFormatter.string(from: date)
    }

    static func formatTime(_ timeString: String) -> String {
        // Input: "HH:mm" or "HH:mm:ss"
        let parts = timeString.split(separator: ":")
        guard parts.count >= 2, let hour = Int(parts[0]), let minute = Int(parts[1]) else { return timeString }
        let period = hour >= 12 ? "PM" : "AM"
        let displayHour = hour == 0 ? 12 : (hour > 12 ? hour - 12 : hour)
        return String(format: "%d:%02d %@", displayHour, minute, period)
    }

    static func dayName(for dayOfWeek: Int) -> String {
        let days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
        guard dayOfWeek >= 0, dayOfWeek < 7 else { return "?" }
        return days[dayOfWeek]
    }

    static func fullDayName(for dayOfWeek: Int) -> String {
        let days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
        guard dayOfWeek >= 0, dayOfWeek < 7 else { return "?" }
        return days[dayOfWeek]
    }

    static func greetingForTimeOfDay() -> String {
        let hour = Calendar.current.component(.hour, from: Date())
        if hour < 12 { return "Good morning" }
        if hour < 17 { return "Good afternoon" }
        return "Good evening"
    }

    static func addWeeks(_ weeks: Int, to weekStart: String) -> String {
        guard let date = apiDateFormatter.date(from: weekStart),
              let newDate = Calendar.current.date(byAdding: .weekOfYear, value: weeks, to: date)
        else { return weekStart }
        return apiDateFormatter.string(from: newDate)
    }

    static func addDays(_ days: Int, to dateStr: String) -> String {
        guard let date = apiDateFormatter.date(from: dateStr),
              let newDate = Calendar.current.date(byAdding: .day, value: days, to: date)
        else { return dateStr }
        return apiDateFormatter.string(from: newDate)
    }
}

// MARK: - Status Helpers

func statusColor(_ status: String) -> Color {
    switch status.lowercased() {
    case "open", "pending": return .warning
    case "assigned", "approved", "accepted": return .success
    case "completed": return .info
    case "cancelled", "denied", "rejected": return .danger
    case "draft": return .secondary
    case "published": return .brand
    default: return .secondary
    }
}

func statusIcon(_ status: String) -> String {
    switch status.lowercased() {
    case "open": return "circle.dashed"
    case "assigned": return "person.fill.checkmark"
    case "completed": return "checkmark.circle.fill"
    case "cancelled": return "xmark.circle.fill"
    case "pending": return "clock.fill"
    case "approved", "accepted": return "checkmark.seal.fill"
    case "denied", "rejected": return "xmark.seal.fill"
    case "draft": return "doc.fill"
    case "published": return "paperplane.fill"
    default: return "questionmark.circle"
    }
}
