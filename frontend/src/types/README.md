# TypeScript Types

Shared type definitions for the application.

## Purpose

Centralized TypeScript interfaces and types for API responses, domain entities, and UI state.

## What Lives Here

| File | Description |
|------|-------------|
| `index.ts` | All exported types (User, Shift, Schedule, Organization, etc.) |

## How It Connects

- Types imported by API modules, components, and stores.
- Mirror backend Pydantic schemas for consistency.
- Used for TypeScript type checking across the application.

## Conventions & Gotchas

- Keep types in sync with backend schema changes.
- Use interfaces for object shapes; type aliases for unions/primitives.
- Export all types from `index.ts` for clean imports.
