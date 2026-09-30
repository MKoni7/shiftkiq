# Shared Utilities

Common utility modules and configuration.

## Purpose

Shared helpers and infrastructure used across the application.

## What Lives Here

| File | Description |
|------|-------------|
| `axios.ts` | Configured Axios HTTP client with interceptors |
| `utils.ts` | General-purpose helper functions |

## How It Connects

- `axios.ts` provides the base HTTP client used by all API modules in `api/`.
- Handles auth token injection, error handling, and base URL configuration.
- `utils.ts` contains date formatting, string manipulation, and other helpers.

## Conventions & Gotchas

- Axios client intercepts 401 responses for token refresh.
- Base URL configured via Vite proxy in dev, absolute URL in prod.
- Keep utilities pure and side-effect free.
