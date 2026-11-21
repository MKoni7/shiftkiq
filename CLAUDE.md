# Shiftkiq

Workforce scheduling SaaS: shifts, time tracking, messaging, billing. The root README still calls it "WorkSync"; the product name is Shiftkiq.

## Start every session
1. Read `WORK_QUEUE.md`. It says what is done, the current phase and the open items.
2. Read only the files the current item names. The phase specs are in `design-system/IMPLEMENTATION.md` (3a to 3g): read the one phase you are on.
3. For any UI work, follow `design-system/CLAUDE.md`.

At the end of a session update `WORK_QUEUE.md` (keep it under 60 lines; move finished phases to `WORK_QUEUE_ARCHIVE.md`) and tell the user to start the next item in a fresh session. Do not keep one session going across phases.

## Stack
- `backend/`: FastAPI, SQLAlchemy, Pydantic, Python 3.12, SQLite with hand-written `.sql` migrations (no Alembic).
- `frontend/`: React 18, TypeScript, Vite, Tailwind, Zustand.
- `ios/`: SwiftUI, XcodeGen, FastLane. Not updated for the newer availability and swap screens; cannot be built on this Windows PC.

## Commands
```
# run the local app (port 9050): use the /shiftkiq skill, which runs tools\start-local.ps1
# backend (in backend\)
.venv-local\Scripts\python.exe -m pytest tests            # 10 test files
.venv-local\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 9050
# frontend (in frontend\)
npm run lint        # eslint, zero warnings allowed
npm run build       # tsc && vite build; the local app serves frontend\dist
npm run dev         # Vite on 5173, only for frontend-only work
```
There are no frontend tests. The check for frontend work is `npm run lint`, `npm run build`, then looking at the screen in the running app at 390px and 1440px, light and dark.

## Rules
- Launch the app only from this repo (`C:\Users\mkoun\dev\shiftkiq`). An older copy in Downloads exists; never start that one.
- The backend venv is `backend\.venv-local` (created by `Start Shiftkiq.bat` with uv). Do not create another venv.
- Roles must never be assignable to admin through the API. Owner accounts are protected. User management needs `can_manage_employees`.
- The AI Scheduler rebuilds only untouched template shifts. Rebuilding a published week needs a confirmation step.
- Never edit `.venv*/`, `node_modules/` or `dist/`.
- Schema change: add a new `.sql` migration file; never edit an old one.
- Git: branch `design-phase-2-3`, remote `MKoni7/shiftkiq`. Commit locally; push only when asked.

## Done means
Backend change: pytest passes, with the output shown. Frontend change: lint and build pass and you checked the screen in the running app. Say plainly which of these you did not do.
