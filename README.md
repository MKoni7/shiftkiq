# Shiftkiq

**AI-assisted employee scheduling for restaurants and retail.** Managers build a fair, rule-compliant week in a few clicks. Workers see their shifts, clock in, swap shifts and pick up open ones from their phone.

![Python](https://img.shields.io/badge/Python-3.12-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?logo=fastapi&logoColor=white)
![React](https://img.shields.io/badge/React_18-20232A?logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![Tailwind](https://img.shields.io/badge/Tailwind-06B6D4?logo=tailwindcss&logoColor=white)
![SwiftUI](https://img.shields.io/badge/SwiftUI-F05138?logo=swift&logoColor=white)
![Stripe](https://img.shields.io/badge/Stripe-635BFF?logo=stripe&logoColor=white)
![Claude](https://img.shields.io/badge/Claude_API-D97757?logo=anthropic&logoColor=white)

<p align="center">
  <img src="docs/screenshots/review-week.png" alt="Shiftkiq builds a week with the Fair hours strategy and shows it for review before publishing" width="900">
  <br><em>One click builds the week from the store's shift templates. The manager compares strategies, then reviews and publishes.</em>
</p>

---

## Why it exists

Scheduling a small team by hand is slow and easy to get wrong: someone ends up with too many hours, a closer gets put on the next morning's opening shift, or nobody who knows the grill is on Saturday night. Shiftkiq turns the store's staffing needs and the team's availability into a schedule that follows the labour rules, and explains every decision in plain English.

## Highlights

### Scheduling engine
- **Four strategies a manager can choose from:** *Fair hours* (spread hours evenly), *Lowest cost*, *Seniority first* and *Fair weekends*, all built on one shared eligibility check.
- **Labour-law aware:** hard rules the scheduler never breaks (rest between shifts, daily span, weekly cap, a day off) plus warnings for overtime cost, meal breaks, the 3-hour rule and pay below minimum wage. The defaults follow Ontario's *Employment Standards Act* and can be changed per organization.
- **Template-driven coverage:** stores describe their needs ("Mon lunch: 2 Grill, 1 Cash"), and Shiftkiq checks whether enough qualified people are *able* to work each slot before a schedule even exists.
- **Safe rebuilds:** shifts a manager has edited by hand are locked; only untouched template shifts are regenerated, and rebuilding a published week needs confirmation.

### Plain-language schedule edits (LLM)
A manager types *"Give Sarah Friday off and keep the grill covered"*. Claude turns the sentence into structured operations, the backend simulates them against the real week with the same rule checks as the scheduler, and the manager sees a preview before anything is saved.
- The model only *proposes* changes. Every ID is validated and every change passes the normal rule checks, so it can't do anything a manager couldn't do by hand.
- Without an API key, a built-in offline parser handles the most common requests.

### Shift swaps and open shifts
- Only coworkers who could actually work a shift are notified when it's given away.
- A claim that would break a rule is refused with a clear reason; swaps can be auto-approved when every check passes.

### Everything else a team needs
- Time clock and timesheets, time-off requests, availability (including date-ranged periods), holidays by country
- Team messaging, a news feed with comments, in-app and push notifications
- Reports, an activity log and a full audit trail
- Stripe subscriptions and billing
- A platform-admin console for organizations, users and announcements

## Screenshots

| Plain-language edits, previewed before saving | Manager home: what needs a decision today |
|---|---|
| ![Assistant preview](docs/screenshots/assistant-preview.png) | ![Manager Today](docs/screenshots/manager-today.png) |
| **Schedule by person, with open spots and weekly hours** | **Review a built week before workers see it** |
| ![Schedule by person](docs/screenshots/schedule-by-person.png) | ![Review week](docs/screenshots/review-week.png) |

## Architecture

```
          ┌──────────────────────┐        ┌──────────────────────┐
          │  Web app (React/TS)  │        │   iOS app (SwiftUI)  │
          │  admin · manager ·   │        │   URLSession client  │
          │  worker · public     │        │                      │
          └──────────┬───────────┘        └──────────┬───────────┘
                     │        REST + JWT             │
                     └──────────────┬────────────────┘
                                    ▼
          ┌──────────────────────────────────────────────────────┐
          │                 FastAPI backend                      │
          │  routers ─► services (scheduling, labour rules,      │
          │  coverage, swap eligibility, schedule assistant)     │
          │  SQLAlchemy models · multi-tenant org guard · RBAC   │
          └───────┬───────────────┬───────────────┬──────────────┘
                  ▼               ▼               ▼
              SQL database     Stripe        Claude API (optional)
```

- **Multi-tenant:** every request is scoped to the user's organization.
- **Role-based access:** owner, manager and worker roles plus custom roles with fine-grained permissions. Owner accounts are protected, and no API route can grant admin.
- **Schema changes** are versioned, hand-written SQL migrations.

## Tech stack

| Layer | Technology |
|---|---|
| Backend | Python 3.12, FastAPI, SQLAlchemy 2, Pydantic 2, JWT auth |
| Web | React 18, TypeScript, Vite, Tailwind CSS, Zustand, TanStack Query |
| iOS | SwiftUI, XcodeGen, Fastlane |
| Integrations | Stripe (billing), Anthropic Claude (schedule assistant), SMTP email, push notifications |
| Tooling | pytest, ESLint (zero warnings), uv, a shared Tailwind design system |
| Deploy | PM2 + nginx |

## Run it locally

You need [uv](https://docs.astral.sh/uv/) and Node 24. The local demo needs no `.env` file.

**macOS / Linux**
```bash
cd frontend && npm ci && npm run build && cd ..
tools/start-local.sh            # http://localhost:9050
```

**Windows (PowerShell)**
```powershell
cd frontend; npm ci; npm run build; cd ..
.\"Start Shiftkiq.bat"           # http://localhost:9050
```

**Tests**
```bash
cd backend && .venv-local/bin/python -m pytest tests     # Windows: .venv-local\Scripts\python.exe
cd frontend && npm run lint
```

To run the full backend (email, Stripe, Claude), copy `backend/.env.example` to `backend/.env` and fill in the values.

## Project layout

| Folder | What's inside |
|---|---|
| [`backend/`](backend/README.md) | FastAPI app: routers, services, models, SQL migrations, tests |
| [`frontend/`](frontend/README.md) | React web app with admin, manager, worker and public pages |
| [`design-system/`](design-system/README.md) | Shared Tailwind preset, components and design specs |
| [`ios/`](ios/README.md) | Native SwiftUI app |
| [`icons/`](icons/README.md) | PWA, iOS and Android icon assets |
| [`tools/`](tools/README.md) | Local launchers and automation scripts |

## Testing

The backend has 85 pytest tests covering the scheduler, labour-rule edge cases, template overlap, swaps, open shifts, manager decisions, the schedule assistant and the migration runner. The web app is checked with TypeScript strict builds and ESLint with zero warnings allowed.

## Status

In active development. The current work is a redesign of the worker experience for phones (home screen, clock card, open shifts).

## Author

Built by **Mohammed Alkouni**, Computer Engineering at McMaster University (graduating 2027).
