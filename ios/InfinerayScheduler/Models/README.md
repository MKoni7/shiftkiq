# iOS Models

Codable domain entity definitions.

## Purpose

Define data structures for API responses and local state.

## What Lives Here

- User, Organization, Shift, Schedule, TimeOff, etc.
- Mirror backend Pydantic schemas for consistency.
- Codable conformances for JSON serialization.

## How It Connects

- API layer deserializes JSON responses into model instances.
- Stores hold model instances for UI consumption.
- Views display model data.

## Conventions & Gotchas

- Use `CodingKeys` for snake_case ↔ camelCase mapping.
- Optional fields for nullable backend values.
- Keep models in sync with backend schema changes.
