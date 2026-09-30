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
