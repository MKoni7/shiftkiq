# iOS App — Infineray Scheduler

Native iOS scheduling app built with SwiftUI.

## Purpose

Mobile companion app for workers and managers. Provides shift viewing, time clocking, messaging, and notifications on iOS devices.

## What Lives Here

| Folder | Description |
|--------|-------------|
| [`InfinerayScheduler/`](InfinerayScheduler/README.md) | Main app source code |
| `InfinerayScheduler.xcodeproj/` | Xcode project (generated from `project.yml`) |
| `InfineraySchedulerUITests/` | UI snapshot and integration tests |
| `project.yml` | XcodeGen project definition |
| `Snapfile` | FastLane snapshot configuration |
| `screenshots/` | App Store screenshot assets |

## How It Connects

- Calls backend API directly via HTTPS (`https://infineray.com/api`).
- Auth: JWT tokens persisted in UserDefaults (`infineray_*` keys).
- Push notifications via FCM/APNs.

## Key Entry Points

- `InfinerayScheduler/InfineraySchedulerApp.swift` — App lifecycle and scene setup
- `InfinerayScheduler/API/` — URLSession HTTP client
- `InfinerayScheduler/Stores/` — Observable state management
- `InfinerayScheduler/Views/` — SwiftUI screen views

## Conventions & Gotchas

- Project generated via XcodeGen from `project.yml` — edit `project.yml`, not `.xcodeproj`.
- Models use `Codable` for JSON serialization matching backend schemas.
- Views follow MVVM pattern with observable stores.
- Use `fastlane snapshot` for screenshot generation.

## What Not to Edit Here

- `InfinerayScheduler.xcodeproj/` — auto-generated from `project.yml`
- `screenshots/` — generated assets for App Store
