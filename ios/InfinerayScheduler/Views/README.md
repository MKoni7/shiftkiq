# iOS Views

SwiftUI screen views and navigation.

## Purpose

Define the visual interface and user interactions for each app screen.

## What Lives Here

- Login, registration, and onboarding views.
- Shift list, schedule, and time clock views.
- Messaging and notification views.
- Settings and profile views.

## How It Connects

- Views observe Stores for data and call store methods for actions.
- Navigation managed via SwiftUI navigation stack.
- Reusable UI extracted to Components.

## Conventions & Gotchas

- Follow MVVM: Views display state; Stores handle logic.
- Use `@EnvironmentObject` or dependency injection for stores.
- Keep views focused on presentation; extract complex logic to stores.
- Use SwiftUI modifiers for consistent styling.
