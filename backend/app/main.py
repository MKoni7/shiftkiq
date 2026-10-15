from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import settings
from app.core.database import Base, engine

# Import all models so SQLAlchemy registers them before create_all
import app.models  # noqa: F401

from app.routers import (
    auth,
    users,
    worker_types,
    shifts,
    availability,
    schedule,
    time_off,
    shift_swap,
    notifications,
    algorithm,
    admin,
    audit,
    messages,
    push,
    subscription,
    holidays,
    news,
    time_clock,
    roles,
    scheduling_settings,
    manager,
    availability_periods,
    schedule_assistant,
)

# Create all tables
Base.metadata.create_all(bind=engine)

app = FastAPI(
    title="Shiftkiq API",
    version="1.0.0",
    description="Shiftkiq — Smart Scheduling Platform API",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router, prefix="/api/auth", tags=["Auth"])
app.include_router(users.router, prefix="/api/users", tags=["Users"])
app.include_router(worker_types.router, prefix="/api/worker-types", tags=["Worker Types"])
app.include_router(shifts.router, prefix="/api/shifts", tags=["Shifts"])
app.include_router(availability.router, prefix="/api/availability", tags=["Availability"])
app.include_router(availability_periods.router, prefix="/api/availability", tags=["Availability Periods"])
app.include_router(schedule.router, prefix="/api/schedules", tags=["Schedules"])
app.include_router(time_off.router, prefix="/api/time-off", tags=["Time Off"])
app.include_router(shift_swap.router, prefix="/api/shift-requests", tags=["Shift Swaps & Bids"])
app.include_router(notifications.router, prefix="/api/notifications", tags=["Notifications"])
app.include_router(algorithm.router, prefix="/api/algorithm", tags=["Algorithm"])
app.include_router(admin.router, prefix="/api/admin", tags=["Admin"])
app.include_router(audit.router, prefix="/api/audit", tags=["Audit"])
app.include_router(messages.router, prefix="/api/messages", tags=["Messages"])
app.include_router(push.router, prefix="/api/push", tags=["Push Notifications"])
app.include_router(subscription.router, prefix="/api/subscription", tags=["Subscription"])
app.include_router(holidays.router, prefix="/api/holidays", tags=["Holidays"])
app.include_router(news.router, prefix="/api/news", tags=["News Feed"])
app.include_router(time_clock.router, prefix="/api/time-clock", tags=["Time Clock"])
app.include_router(roles.router, prefix="/api/roles", tags=["Custom Roles"])
app.include_router(schedule_assistant.router, prefix="/api/schedule-assistant", tags=["Schedule Assistant"])
app.include_router(scheduling_settings.router, prefix="/api/org-settings", tags=["Scheduling Rules"])
app.include_router(manager.router, prefix="/api/manager", tags=["Manager"])


@app.on_event("startup")
async def _start_daily_jobs():
    """Send availability reminders once a day without needing cron.

    Disable with ENABLE_DAILY_JOBS=false (e.g. when running several workers
    and calling /api/availability/reminders/run from cron instead).
    """
    import asyncio
    import logging
    import os

    if os.getenv("ENABLE_DAILY_JOBS", "true").lower() in ("0", "false", "no"):
        return

    async def loop():
        from app.core.database import SessionLocal
        from app.routers.availability_periods import send_availability_reminders

        while True:
            db = SessionLocal()
            try:
                n = send_availability_reminders(db)
                logging.getLogger("uvicorn.error").info("Availability reminders sent: %s", n)
            except Exception:  # never crash the API because of a background job
                logging.getLogger("uvicorn.error").exception("Availability reminder job failed")
            finally:
                db.close()
            await asyncio.sleep(24 * 3600)

    asyncio.get_event_loop().create_task(loop())


@app.get("/api/health", tags=["Health"])
def health_check():
    return {"status": "healthy", "service": "Shiftkiq API", "version": "1.0.0"}


# ── Optional: serve the built web app from this same server ─────────────────
# Set SERVE_FRONTEND_DIR=../frontend/dist to run everything on one port
# (used by the one-click local launcher; production uses nginx instead).
def _mount_frontend():
    import os
    from pathlib import Path

    from fastapi.responses import FileResponse
    from fastapi.staticfiles import StaticFiles

    dist = os.getenv("SERVE_FRONTEND_DIR")
    if not dist or not (Path(dist) / "index.html").exists():
        return
    dist_path = Path(dist).resolve()
    if (dist_path / "assets").exists():
        app.mount("/assets", StaticFiles(directory=dist_path / "assets"), name="assets")

    @app.get("/{full_path:path}", include_in_schema=False)
    def spa(full_path: str):
        candidate = (dist_path / full_path).resolve()
        if full_path and candidate.is_file() and dist_path in candidate.parents:
            return FileResponse(candidate)
        # Always revalidate the page so a rebuilt app (new hashed assets) shows up on the next load.
        return FileResponse(dist_path / "index.html", headers={"Cache-Control": "no-cache"})


_mount_frontend()
