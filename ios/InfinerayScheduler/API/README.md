# iOS API Layer

URLSession-based HTTP client for backend API communication.

## Purpose

Handle all network requests to the backend API.

## What Lives Here

- HTTP client wrapper around URLSession.
- Endpoint definitions for each API domain.
- Request/response serialization helpers.

## How It Connects

- Stores call API modules to fetch/update data.
- API modules serialize requests and deserialize responses using Models.
- Auth token injected into request headers from UserDefaults.

## Conventions & Gotchas

- Use async/await with URLSession.
- Handle 401 responses by triggering auth refresh.
- Base URL configurable via environment or build settings.
- Keep API modules thin; no business logic.
