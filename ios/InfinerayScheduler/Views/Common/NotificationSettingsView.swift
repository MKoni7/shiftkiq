import SwiftUI

struct NotificationSettingsSection: View {
    @State private var prefs: NotificationPreferences = .defaults
    @State private var isLoading = true
    @State private var isSaving = false
    @State private var error: String?
    @State private var success: String?

    var body: some View {
        VStack(spacing: 16) {
            if isLoading {
                ProgressView("Loading settings…")
                    .frame(maxWidth: .infinity, minHeight: 100)
            } else {
                if let err = error {
                    ErrorBanner(message: err) { error = nil }
                }
                if let msg = success {
                    HStack {
                        Image(systemName: "checkmark.circle.fill").foregroundColor(.success)
                        Text(msg).foregroundColor(.success)
                    }
                    .font(.subheadline)
                }

                // Open shifts — 3-way picker
                VStack(alignment: .leading, spacing: 8) {
                    Label("Open Shift Notifications", systemImage: "calendar.badge.plus")
                        .font(.subheadline).fontWeight(.medium)
                    Text("Choose which open shifts you want to be notified about")
                        .font(.caption).foregroundColor(.secondary)
                    Picker("Open Shifts", selection: $prefs.open_shifts) {
                        Text("All Shifts").tag("all")
                        Text("Matching Only").tag("matching")
                        Text("None").tag("none")
                    }
                    .pickerStyle(.segmented)
                    .onChange(of: prefs.open_shifts) { _ in savePreference("open_shifts", AnyCodable(prefs.open_shifts)) }
                }
                .padding()
                .background(Color(.systemBackground))
                .cornerRadius(12)

                // Toggle rows
                VStack(spacing: 0) {
                    SettingsToggleRow(icon: "calendar", title: "Schedule Published", subtitle: "When a new schedule is published", isOn: $prefs.schedule_published) {
                        savePreference("schedule_published", AnyCodable(prefs.schedule_published))
                    }
                    Divider().padding(.leading, 48)
                    SettingsToggleRow(icon: "calendar.badge.clock", title: "Shift Assigned", subtitle: "When you are assigned to a shift", isOn: $prefs.shift_assigned) {
                        savePreference("shift_assigned", AnyCodable(prefs.shift_assigned))
                    }
                    Divider().padding(.leading, 48)
                    SettingsToggleRow(icon: "calendar.badge.minus", title: "Shift Cancelled", subtitle: "When a shift you are on is cancelled", isOn: $prefs.shift_cancelled) {
                        savePreference("shift_cancelled", AnyCodable(prefs.shift_cancelled))
                    }
                    Divider().padding(.leading, 48)
                    SettingsToggleRow(icon: "calendar.badge.exclamationmark", title: "Shift Updated", subtitle: "When details of your shift change", isOn: $prefs.shift_updated) {
                        savePreference("shift_updated", AnyCodable(prefs.shift_updated))
                    }
                    Divider().padding(.leading, 48)
                    SettingsToggleRow(icon: "arrow.left.arrow.right", title: "Swap Requests", subtitle: "Shift swap and pickup requests", isOn: $prefs.swap_requests) {
                        savePreference("swap_requests", AnyCodable(prefs.swap_requests))
                    }
                    Divider().padding(.leading, 48)
                    SettingsToggleRow(icon: "clock.badge.checkmark", title: "Time Off Updates", subtitle: "When your request is approved or denied", isOn: $prefs.time_off_status) {
                        savePreference("time_off_status", AnyCodable(prefs.time_off_status))
                    }
                    Divider().padding(.leading, 48)
                    SettingsToggleRow(icon: "bell.badge", title: "Shift Reminders", subtitle: "Reminders before upcoming shifts", isOn: $prefs.shift_reminders) {
                        savePreference("shift_reminders", AnyCodable(prefs.shift_reminders))
                    }
                    Divider().padding(.leading, 48)
                    SettingsToggleRow(icon: "newspaper", title: "News & Announcements", subtitle: "Organization news from your manager", isOn: $prefs.news_posts) {
                        savePreference("news_posts", AnyCodable(prefs.news_posts))
                    }
                    Divider().padding(.leading, 48)
                    SettingsToggleRow(icon: "envelope", title: "Email Notifications", subtitle: "Also receive notifications by email", isOn: $prefs.email_notifications) {
                        savePreference("email_notifications", AnyCodable(prefs.email_notifications))
                    }
                }
                .background(Color(.systemBackground))
                .cornerRadius(12)
            }
        }
        .padding(.horizontal)
        .task { await loadPreferences() }
    }

    private func loadPreferences() async {
        do {
            prefs = try await UsersAPI.getPreferences()
            isLoading = false
        } catch {
            self.error = "Failed to load preferences"
            isLoading = false
        }
    }

    private func savePreference(_ key: String, _ value: AnyCodable) {
        isSaving = true
        success = nil
        error = nil
        Task {
            do {
                let updated = try await UsersAPI.updatePreferences(prefs: [key: value])
                prefs = updated
                success = "Saved"
                // Auto-clear success after a brief moment
                try? await Task.sleep(nanoseconds: 1_500_000_000)
                success = nil
            } catch {
                self.error = "Failed to save"
            }
            isSaving = false
        }
    }
}

private struct SettingsToggleRow: View {
    let icon: String
    let title: String
    let subtitle: String
    @Binding var isOn: Bool
    let onChanged: () -> Void

    var body: some View {
        HStack(spacing: 12) {
            Image(systemName: icon)
                .foregroundColor(.brand)
                .frame(width: 28)
            VStack(alignment: .leading, spacing: 2) {
                Text(title)
                    .font(.subheadline)
                    .fontWeight(.medium)
                Text(subtitle)
                    .font(.caption)
                    .foregroundColor(.secondary)
            }
            Spacer()
            Toggle("", isOn: $isOn)
                .labelsHidden()
                .onChange(of: isOn) { _ in onChanged() }
        }
        .padding(.horizontal)
        .padding(.vertical, 10)
    }
}
