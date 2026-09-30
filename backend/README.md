# Backend API

FastAPI-based scheduling platform backend.

## Purpose

REST API serving the web frontend and iOS app. Handles authentication, scheduling, time tracking, messaging, billing, and admin operations.

## What Lives Here

| Folder | Description |
|--------|-------------|
| [`app/`](app/README.md) | Main application code (models, routers, schemas, services) |
| [`migrations/`](migrations/README.md) | SQL database migration scripts |
| `requirements.txt` | Python dependencies |
| `.env` / `.env.example` | Environment configuration |

## How It Connects

- Frontend (`:5173`) proxies API calls to backend (`:9050`) via Vite dev proxy.
- iOS app calls backend directly via HTTPS.
- Database: SQLite (dev) or PostgreSQL (prod), configured via `DATABASE_URL` in `.env`.

## Key Entry Points

- `app/main.py` — FastAPI app creation, middleware, router mounting
- `app/core/config.py` — Pydantic settings (env vars)
- `app/core/database.py` — SQLAlchemy engine and session factory
- `app/core/security.py` — JWT token creation/verification, password hashing

## Conventions & Gotchas

- All routes use dependency injection for auth (`get_current_user`, `require_manager`, `require_owner`).
- Models inherit from `DBModel` (UUID primary key, timestamps).
- Schemas mirror models but add computed fields (e.g., `author_name`).
- Services handle external integrations (Stripe, email, push notifications).

## What Not to Edit Here

- `.venv/` — Python virtual environment (regenerated from `requirements.txt`)
- `worksync.db` — SQLite database file (runtime artifact)
