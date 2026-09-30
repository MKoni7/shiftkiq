# Core Infrastructure

Shared infrastructure modules for configuration, database, and security.

## Purpose

Provide foundational services used across the entire application.

## What Lives Here

| File | Description |
|------|-------------|
| `config.py` | Pydantic Settings: API keys, database URL, CORS origins, JWT secrets |
| `database.py` | SQLAlchemy engine, session factory, Base declarative class |
| `security.py` | JWT token creation/verification, password hashing (bcrypt) |

## How It Connects

- `config.py` loaded by all modules via `get_settings()`.
- `database.py` provides `get_db()` dependency for routers.
- `security.py` used by `dependencies.py` for auth and by auth router for token issuance.

## Conventions & Gotchas

- Settings use `pydantic-settings` with environment variable overrides.
- Database engine is created once at module level; sessions are request-scoped.
- JWT tokens include user ID, role, and organization ID.
- Passwords hashed with bcrypt; never stored in plaintext.
