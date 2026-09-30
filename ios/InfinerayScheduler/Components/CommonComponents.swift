import SwiftUI

// MARK: - Min Tap Area Button Style
// Ensures every button meets Apple's 44pt minimum touch target guideline.
struct MinTapButtonStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .opacity(configuration.isPressed ? 0.65 : 1.0)
            .contentShape(Rectangle())
            .frame(minWidth: 44, minHeight: 44)
    }
}

// MARK: - Primary Button Style
// Full-width brand-colored action button with generous padding.
struct PrimaryButtonStyle: ButtonStyle {
    var isLoading: Bool = false
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.body.weight(.semibold))
            .frame(maxWidth: .infinity)
            .padding(.vertical, 14)
            .padding(.horizontal, 20)
            .background(Color.brand.opacity(configuration.isPressed ? 0.8 : 1.0))
            .foregroundColor(.white)
            .cornerRadius(12)
            .contentShape(Rectangle())
            .animation(.easeInOut(duration: 0.1), value: configuration.isPressed)
    }
}

// MARK: - Secondary Button Style
struct SecondaryButtonStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.body.weight(.medium))
            .frame(maxWidth: .infinity)
            .padding(.vertical, 14)
            .padding(.horizontal, 20)
            .background(Color(.systemGray5).opacity(configuration.isPressed ? 0.6 : 1.0))
            .foregroundColor(.primary)
            .cornerRadius(12)
            .contentShape(Rectangle())
            .animation(.easeInOut(duration: 0.1), value: configuration.isPressed)
    }
}

struct StatCard: View {
    let title: String
    let value: String
    let icon: String
    var color: Color = .brand
    var subtitle: String? = nil

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack {
                Image(systemName: icon)
                    .font(.title2)
                    .foregroundColor(color)
                Spacer()
            }
            Text(value)
                .font(.title)
                .fontWeight(.bold)
                .foregroundColor(.primary)
            Text(title)
                .font(.caption)
                .foregroundColor(.secondary)
            if let subtitle {
                Text(subtitle)
                    .font(.caption2)
                    .foregroundColor(.secondary)
            }
        }
        .padding()
        .background(Color(.systemBackground))
        .cornerRadius(12)
        .shadow(color: .black.opacity(0.05), radius: 4, y: 2)
    }
}

struct StatusBadge: View {
    let text: String
    var color: Color? = nil

    var body: some View {
        Text(text.capitalized)
            .font(.caption2)
            .fontWeight(.semibold)
            .padding(.horizontal, 8)
            .padding(.vertical, 3)
            .background((color ?? statusColor(text)).opacity(0.15))
            .foregroundColor(color ?? statusColor(text))
            .cornerRadius(6)
    }
}

struct WorkerTypeBadge: View {
    let name: String
    let colorHex: String?

    var body: some View {
        HStack(spacing: 4) {
            Circle()
                .fill(Color(hex: colorHex ?? "6366f1"))
                .frame(width: 8, height: 8)
            Text(name)
                .font(.caption)
                .foregroundColor(.secondary)
        }
    }
}

struct LoadingView: View {
    var message: String = "Loading..."

    var body: some View {
        VStack(spacing: 16) {
            ProgressView()
                .scaleEffect(1.2)
            Text(message)
                .font(.subheadline)
                .foregroundColor(.secondary)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }
}

struct ErrorBanner: View {
    let message: String
    var onDismiss: (() -> Void)? = nil

    var body: some View {
        HStack {
            Image(systemName: "exclamationmark.triangle.fill")
                .foregroundColor(.danger)
            Text(message)
                .font(.subheadline)
                .foregroundColor(.primary)
            Spacer()
            if let onDismiss {
                Button(action: onDismiss) {
                    Image(systemName: "xmark")
                        .font(.caption)
                        .foregroundColor(.secondary)
                }
            }
        }
        .padding()
        .background(Color.danger.opacity(0.1))
        .cornerRadius(8)
    }
}

struct EmptyStateView: View {
    let icon: String
    let title: String
    var message: String? = nil

    var body: some View {
        VStack(spacing: 12) {
            Image(systemName: icon)
                .font(.system(size: 48))
                .foregroundColor(.secondary.opacity(0.5))
            Text(title)
                .font(.headline)
                .foregroundColor(.secondary)
            if let message {
                Text(message)
                    .font(.subheadline)
                    .foregroundColor(.secondary.opacity(0.8))
                    .multilineTextAlignment(.center)
            }
        }
        .frame(maxWidth: .infinity)
        .padding(40)
    }
}

struct SectionHeader: View {
    let title: String
    var action: String? = nil
    var onAction: (() -> Void)? = nil

    var body: some View {
        HStack {
            Text(title)
                .font(.headline)
                .foregroundColor(.primary)
            Spacer()
            if let action, let onAction {
                Button(action, action: onAction)
                    .font(.subheadline)
                    .foregroundColor(.brand)
            }
        }
    }
}

struct ShiftCard: View {
    let shift: Shift

    var body: some View {
        HStack(spacing: 12) {
            RoundedRectangle(cornerRadius: 3)
                .fill(Color(hex: shift.worker_type_color ?? "6366f1"))
                .frame(width: 4)

            VStack(alignment: .leading, spacing: 4) {
                Text(shift.title)
                    .font(.subheadline)
                    .fontWeight(.medium)
                HStack(spacing: 8) {
                    Label(
                        "\(DateHelper.formatTime(shift.start_time)) - \(DateHelper.formatTime(shift.end_time))",
                        systemImage: "clock"
                    )
                    .font(.caption)
                    .foregroundColor(.secondary)
                }
                if let workerName = shift.assigned_worker_name {
                    Label(workerName, systemImage: "person.fill")
                        .font(.caption)
                        .foregroundColor(.secondary)
                }
                if let typeName = shift.worker_type_name {
                    WorkerTypeBadge(name: typeName, colorHex: shift.worker_type_color)
                }
            }

            Spacer()

            StatusBadge(text: shift.status.rawValue)
        }
        .padding()
        .background(Color(.systemBackground))
        .cornerRadius(10)
        .shadow(color: .black.opacity(0.03), radius: 2, y: 1)
    }
}
