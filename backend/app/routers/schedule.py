from datetime import date, datetime, timedelta
from typing import List

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.dependencies import get_current_user, require_manager
from app.models.schedule import ScheduleDraft
from app.models.shift import Shift
from app.models import ShiftBid, ShiftSwapRequest, TimeClock
from app.models.user import User
from app.schemas.schedule import ScheduleCreate
from app.services.audit_service import log_action
from app.services.notification_service import notify_org
from app.core.time import utcnow

router = APIRouter()


def _build_response(schedule: ScheduleDraft, db: Session) -> dict:
    shifts = db.query(Shift).filter(Shift.schedule_id == schedule.id).all()
    return {
        "id": schedule.id,
        "organization_id": schedule.organization_id,
        "week_start": schedule.week_start,
        "status": schedule.status,
        "algorithm_used": schedule.algorithm_used,
        "coverage_pct": schedule.coverage_pct,
        "estimated_cost": schedule.estimated_cost,
        "published_at": schedule.published_at,
        "created_at": schedule.created_at,
        "shift_count": len(shifts),
        "filled_count": sum(1 for s in shifts if s.assigned_to),
    }


@router.get("/")
def list_schedules(
    current_user: User = Depends(require_manager),
    db: Session = Depends(get_db),
):
    schedules = (
        db.query(ScheduleDraft)
        .filter(ScheduleDraft.organization_id == current_user.organization_id)
        .order_by(ScheduleDraft.week_start.desc())
        .all()
    )
    return [_build_response(s, db) for s in schedules]


@router.post("/", status_code=status.HTTP_201_CREATED)
def create_schedule(
    payload: ScheduleCreate,
    current_user: User = Depends(require_manager),
    db: Session = Depends(get_db),
):
    schedule = ScheduleDraft(
        organization_id=current_user.organization_id,
        week_start=payload.week_start,
        generated_by=current_user.id,
    )
    db.add(schedule)
    log_action(
        db, org_id=current_user.organization_id, user=current_user,
        action="create", entity_type="schedule", entity_id=schedule.id,
        description=f"{current_user.full_name} created schedule draft for week of {payload.week_start}",
        details={"week_start": str(payload.week_start)},
    )
    db.commit()
    db.refresh(schedule)
    return _build_response(schedule, db)


@router.get("/{schedule_id}")
def get_schedule(
    schedule_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    schedule = db.query(ScheduleDraft).filter(
        ScheduleDraft.id == schedule_id,
        ScheduleDraft.organization_id == current_user.organization_id,
    ).first()
    if not schedule:
        raise HTTPException(status_code=404, detail="Schedule not found")
    return _build_response(schedule, db)


@router.post("/{schedule_id}/publish")
def publish_schedule(
    schedule_id: str,
    current_user: User = Depends(require_manager),
    db: Session = Depends(get_db),
):
    schedule = db.query(ScheduleDraft).filter(
        ScheduleDraft.id == schedule_id,
        ScheduleDraft.organization_id == current_user.organization_id,
    ).first()
    if not schedule:
        raise HTTPException(status_code=404, detail="Schedule not found")
    if schedule.status == "published":
        raise HTTPException(status_code=400, detail="Already published")

    # Assignments are already applied to shifts by /algorithm/run.
    # Publish just marks the draft official and notifies workers.
    schedule.status = "published"
    schedule.published_at = utcnow()
    log_action(
        db, org_id=current_user.organization_id, user=current_user,
        action="publish", entity_type="schedule", entity_id=schedule_id,
        description=f"{current_user.full_name} published schedule for week of {schedule.week_start}",
    )
    db.commit()

    # Notify all workers in the org that the schedule has been published
    notify_org(
        db=db,
        org_id=current_user.organization_id,
        title="Schedule Published",
        message=f"Your schedule for the week of {schedule.week_start} is now available.",
        notif_type="schedule",
    )

    return {"detail": "Schedule published", "schedule_id": schedule_id}


@router.delete("/{schedule_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_schedule(
    schedule_id: str,
    discard_shifts: bool = Query(False, description="Also remove the shifts this build made"),
    current_user: User = Depends(require_manager),
    db: Session = Depends(get_db),
):
    """Delete a draft. With discard_shifts, also undo the build: its assigned shifts and the empty
    template shifts it generated go too (anything with a swap, bid or clock-in is kept)."""
    schedule = db.query(ScheduleDraft).filter(
        ScheduleDraft.id == schedule_id,
        ScheduleDraft.organization_id == current_user.organization_id,
        ScheduleDraft.status == "draft",
    ).first()
    if not schedule:
        raise HTTPException(status_code=404, detail="Schedule not found or not a draft")
    removed = 0
    if discard_shifts:
        week_end = schedule.week_start + timedelta(days=6)
        candidates = db.query(Shift).filter(
            Shift.organization_id == current_user.organization_id,
            Shift.date >= schedule.week_start, Shift.date <= week_end,
        ).all()
        for sh in candidates:
            made_by_build = sh.schedule_id == schedule.id or (
                sh.schedule_id is None and sh.template_id and sh.status == "open"
                and sh.assigned_to is None and sh.original_worker_id is None
            )
            has_history = (
                db.query(ShiftSwapRequest).filter(ShiftSwapRequest.shift_id == sh.id).first()
                or db.query(ShiftBid).filter(ShiftBid.shift_id == sh.id).first()
                or db.query(TimeClock).filter(TimeClock.shift_id == sh.id).first()
            )
            if made_by_build and not has_history:
                db.delete(sh)
                removed += 1
        db.flush()
    log_action(
        db, org_id=current_user.organization_id, user=current_user,
        action="delete", entity_type="schedule", entity_id=schedule_id,
        description=f"{current_user.full_name} discarded the draft for week of {schedule.week_start}"
                    + (f" and its {removed} shift(s)" if discard_shifts else ""),
    )
    db.delete(schedule)
    db.commit()
