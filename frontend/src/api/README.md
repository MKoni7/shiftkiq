# API Client Layer

Axios-based API service modules.

## Purpose

Abstract all HTTP communication with the backend API.

## What Lives Here

| Module | Backend Router |
|--------|---------------|
| `auth.ts` | `/auth/` — Login, registration, token refresh |
| `users.ts` | `/users/` — User profiles and management |
| `shifts.ts` | `/shifts/` — Shift CRUD operations |
| `schedule.ts` | `/schedule/` — Schedule drafts and publishing |
| `availability.ts` | `/availability/` — Worker availability |
| `timeOff.ts` | `/time_off/` — Time off requests |
| `swap.ts` | `/shift_swap/` — Shift swap requests |
| `messages.ts` | `/messages/` — Team messaging |
| `news.ts` | `/news/` — News feed posts and comments |
| `roles.ts` | `/roles/` — Custom role management |
| `holidays.ts` | `/holidays/` — Holiday management |
| `workerTypes.ts` | `/worker_types/` — Worker type definitions |
| `subscription.ts` | `/subscription/` — Billing and plans |
| `audit.ts` | `/audit/` — Audit log queries |
| `timeClock.ts` | `/time_clock/` — Clock in/out |

## How It Connects

- Each module exports typed functions that call the backend via `lib/axios.ts`.
- Pages and components import from these modules, not directly from axios.
- Response types match backend Pydantic schemas.

## Conventions & Gotchas

- Use named exports (e.g., `newsApi.list`, `newsApi.create`).
- Return `r.data` from axios responses.
- Keep modules thin; no business logic, just HTTP calls.
