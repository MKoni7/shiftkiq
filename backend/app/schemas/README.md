# API Schemas

Pydantic request/response validation schemas.

## Purpose

Define the API contract for request parsing and response serialization.

## What Lives Here

- One schema module per domain, mirroring `models/` structure.
- Each module typically contains:
  - `*Create` — Request schema for creating resources.
  - `*Update` — Request schema for partial updates (optional fields).
  - `*Response` — Response schema with computed fields.

## How It Connects

- Routers import schemas for `response_model` and request body validation.
- Response schemas use `from_attributes = True` to serialize ORM objects.
- Computed fields (e.g., `author_name`) added in router `_enrich()` functions.

## Conventions & Gotchas

- Keep schemas lean; avoid business logic.
- Use `Optional` for update schemas; required for create schemas.
- Add new schemas when adding new endpoints or modifying existing contracts.
