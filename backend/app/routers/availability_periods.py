"""
Term-based availability (idea 6).

Workers own their availability:
  * **Periods** – weekly availability for a date range ("Fall term: Sep 2 – Dec 20").
  * **Exceptions** – dates they can't work (exam week). No approval needed.

Changes only apply to dates at least `lock_days` away (default 14), so the
current schedule is never disrupted. Managers aren't asked to approve
anything — they only get an alert when a change leaves a template slot
without enough available people, or conflicts with a shift already scheduled.
"""

from datetime import date, time, timedelta
from typing import List, Optional

from fastapi import APIRouter, Depends, Header, HTTPException, Query, status
from pydantic import BaseModel, Field, field_validator
from sqlalchemy.orm import Session

from app.core.config import settings as app_settings
from app.core.database import get_db
from app.dependencies import get_current_user, require_manager
from app.models.availability import AvailabilityException, AvailabilityPeriod, AvailabilityPeriodSlot
from app.models.organization import Organization
from app.models.shift import Shift
from app.models.user import User
from app.routers.scheduling_settings import get_availability_rules
from app.services import coverage
from app.services.audit_service import log_action
from app.services.availability_resolver import AvailabilityResolver
from app.services.notification_service import create_notification
from app.services.push_service import send_push_to_user

router = APIRouter()

MAX_IMPACT_DAYS = 56  # look at most 8 weeks ahead when checking the impact of a change


# ─── Schemas ──────────────────────────────────────────────────────────────────


class SlotIn(BaseModel):
    day_of_week: int = Field(ge=0, le=6)
    start_time: time
    end_time: time


class PeriodIn(BaseModel):
    name: str = "My availability"
    start_date: date
    end_date: Optional[date] = None
    notes: Optional[str] = None
    slots: List[SlotIn] = []

    @field_validator("end_date")
    @classmethod
    def _end_after_start(cls, v, info):
        start = info.data.get("start_date")
        if v is not None and start is not None and v < start:
            raise ValueError("end_date must be on or after start_date")
        return v


class ExceptionIn(BaseModel):
    start_date: date
    end_date: date
    reason: Optional[str] = None


# ─── Helpers ──────────────────────────────────────────────────────────────────


def _serialize_period(p: AvailabilityPeriod) -> dict:
    return {
        "id": p.id,
        "worker_id": p.worker_id,
        "name": p.name,
        "start_date": p.start_date,
        "end_date": p.end_date,
        "notes": p.notes,
        "slots": [
            {"day_of_week": s.day_of_week, "start_time": s.start_time.strftime("%H:%M"),
             "end_time": s.end_time.strftime("%H:%M")}
            for s in sorted(p.slots, key=lambda s: (s.day_of_week, s.start_time))
        ],
    }


def _serialize_exception(x: AvailabilityException) -> dict:
    return {"id": x.id, "worker_id": x.worker_id, "start_date": x.start_date,
            "end_date": x.end_date, "reason": x.reason}


def _resolve_target(db: Session, current_user: User, worker_id: Optional[str]) -> tuple:
    """Return (worker, acting_as_manager). Managers may act for anyone in their org."""
    if not worker_id or worker_id == current_user.id:
        return current_user, False
    if current_user.role not in ("manager", "owner", "admin"):
        raise HTTPException(status_code=403, detail="Only managers can change someone else's availability")
    worker = db.query(User).filter(
        User.id == worker_id, User.organization_id == current_user.organization_id
    ).first()
    if not worker:
        raise HTTPException(status_code=404, detail="Employee not found")
    return worker, True


def _rules(db: Session, org_id: str) -> dict:
    org = db.query(Organization).filter(Organization.id == org_id).first()
    return get_availability_rules(org.settings if org else None)


def _lock_date(db: Session, org_id: str, manager_override: bool) -> date:
    if manager_override:
        return date.today()
    return date.today() + timedelta(days=int(_rules(db, org_id).get("lock_days", 14)))


def _impact_window(start: date, end: Optional[date]) -> tuple:
    stop = start + timedelta(days=MAX_IMPACT_DAYS - 1)
    if end is not None:
        stop = min(stop, end)
    return start, stop


def _alert_managers(db: Session, worker: User, change: str, start: date, end: date, before) -> dict:
    """Compare coverage before/after and alert managers about new problems only."""
    db.flush()
    after = coverage.snapshot(db, worker.organization_id, start, end)
    new_short = coverage.new_shortfalls_caused_by_change(before, after)

    # Shifts this worker is already scheduled for that they can no longer work
    resolver = AvailabilityResolver(db, [worker.id], start, end)
    conflicts = [
        s for s in db.query(Shift).filter(
            Shift.assigned_to == worker.id, Shift.date >= start, Shift.date <= end,
            Shift.status == "assigned",
        )
        if not resolver.can_work(worker.id, s.date, s.start_time, s.end_time)
    ]

    if not new_short and not conflicts:
        return {"manager_alerted": False, "shortfalls": [], "conflicts": []}

    lines = [s.describe() for s in new_short[:5]]
    if len(new_short) > 5:
        lines.append(f"…and {len(new_short) - 5} more")
    if conflicts:
        lines.append(f"Conflicts with {len(conflicts)} shift(s) {worker.first_name} is already scheduled for")
    message = f"{worker.full_name} {change}. " + " • ".join(lines)

    managers = db.query(User).filter(
        User.organization_id == worker.organization_id,
        User.role.in_(["manager", "owner"]),
        User.is_active == True,  # noqa: E712
    ).all()
    for m in managers:
        if m.id == worker.id:
            continue
        create_notification(
            db, user_id=m.id, title="Availability change needs a look", message=message,
            notif_type="availability_shortfall",
            meta={"worker_id": worker.id, "start": str(start), "end": str(end)},
        )
        send_push_to_user(db, user_id=m.id, title="Staffing gap ahead", body=message[:180],
                          data={"type": "availability_shortfall", "worker_id": worker.id})
    return {
        "manager_alerted": True,
        "shortfalls": [s.describe() for s in new_short],
        "conflicts": [{"shift_id": s.id, "date": str(s.date), "title": s.title} for s in conflicts],
    }


# ─── Periods ──────────────────────────────────────────────────────────────────


@router.get("/periods")
def list_periods(
    worker_id: Optional[str] = Query(None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    worker, _ = _resolve_target(db, current_user, worker_id)
    periods = (
        db.query(AvailabilityPeriod)
        .filter(AvailabilityPeriod.worker_id == worker.id)
        .order_by(AvailabilityPeriod.start_date.desc())
        .all()
    )
    rules = _rules(db, worker.organization_id)
    return {
        "periods": [_serialize_period(p) for p in periods],
        "lock_days": rules["lock_days"],
        "earliest_change_date": date.today() + timedelta(days=int(rules["lock_days"])),
        "status": _worker_status(db, worker),
    }


@router.post("/periods", status_code=status.HTTP_201_CREATED)
def create_period(
    payload: PeriodIn,
    worker_id: Optional[str] = Query(None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    worker, as_manager = _resolve_target(db, current_user, worker_id)
    lock = _lock_date(db, worker.organization_id, as_manager)
    note = None
    start = payload.start_date
    if start < lock:
        note = f"Changes apply from {lock.strftime('%b')} {lock.day} so the next {(lock - date.today()).days} days of schedules aren't disrupted."
        start = lock
    if payload.end_date is not None and payload.end_date < start:
        raise HTTPException(status_code=400, detail=f"This period ends before {start} — the earliest date changes can apply.")

    win = _impact_window(start, payload.end_date)
    before = coverage.snapshot(db, worker.organization_id, *win)

    period = AvailabilityPeriod(
        worker_id=worker.id, name=payload.name.strip() or "My availability",
        start_date=start, end_date=payload.end_date, notes=payload.notes,
    )
    for s in payload.slots:
        period.slots.append(AvailabilityPeriodSlot(
            day_of_week=s.day_of_week, start_time=s.start_time, end_time=s.end_time
        ))
    db.add(period)
    impact = _alert_managers(db, worker, f"set new availability '{period.name}' from {start}", *win, before)
    log_action(
        db, org_id=worker.organization_id, user=current_user,
        action="create", entity_type="availability_period", entity_id=period.id,
        description=f"{current_user.full_name} set availability '{period.name}' for {worker.full_name} from {start}",
    )
    db.commit()
    db.refresh(period)
    return {"period": _serialize_period(period), "notice": note, "impact": impact}


@router.put("/periods/{period_id}")
def update_period(
    period_id: str,
    payload: PeriodIn,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    period = db.query(AvailabilityPeriod).filter(AvailabilityPeriod.id == period_id).first()
    if not period:
        raise HTTPException(status_code=404, detail="Availability period not found")
    worker, as_manager = _resolve_target(db, current_user, period.worker_id)
    lock = _lock_date(db, worker.organization_id, as_manager)

    effective = max(payload.start_date, lock)
    if payload.end_date is not None and payload.end_date < effective:
        raise HTTPException(status_code=400, detail=f"Changes can only apply from {lock}.")
    win = _impact_window(effective, payload.end_date)
    before = coverage.snapshot(db, worker.organization_id, *win)
    note = None

    if period.start_date < lock:
        # Keep the part inside the lock window as it was; start a new period at the lock date
        period.end_date = lock - timedelta(days=1)
        target = AvailabilityPeriod(worker_id=worker.id)
        db.add(target)
        note = f"Your current availability stays until {period.end_date}; the change starts {lock}."
        start = lock
        end = payload.end_date
    else:
        target = period
        target.slots.clear()
        start = effective
        end = payload.end_date

    target.name = payload.name.strip() or "My availability"
    target.start_date = start
    target.end_date = end
    target.notes = payload.notes
    target.reminder_sent_at = None
    for s in payload.slots:
        target.slots.append(AvailabilityPeriodSlot(
            day_of_week=s.day_of_week, start_time=s.start_time, end_time=s.end_time
        ))
    impact = _alert_managers(db, worker, f"changed availability '{target.name}' from {start}", *win, before)
    log_action(
        db, org_id=worker.organization_id, user=current_user,
        action="update", entity_type="availability_period", entity_id=target.id,
        description=f"{current_user.full_name} changed availability '{target.name}' for {worker.full_name} from {start}",
    )
    db.commit()
    db.refresh(target)
    return {"period": _serialize_period(target), "notice": note, "impact": impact}


@router.delete("/periods/{period_id}")
def delete_period(
    period_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    period = db.query(AvailabilityPeriod).filter(AvailabilityPeriod.id == period_id).first()
    if not period:
        raise HTTPException(status_code=404, detail="Availability period not found")
    worker, as_manager = _resolve_target(db, current_user, period.worker_id)
    lock = _lock_date(db, worker.organization_id, as_manager)
    win = _impact_window(max(period.start_date, lock), period.end_date)
    before = coverage.snapshot(db, worker.organization_id, *win)

    if period.start_date < lock:
        period.end_date = lock - timedelta(days=1)
        note = f"Kept until {period.end_date} so current schedules aren't affected."
    else:
        db.delete(period)
        note = None
    impact = _alert_managers(db, worker, "removed an availability period", *win, before)
    db.commit()
    return {"detail": "Removed", "notice": note, "impact": impact}


# ─── Exceptions (can't-work dates) ────────────────────────────────────────────


@router.get("/exceptions")
def list_exceptions(
    worker_id: Optional[str] = Query(None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    worker, _ = _resolve_target(db, current_user, worker_id)
    rows = (
        db.query(AvailabilityException)
        .filter(AvailabilityException.worker_id == worker.id,
                AvailabilityException.end_date >= date.today())
        .order_by(AvailabilityException.start_date)
        .all()
    )
    return [_serialize_exception(x) for x in rows]


@router.post("/exceptions", status_code=status.HTTP_201_CREATED)
def create_exception(
    payload: ExceptionIn,
    worker_id: Optional[str] = Query(None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    worker, as_manager = _resolve_target(db, current_user, worker_id)
    if payload.end_date < payload.start_date:
        raise HTTPException(status_code=400, detail="End date must be on or after start date")
    lock = _lock_date(db, worker.organization_id, as_manager)
    if payload.start_date < lock:
        raise HTTPException(
            status_code=400,
            detail=f"That's within the next {(lock - date.today()).days} days, when schedules are locked. "
                   f"Please send a time-off request instead.",
        )
    win = _impact_window(payload.start_date, payload.end_date)
    before = coverage.snapshot(db, worker.organization_id, *win)
    x = AvailabilityException(worker_id=worker.id, start_date=payload.start_date,
                              end_date=payload.end_date, reason=payload.reason)
    db.add(x)
    impact = _alert_managers(
        db, worker, f"can't work {payload.start_date} – {payload.end_date}" + (f" ({payload.reason})" if payload.reason else ""),
        *win, before,
    )
    db.commit()
    db.refresh(x)
    return {"exception": _serialize_exception(x), "impact": impact}


@router.delete("/exceptions/{exception_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_exception(
    exception_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    x = db.query(AvailabilityException).filter(AvailabilityException.id == exception_id).first()
    if not x:
        raise HTTPException(status_code=404, detail="Not found")
    _resolve_target(db, current_user, x.worker_id)
    db.delete(x)
    db.commit()


# ─── Status & reminders ───────────────────────────────────────────────────────


def _worker_status(db: Session, worker: User, today: Optional[date] = None) -> dict:
    """up_to_date | ending_soon | missing, plus the current period."""
    today = today or date.today()
    rules = _rules(db, worker.organization_id)
    horizon = today + timedelta(days=int(rules.get("reminder_days_before_end", 14)))
    periods = db.query(AvailabilityPeriod).filter(AvailabilityPeriod.worker_id == worker.id).all()

    def covers(d):
        return [p for p in periods if p.start_date <= d and (p.end_date is None or d <= p.end_date)]

    current = sorted(covers(today), key=lambda p: (p.start_date, p.created_at), reverse=True)
    if not current:
        upcoming = [p for p in periods if p.start_date > today]
        if upcoming:
            nxt = min(upcoming, key=lambda p: p.start_date)
            return {"status": "up_to_date", "current": None, "next": _serialize_period(nxt), "ends": None}
        from app.models.availability import AvailabilityTemplate
        has_template = db.query(AvailabilityTemplate).filter(AvailabilityTemplate.worker_id == worker.id).first()
        return {"status": "up_to_date" if has_template else "missing", "current": None, "next": None, "ends": None,
                "legacy_template": bool(has_template)}

    cur = current[0]
    # Walk forward to find when this worker's availability actually runs out
    d = today
    last_covered = None
    while d <= horizon:
        if not covers(d):
            break
        last_covered = d
        d += timedelta(days=1)
    runs_out = last_covered is not None and last_covered < horizon
    return {
        "status": "ending_soon" if runs_out else "up_to_date",
        "current": _serialize_period(cur),
        "ends": last_covered if runs_out else cur.end_date,
    }


@router.get("/team-status")
def team_status(
    current_user: User = Depends(require_manager),
    db: Session = Depends(get_db),
):
    workers = db.query(User).filter(
        User.organization_id == current_user.organization_id,
        User.is_active == True, User.is_schedulable == True,  # noqa: E712
    ).order_by(User.first_name).all()
    out = []
    for w in workers:
        st = _worker_status(db, w)
        out.append({"worker_id": w.id, "name": w.full_name, **st})
    summary = {k: sum(1 for r in out if r["status"] == k) for k in ("up_to_date", "ending_soon", "missing")}
    return {"workers": out, "summary": summary}


def send_availability_reminders(db: Session, today: Optional[date] = None) -> int:
    """Remind workers whose availability runs out soon (at most once a week each)."""
    today = today or date.today()
    sent = 0
    workers = db.query(User).filter(User.is_active == True, User.is_schedulable == True).all()  # noqa: E712
    from datetime import datetime as _dt
    from app.models.notification import Notification

    for w in workers:
        st = _worker_status(db, w, today)
        if st["status"] == "missing":
            if w.role != "worker":
                continue  # don't nag owners/managers
            # Weekly nudge for people who never set availability
            recent = db.query(Notification).filter(
                Notification.user_id == w.id,
                Notification.type == "availability_reminder",
                Notification.created_at >= _dt.combine(today - timedelta(days=6), _dt.min.time()),
            ).first()
            if recent:
                continue
            msg = "Let your manager know when you can work — it takes a minute and helps you get the shifts you want."
            create_notification(db, user_id=w.id, title="Set your availability", message=msg,
                                notif_type="availability_reminder", meta={})
            send_push_to_user(db, user_id=w.id, title="Set your availability", body=msg,
                              data={"type": "availability_reminder"})
            sent += 1
            continue
        if st["status"] != "ending_soon" or not st.get("current"):
            continue
        period = db.query(AvailabilityPeriod).filter(AvailabilityPeriod.id == st["current"]["id"]).first()
        if period.reminder_sent_at and (today - period.reminder_sent_at).days < 7:
            continue
        ends = st["ends"]
        msg = (f"Your availability '{period.name}' ends {ends.strftime('%b')} {ends.day}. "
               f"Set your availability for after that so you keep getting shifts.")
        create_notification(db, user_id=w.id, title="Update your availability", message=msg,
                            notif_type="availability_reminder", meta={"period_id": period.id})
        send_push_to_user(db, user_id=w.id, title="Update your availability", body=msg,
                          data={"type": "availability_reminder"})
        period.reminder_sent_at = today
        sent += 1
    db.commit()
    return sent


@router.post("/reminders/run")
def run_reminders(
    x_cron_secret: Optional[str] = Header(None),
    db: Session = Depends(get_db),
):
    """Called daily by cron: `curl -X POST -H "X-Cron-Secret: …" https://…/api/availability/reminders/run`."""
    if not app_settings.CRON_SECRET or x_cron_secret != app_settings.CRON_SECRET:
        raise HTTPException(status_code=403, detail="Forbidden")
    return {"reminders_sent": send_availability_reminders(db)}
