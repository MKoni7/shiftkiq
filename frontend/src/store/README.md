# State Management

Zustand global state stores.

## Purpose

Manage client-side global state across the application.

## What Lives Here

| Store | Description |
|-------|-------------|
| `authStore.ts` | Current user, JWT token, impersonation state |
| `messageStore.ts` | Active conversations and message state |
| `notificationStore.ts` | In-app notification state |
| `tutorialStore.ts` | Onboarding/tutorial progress |

## How It Connects

- Stores created with `create<StoreType>()` from Zustand.
- Auth store uses `persist` middleware for token persistence.
- Components subscribe to stores via `useAuthStore((s) => s.user)`.

## Conventions & Gotchas

- Use Zustand for client state; TanStack Query for server state.
- Auth store persists to localStorage via Zustand middleware.
- Impersonation mode stores admin session separately.
- Keep stores focused on their domain; don't mix concerns.
