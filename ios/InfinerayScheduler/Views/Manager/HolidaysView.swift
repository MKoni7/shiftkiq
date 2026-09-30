import SwiftUI

struct HolidaysView: View {
    @State private var holidays: [Holiday] = []
    @State private var isLoading = false
    @State private var year: Int = Calendar.current.component(.year, from: Date())
    @State private var showImport = false

    var body: some View {
        List {
            Section {
                HStack {
                    Picker("Year", selection: $year) {
                        ForEach((year - 1)...(year + 2), id: \.self) { y in
                            Text(String(y)).tag(y)
                        }
                    }
                    .pickerStyle(.menu)

                    Spacer()

                    Button {
                        showImport = true
                    } label: {
                        Label("Import by Country", systemImage: "globe")
                            .font(.subheadline)
                    }
                }
            }

            if holidays.isEmpty && !isLoading {
                Section {
                    VStack(spacing: 8) {
                        Image(systemName: "calendar.badge.plus")
                            .font(.system(size: 36))
                            .foregroundColor(.secondary)
                        Text("No holidays set for \(String(year))")
                            .font(.subheadline)
                            .foregroundColor(.secondary)
                        Text("Import holidays by country to get started quickly.")
                            .font(.caption)
                            .foregroundColor(.secondary)
                            .multilineTextAlignment(.center)
                    }
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 24)
                }
            } else {
                Section("\(holidays.count) holiday\(holidays.count == 1 ? "" : "s")") {
                    ForEach(holidays) { h in
                        HStack {
                            VStack(alignment: .leading, spacing: 2) {
                                HStack(spacing: 6) {
                                    Text(h.name)
                                        .font(.subheadline.weight(.medium))
                                    if h.recurring {
                                        Text("Yearly")
                                            .font(.caption2.weight(.medium))
                                            .foregroundColor(.blue)
                                            .padding(.horizontal, 5)
                                            .padding(.vertical, 1)
                                            .background(.blue.opacity(0.1))
                                            .clipShape(Capsule())
                                    }
                                    if h.is_closed {
                                        Text("Closed")
                                            .font(.caption2.weight(.medium))
                                            .foregroundColor(.red)
                                            .padding(.horizontal, 5)
                                            .padding(.vertical, 1)
                                            .background(.red.opacity(0.1))
                                            .clipShape(Capsule())
                                    }
                                }
                                Text(formatDate(h.date))
                                    .font(.caption)
                                    .foregroundColor(.secondary)
                            }
                            Spacer()
                        }
                    }
                    .onDelete(perform: deleteHoliday)
                }
            }
        }
        .navigationTitle("Holidays")
        .refreshable { await load() }
        .task { await load() }
        .onChange(of: year) { _ in Task { await load() } }
        .sheet(isPresented: $showImport) {
            CountryImportSheet(year: year) {
                Task { await load() }
            }
        }
    }

    private func load() async {
        isLoading = true
        defer { isLoading = false }
        do {
            holidays = try await HolidaysAPI.list(year: year)
        } catch {
            print("HolidaysView load error: \(error)")
        }
    }

    private func deleteHoliday(at offsets: IndexSet) {
        for index in offsets {
            let h = holidays[index]
            Task {
                do {
                    try await HolidaysAPI.remove(id: h.id)
                    await load()
                } catch {
                    print("Delete error: \(error)")
                }
            }
        }
    }

    private func formatDate(_ str: String) -> String {
        let f = DateFormatter()
        f.dateFormat = "yyyy-MM-dd"
        guard let d = f.date(from: str) else { return str }
        f.dateFormat = "EEEE, MMMM d, yyyy"
        return f.string(from: d)
    }
}

// MARK: - Country Import Sheet

struct CountryImportSheet: View {
    let year: Int
    let onImported: () -> Void
    @Environment(\.dismiss) private var dismiss

    @State private var countries: [CountryInfo] = []
    @State private var selectedCode = ""
    @State private var preview: [CountryHolidayPreview] = []
    @State private var isLoadingPreview = false
    @State private var isImporting = false

    var body: some View {
        NavigationStack {
            List {
                Section {
                    Text("Select a country to auto-add its public holidays for \(String(year)). Duplicates will be skipped.")
                        .font(.subheadline)
                        .foregroundColor(.secondary)
                }

                Section("Country") {
                    Picker("Country", selection: $selectedCode) {
                        Text("Select a country…").tag("")
                        ForEach(countries) { c in
                            Text("\(c.name) (\(c.count))").tag(c.code)
                        }
                    }
                    .pickerStyle(.menu)
                }

                if isLoadingPreview {
                    Section {
                        ProgressView("Loading preview…")
                            .frame(maxWidth: .infinity)
                    }
                }

                if !preview.isEmpty {
                    Section("\(preview.count) holidays") {
                        ForEach(preview) { h in
                            HStack {
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(h.name)
                                        .font(.subheadline.weight(.medium))
                                    Text(formatPreviewDate(h.date))
                                        .font(.caption)
                                        .foregroundColor(.secondary)
                                }
                                Spacer()
                                if h.recurring {
                                    Image(systemName: "arrow.clockwise")
                                        .font(.caption)
                                        .foregroundColor(.blue)
                                }
                            }
                        }
                    }
                }
            }
            .navigationTitle("Import Holidays")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button {
                        Task { await doImport() }
                    } label: {
                        if isImporting {
                            ProgressView()
                        } else {
                            Text("Import")
                        }
                    }
                    .disabled(selectedCode.isEmpty || isImporting)
                }
            }
            .task { await loadCountries() }
            .onChange(of: selectedCode) { code in
                guard !code.isEmpty else { preview = []; return }
                Task { await loadPreview(code) }
            }
        }
    }

    private func loadCountries() async {
        do {
            countries = try await HolidaysAPI.countries()
        } catch {
            print("Load countries error: \(error)")
        }
    }

    private func loadPreview(_ code: String) async {
        isLoadingPreview = true
        defer { isLoadingPreview = false }
        do {
            preview = try await HolidaysAPI.previewCountry(code: code, year: year)
        } catch {
            preview = []
        }
    }

    private func doImport() async {
        isImporting = true
        defer { isImporting = false }
        do {
            let imported = try await HolidaysAPI.importCountry(code: selectedCode, year: year)
            print("Imported \(imported.count) holidays")
            onImported()
            dismiss()
        } catch {
            print("Import error: \(error)")
        }
    }

    private func formatPreviewDate(_ str: String) -> String {
        let f = DateFormatter()
        f.dateFormat = "yyyy-MM-dd"
        guard let d = f.date(from: str) else { return str }
        f.dateFormat = "EEEE, MMMM d"
        return f.string(from: d)
    }
}
