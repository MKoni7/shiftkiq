# API Routers

FastAPI route handler modules.

## Purpose

Define HTTP endpoints for all API operations, organized by domain.

## What Lives Here

| Domain | Files |
|--------|-------|
| **Auth** | `auth.py` — Login, registration, token refresh |
| **Users** | `users.py` — User profiles, worker registration, account deletion |
| **Scheduling** | `shifts.py`, `schedule.py`, `availability.py`, `time_off.py` |
| **Team Ops** | `shift_swap.py`, `holidays.py`, `worker_types.py` |
| **Communication** | `messages.py`, `notifications.py`, `push.py`, `news.py` |
| **Admin** | `admin.py`, `roles.py`, `audit.py`, `subscription.py`, `algorithm.py` |
| **Time Clock** | `time_clock.py` — Clock in/out operations |

## How It Connects

- Each router is an `APIRouter` instance mounted in `main.py`.
- Routes use dependency injection for auth (`get_current_user`, `require_manager`, `require_owner`).
- Request/response validation via schemas from `schemas/`.
- Database access via `get_db()` dependency.

## Conventions & Gotchas

- Route paths prefixed when mounted (e.g., `/api/shifts/`).
- Use `response_model` for response serialization.
- Enrich ORM objects before returning (e.g., add `author_name`).
- Organization scoping: filter by `current_user.organization_id` for multi-tenancy.
