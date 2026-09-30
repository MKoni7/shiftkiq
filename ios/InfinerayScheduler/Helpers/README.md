# iOS Helpers

Utility functions and Swift extensions.

## Purpose

Shared helpers for common operations across the app.

## What Lives Here

- Date/time formatting utilities.
- String and number extensions.
- Color and font helpers.
- UserDefaults accessors.

## How It Connects

- Used by Views, Stores, and API modules.
- Provide consistent formatting and behavior.

## Conventions & Gotchas

- Keep helpers pure and side-effect free.
- Use Swift extensions for common types.
- Auth-related keys use `infineray_*` prefix.
