from datetime import date, time
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.dependencies import get_current_user, require_manager
from app.models.availability import Availability, AvailabilityTemplate
from app.models.user import User
from app.schemas.availability import (
    AvailabilitySubmit,
    AvailabilityTemplateSubmit,
    ManagerAvailabilitySubmit,
)
from app.services.audit_service import log_action

router = APIRouter()


@router.get("/")
def get_my_availability(
    week_start: Optional[date] = Query(None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = db.query(Availability).filter(Availability.worker_id == current_user.id)
    if week_start:
        q = q.filter(Availability.week_start == week_start)
    avails = q.order_by(Availability.day_of_week).all()
    return [
        {
            "id": a.id,
            "worker_id": a.worker_id,
            "week_start": a.week_start,
            "day_of_week": a.day_of_week,
            "start_time": a.start_time,
            "end_time": a.end_time,
            "notes": a.notes,
        }
        for a in avails
    ]


@router.post("/submit")
def submit_availability(
    payload: AvailabilitySubmit,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Replace all availability records for the given week."""
    db.query(Availability).filter(
        Availability.worker_id == current_user.id,
        Availability.week_start == payload.week_start,
    ).delete()

    for slot in payload.slots:
        avail = Availability(
            worker_id=current_user.id,
            week_start=payload.week_start,
            day_of_week=slot.day_of_week,
            start_time=slot.start_time,
            end_time=slot.end_time,
            notes=slot.notes,
        )
        db.add(avail)

    log_action(
        db, org_id=current_user.organization_id, user=current_user,
        action="update", entity_type="availability", entity_id=current_user.id,
        description=f"{current_user.full_name} updated availability for week of {payload.week_start}",
        details={"week_start": str(payload.week_start), "slot_count": len(payload.slots)},
    )
    db.commit()
    return {"detail": "Availability saved", "week_start": str(payload.week_start)}


@router.get("/template")
def get_availability_template(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    templates = (
        db.query(AvailabilityTemplate)
        .filter(
            AvailabilityTemplate.worker_id == current_user.id,
            AvailabilityTemplate.is_available == 1,
        )
        .order_by(AvailabilityTemplate.day_of_week)
        .all()
    )
    return [
        {
            "id": t.id,
            "day_of_week": t.day_of_week,
            "start_time": t.start_time,
            "end_time": t.end_time,
            "is_available": bool(t.is_available),
        }
        for t in templates
    ]


@router.post("/template")
def save_availability_template(
    payload: AvailabilityTemplateSubmit,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    db.query(AvailabilityTemplate).filter(
        AvailabilityTemplate.worker_id == current_user.id
    ).delete()

    for slot in payload.slots:
        t = AvailabilityTemplate(
            worker_id=current_user.id,
            day_of_week=slot.day_of_week,
            start_time=slot.start_time,
            end_time=slot.end_time,
            is_available=1 if slot.is_available else 0,
        )
        db.add(t)
    # Days left out are explicitly "unavailable" (so an all-unavailable week
    # is never mistaken for "hasn't filled it in")
    covered = {slot.day_of_week for slot in payload.slots}
    for day in range(7):
        if day not in covered:
            db.add(AvailabilityTemplate(
                worker_id=current_user.id, day_of_week=day,
                start_time=time(0, 0), end_time=time(0, 0), is_available=0,
            ))
    log_action(
        db, org_id=current_user.organization_id, user=current_user,
        action="update", entity_type="availability_template", entity_id=current_user.id,
        description=f"{current_user.full_name} updated their standing availability template",
    )
    db.commit()
    return {"detail": "Template saved"}


@router.post("/org/submit")
def manager_submit_availability(
    payload: ManagerAvailabilitySubmit,
    current_user: User = Depends(require_manager),
    db: Session = Depends(get_db),
):
    """Manager sets or overrides a worker's availability for a given week."""
    worker = db.query(User).filter(
        User.id == payload.worker_id,
        User.organization_id == current_user.organization_id,
    ).first()
    if not worker:
        raise HTTPException(status_code=404, detail="Worker not found in your organization")

    db.query(Availability).filter(
        Availability.worker_id == payload.worker_id,
        Availability.week_start == payload.week_start,
    ).delete()

    for slot in payload.slots:
        avail = Availability(
            worker_id=payload.worker_id,
            week_start=payload.week_start,
            day_of_week=slot.day_of_week,
            start_time=slot.start_time,
            end_time=slot.end_time,
            notes=slot.notes,
        )
        db.add(avail)

    log_action(
        db, org_id=current_user.organization_id, user=current_user,
        action="override", entity_type="availability", entity_id=payload.worker_id,
        description=f"{current_user.full_name} overrode availability for {worker.first_name} {worker.last_name} (week of {payload.week_start})",
        details={"worker_id": payload.worker_id, "week_start": str(payload.week_start), "slot_count": len(payload.slots)},
    )
    db.commit()
    return {"detail": f"Availability saved for {worker.first_name} {worker.last_name}"}


@router.get("/org")
def get_org_availability(
    week_start: date,
    current_user: User = Depends(require_manager),
    db: Session = Depends(get_db),
):
    """Manager view: all workers' availability for a given week.
    
    Falls back to standing templates for workers who haven't submitted
    week-specific availability. Also returns a list of workers with
    no availability data at all.
    """
    workers = (
        db.query(User)
        .filter(
            User.organization_id == current_user.organization_id,
            User.role == "worker",
            User.is_active == True,
        )
        .all()
    )

    # Week-specific availability
    avails = (
        db.query(Availability)
        .join(User, User.id == Availability.worker_id)
        .filter(
            User.organization_id == current_user.organization_id,
            Availability.week_start == week_start,
        )
        .all()
    )

    workers_with_weekly = {a.worker_id for a in avails}

    result = [
        {
            "id": a.id,
            "worker_id": a.worker_id,
            "worker_name": a.worker.full_name,
            "week_start": a.week_start,
            "day_of_week": a.day_of_week,
            "start_time": a.start_time,
            "end_time": a.end_time,
            "source": "weekly",
        }
        for a in avails
    ]

    # Fall back to templates for workers without week-specific records
    workers_needing_template = [w for w in workers if w.id not in workers_with_weekly]
    if workers_needing_template:
        templates = (
            db.query(AvailabilityTemplate)
            .filter(
                AvailabilityTemplate.worker_id.in_([w.id for w in workers_needing_template]),
                AvailabilityTemplate.is_available == 1,
            )
            .all()
        )
        template_worker_ids = set()
        for t in templates:
            worker = next((w for w in workers if w.id == t.worker_id), None)
            result.append({
                "id": t.id,
                "worker_id": t.worker_id,
                "worker_name": worker.full_name if worker else "Unknown",
                "week_start": week_start,
                "day_of_week": t.day_of_week,
                "start_time": t.start_time,
                "end_time": t.end_time,
                "source": "template",
            })
            template_worker_ids.add(t.worker_id)
        workers_with_any = workers_with_weekly | template_worker_ids
    else:
        workers_with_any = workers_with_weekly

    no_availability = [
        {"id": w.id, "name": w.full_name, "worker_type": w.worker_type_rel.name if w.worker_type_rel else None}
        for w in workers
        if w.id not in workers_with_any
    ]

    return {
        "availability": result,
        "workers_without_availability": no_availability,
    }
