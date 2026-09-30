# Page Components

Route-level page components organized by user role.

## Purpose

Feature-driven pages that map to application routes.

## What Lives Here

| Folder | Role | Description |
|--------|------|-------------|
| `admin/` | Admin | Admin dashboard, user management, billing |
| `manager/` | Manager | Scheduling, employee management, shift operations |
| `worker/` | Worker | Shift viewing, time clocking, availability |
| `public/` | Public | Marketing pages (Home, Pricing, About) |
| `auth/` | All | Login, registration, password reset flows |
| `common/` | All | Shared pages across roles (404, settings) |

## How It Connects

- Routes defined in `App.tsx` map to page components.
- Pages use API clients from `api/` and state from `store/`.
- Layout components from `components/layout/` wrap pages by role.

## Conventions & Gotchas

- Each page is a default export.
- Use TanStack React Query for data fetching.
- Use React Hot Toast for user feedback.
- Keep page components focused; extract complex UI into components.
