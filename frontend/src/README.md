# Frontend Source

React application source code.

## Purpose

All application code: pages, components, API clients, state management, utilities, and types.

## What Lives Here

| Folder | Description |
|--------|-------------|
| [`api/`](api/README.md) | API client modules (one per domain) |
| [`components/`](components/README.md) | Reusable UI components and layouts |
| [`pages/`](pages/README.md) | Page components organized by role |
| [`store/`](store/README.md) | Zustand global state stores |
| [`lib/`](lib/README.md) | Shared utilities (axios config, helpers) |
| [`types/`](types/README.md) | TypeScript type definitions |
| `App.tsx` | Router setup and main app shell |
| `main.tsx` | React entry point |
| `index.css` | Global styles and Tailwind directives |

## How It Connects

- `main.tsx` → `App.tsx` → Route definitions → Page components.
- Pages use API clients from `api/` and state from `store/`.
- Components in `components/` are shared across pages.

## Conventions & Gotchas

- Pages organized by role: `admin/`, `manager/`, `worker/`, `public/`, `auth/`, `common/`.
- Use TanStack React Query for server state; Zustand for client state.
- All API calls go through modules in `api/`, not directly from components.
