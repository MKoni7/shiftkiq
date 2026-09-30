# Frontend Web App

React + Vite scheduling application with role-based UI.

## Purpose

Web interface for managers, workers, and admins. Role-based routing provides different views and capabilities per user tier.

## What Lives Here

| Folder | Description |
|--------|-------------|
| [`src/`](src/README.md) | Application source code |
| [`public/`](public/README.md) | Static assets served as-is |
| `vite.config.ts` | Vite build config with API proxy |
| `tailwind.config.js` | Tailwind CSS configuration |
| `tsconfig.json` | TypeScript configuration |

## How It Connects

- Dev server (`:5173`) proxies `/api/*` requests to backend (`:9050`).
- Production build (`dist/`) served via nginx.
- API client in `src/api/` mirrors backend router structure.

## Key Entry Points

- `src/main.tsx` — React app entry point
- `src/App.tsx` — Router setup and layout shell
- `src/api/` — API service modules (one per domain)
- `src/store/` — Zustand global state stores

## Conventions & Gotchas

- Pages organized by role: `pages/admin/`, `pages/manager/`, `pages/worker/`, `pages/public/`, `pages/auth/`, `pages/common/`.
- Components organized by type: `components/common/` (reusable), `components/layout/` (role layouts), `components/tutorial/` (onboarding).
- State management via Zustand stores in `store/`.
- Data fetching via TanStack React Query + Axios.
- Styling via Tailwind CSS utility classes.

## What Not to Edit Here

- `node_modules/` — npm dependencies (regenerated from `package.json`)
- `dist/` — production build output (regenerated via `npm run build`)
