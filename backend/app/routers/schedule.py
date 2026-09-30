from datetime import date, datetime
from typing import List

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.dependencies import get_current_user, require_manager
from app.models.schedule import ScheduleDraft
from app.models.shift import Shift
from app.models.user import User
from app.schemas.schedule import ScheduleCreate
from app.services.audit_service import log_action
from app.services.notification_service import notify_org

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
    schedule.published_at = datetime.utcnow()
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
    current_user: User = Depends(require_manager),
    db: Session = Depends(get_db),
):
    schedule = db.query(ScheduleDraft).filter(
        ScheduleDraft.id == schedule_id,
        ScheduleDraft.organization_id == current_user.organization_id,
        ScheduleDraft.status == "draft",
    ).first()
    if not schedule:
        raise HTTPException(status_code=404, detail="Schedule not found or not a draft")
    log_action(
        db, org_id=current_user.organization_id, user=current_user,
        action="delete", entity_type="schedule", entity_id=schedule_id,
        description=f"{current_user.full_name} deleted schedule draft for week of {schedule.week_start}",
    )
    db.delete(schedule)
    db.commit()
