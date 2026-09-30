# iOS State Stores

Observable state management for the iOS app.

## Purpose

Manage application state and provide reactive data to SwiftUI views.

## What Lives Here

- AuthStore — Current user, token, authentication state.
- ShiftStore — Shift data, schedules, availability.
- MessageStore — Conversations and messages.
- NotificationStore — Push and in-app notifications.

## How It Connects

- Views observe stores via `@ObservableObject` or `@StateObject`.
- Stores call API modules to fetch/update data.
- AuthStore persists token to UserDefaults.

## Conventions & Gotchas

- Use `@Published` for reactive properties.
- Keep stores focused on their domain.
- Handle loading/error states within stores.
- Auth token stored in UserDefaults with `infineray_*` prefix.
