# UI Components

Reusable React components and layout wrappers.

## Purpose

Shared UI building blocks and role-based layout structures.

## What Lives Here

| Folder | Description |
|--------|-------------|
| `common/` | Reusable atomic components (Badge, Modal, LoadingSpinner, StatCard, banners) |
| `layout/` | Role-based layout wrappers (AdminLayout, ManagerLayout, WorkerLayout, PublicLayout + sidebars) |
| `tutorial/` | Onboarding/tutorial flow components |

## How It Connects

- Layout components wrap page routes in `App.tsx`.
- Common components are imported by pages and other components.
- Tutorial components shown based on user onboarding state.

## Conventions & Gotchas

- Components use Tailwind CSS utility classes for styling.
- Icons from `lucide-react`.
- Keep components focused; extract complex logic into custom hooks.
- Layouts handle navigation sidebar and header for each role.
