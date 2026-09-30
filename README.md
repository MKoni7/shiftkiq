# WorkSync — Schedule System

Workforce scheduling SaaS platform with shift management, time tracking, team messaging, and billing.

## Systems

| System | Folder | Stack |
|--------|--------|-------|
| Backend API | [`backend/`](backend/README.md) | FastAPI, SQLAlchemy, Pydantic, Python 3.12 |
| Web Frontend | [`frontend/`](frontend/README.md) | React 18, TypeScript, Vite, Tailwind, Zustand |
| iOS App | [`ios/`](ios/README.md) | SwiftUI, XcodeGen, FastLane |
| Branding | [`icons/`](icons/README.md) | Web PWA, iOS, Android icon assets |
| Tooling | [`tools/`](tools/README.md) | Python automation scripts |
| Agent Config | [`.github/agents/`](.github/agents/README.md) | Copilot agent instructions |

## Quick Start

```bash
./run.sh              # Start local dev servers (backend :9050, frontend :5173)
./deploy.sh           # Production deploy (PM2 + nginx)
```

## Conventions

- Each major system has its own README.md with architecture details.
- Backend uses JWT auth, multi-tenant organizations, and role-based permissions.
- Frontend uses role-based routing (admin, manager, worker, public).
- iOS app mirrors backend API structure with URLSession client.
