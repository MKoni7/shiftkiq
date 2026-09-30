# GitHub Copilot Agents

Agent configuration files for GitHub Copilot.

## Purpose

Provide architecture context and coding conventions to Copilot agents working on this repository.

## What Lives Here

| File | Description |
|------|-------------|
| `worksync.agent.md` | Full-stack expert agent instructions |

## How It Connects

Copilot auto-loads agent instructions when working on relevant files. The agent file contains:

- **Backend:** FastAPI routing, SQLAlchemy models, JWT auth, multi-tenancy
- **Frontend:** React/Zustand patterns, TanStack Query, Tailwind, role-based routing
- **iOS:** SwiftUI views, AuthStore, API integration
- **Domain:** Shift, Schedule, User, WorkerType, Availability, TimeOff entity maps
- **Conventions:** Route structure, service layers, naming patterns

## Conventions & Gotchas

- Keep agent instructions synchronized with actual codebase conventions.
- Add new domain entities or conventions as they're introduced.
- Copilot reloads agent files on new sessions.
