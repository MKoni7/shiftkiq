# Backend Application

Main FastAPI application package.

## Purpose

Core application logic organized into architectural layers: models (ORM), routers (API), schemas (validation), services (business logic), and core (infrastructure).

## What Lives Here

| Folder | Description |
|--------|-------------|
| [`core/`](core/README.md) | Configuration, database, security |
| [`models/`](models/README.md) | SQLAlchemy ORM models |
| [`routers/`](routers/README.md) | FastAPI route handlers |
| [`schemas/`](schemas/README.md) | Pydantic request/response schemas |
| [`services/`](services/README.md) | Business logic and integrations |
| `main.py` | FastAPI app creation and middleware |
| `dependencies.py` | Auth dependencies and permission checks |

## How It Connects

- `main.py` creates the FastAPI app and mounts all routers from `routers/`.
- Routers use schemas for request/response validation and models for database access.
- Services contain business logic that routers delegate to.
- Core provides shared infrastructure (DB sessions, JWT, config).

## Conventions & Gotchas

- Each domain has a router, schema module, and model(s).
- Auth dependencies in `dependencies.py`: `get_current_user`, `require_manager`, `require_owner`.
- Models inherit from `DBModel` (UUID, timestamps).
- Schemas use `from_attributes = True` for ORM compatibility.
