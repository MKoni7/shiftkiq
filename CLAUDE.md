# Shiftkiq

Workforce scheduling SaaS: shifts, time tracking, messaging, billing.

## Start every session
1. Read `WORK_QUEUE.md`. It says what is done, the current phase and the open items.
2. Read only the files the current item names. The phase specs are in `design-system/IMPLEMENTATION.md` (3a to 3g): read the one phase you are on.
3. For any UI work, follow `design-system/CLAUDE.md`.

At the end of a session update `WORK_QUEUE.md` (keep it under 60 lines; move finished phases to `WORK_QUEUE_ARCHIVE.md`) and tell the user to start the next item in a fresh session. Do not keep one session going across phases.

## Stack
- `backend/`: FastAPI, SQLAlchemy, Pydantic, Python 3.12, SQLite with hand-written `.sql` migrations (no Alembic).
- `frontend/`: React 18, TypeScript, Vite, Tailwind, Zustand.
- `ios/`: SwiftUI, XcodeGen, FastLane. Not updated for the newer availability and swap screens; builds only on the Mac (needs Xcode + `brew install xcodegen`).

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
- Launch the app only from this repo. (An older copy that lived in Downloads was moved to `Downloads\_to_delete` on 2026-11-21; never start it.)
- The backend venv is `backend/.venv-local` (created by `Start Shiftkiq.bat` on Windows or `tools/start-local.sh` on macOS, both with uv). Do not create another venv.
- Roles must never be assignable to admin through the API. Owner accounts are protected. User management needs `can_manage_employees`.
- The AI Scheduler rebuilds only untouched template shifts. Rebuilding a published week needs a confirmation step.
- Never edit `.venv*/`, `node_modules/` or `dist/`.
- Schema change: add a new `.sql` migration file; never edit an old one.
- Git: branch `design-phase-2-3`, remote `MKoni7/shiftkiq`. Commit locally; push only when asked.

## Done means
Backend change: pytest passes, with the output shown. Frontend change: lint and build pass and you checked the screen in the running app. Say plainly which of these you did not do.

## Setup
Runtimes: Python 3.12 (`backend/.python-version`, installed by uv), Node 24 (`.nvmrc`).
Windows (PowerShell):
```
winget install --id astral-sh.uv        # optional: Start Shiftkiq.bat downloads uv itself
cd frontend; npm ci; npm run build; cd ..
.\"Start Shiftkiq.bat"                  # or: powershell -NoProfile -ExecutionPolicy Bypass -File tools\start-local.ps1
```
macOS:
```
brew install uv node@24
cd frontend && npm ci && npm run build && cd ..
chmod +x tools/start-local.sh && tools/start-local.sh     # http://localhost:9050
cd backend && .venv-local/bin/python -m pytest tests      # tests (after the first start)
```
The local demo needs no `.env`: the launchers set `DATABASE_URL`, `SECRET_KEY`, `SERVE_FRONTEND_DIR`, `ENABLE_DAILY_JOBS`.

## Env vars
Production/full backend only; names in `backend/.env.example` (copy to `backend/.env`):
- `SECRET_KEY`, `DATABASE_URL`, `CORS_ORIGINS`, `ACCESS_TOKEN_EXPIRE_MINUTES`, `FRONTEND_URL`: your server config.
- `SMTP_*`: FastMail account (app password from the FastMail dashboard).
- `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_*`: Stripe dashboard (API keys, webhooks, product prices).
- `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL`: console.anthropic.com (optional).
- `ENABLE_DAILY_JOBS`, `CRON_SECRET`: your choice; `CRON_SECRET` is any random string.

## Current state
_Updated 2026-11-21 (Windows), before the move to two machines._
- Branch `design-phase-2-3` (pushed 2026-11-21); `main` and `phase-1-foundations` are older.
- Done: Phase 3a, 3b, 3c (Review a built week, 248e876), 3g (By person view).
- In progress: 3d Worker · Home on phones. Backend done and tested (b79bc66); `frontend/src/lib/workerHome.ts` has the helpers.
- Next: rewrite `frontend/src/pages/worker/WorkerDashboard.tsx` on those helpers (ClockCard, Rest of your week, Up for grabs), then the IMPLEMENTATION 3d entry, then 3e and 3f. Details in `WORK_QUEUE.md`.
- 2026-12-18 (Mac): recruiter README with screenshots in `docs/screenshots/`; cleanup (ESLint config committed and lint passing, login/reset rate limit in `core/rate_limit.py`, `core/time.utcnow`, dead AlgorithmPanel removed); 90 backend tests. `main` fast-forwarded to this branch.
- Gotchas: frontend has no tests (check = lint + build + look at 390px and 1440px). `design-system/reference/` was untracked until the 2026-11-21 WIP commit. The `/shiftkiq` skill launches the app on Windows; on the Mac run `tools/start-local.sh`.
