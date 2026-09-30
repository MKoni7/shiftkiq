# Infineray Scheduler iOS App

Main iOS application source code.

## Purpose

Native iOS scheduling companion app for workers and managers.

## What Lives Here

| Folder | Description |
|--------|-------------|
| [`API/`](API/README.md) | URLSession HTTP client and API endpoints |
| [`Models/`](Models/README.md) | Codable domain entities |
| [`Stores/`](Stores/README.md) | Observable state management |
| [`Views/`](Views/README.md) | SwiftUI screen views |
| [`Components/`](Components/README.md) | Reusable SwiftUI UI components |
| [`Helpers/`](Helpers/README.md) | Utility functions and extensions |
| `InfineraySchedulerApp.swift` | App lifecycle and scene setup |
| `Assets.xcassets/` | Image and color assets |

## How It Connects

- `InfineraySchedulerApp.swift` → Navigation root → Views.
- Views use Stores for state and API for data fetching.
- Models define Codable structs matching backend API schemas.

## Conventions & Gotchas

- MVVM pattern: Views → ViewModels (Stores) → API → Models.
- Auth tokens persisted in UserDefaults (`infineray_*` keys).
- API base URL: `https://infineray.com/api`.
- Use `@Observable` or `@StateObject` for reactive state.
