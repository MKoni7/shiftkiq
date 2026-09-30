from datetime import date
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.dependencies import require_manager
from app.models.schedule import ScheduleDraft
from app.models.shift import Shift
from app.models.user import User
from app.schemas.schedule import AlgorithmRequest, AlgorithmResult
from app.services.scheduling import ALGORITHMS, run_algorithm
from app.services.notification_service import notify_org

router = APIRouter()

ALGORITHM_DESCRIPTIONS = {
    "basic": "Fast fill — assigns first available eligible worker to each shift.",
    "balanced_hours": "Balanced — minimises variance in hours worked across your team.",
    "seniority": "Seniority-first — senior employees get first roster picks.",
    "min_cost": "Minimum cost — assigns the lowest-cost eligible worker to each shift.",
}


@router.get("/algorithms")
def list_algorithms():
    return [
        {"key": key, "description": desc}
        for key, desc in ALGORITHM_DESCRIPTIONS.items()
    ]


@router.post("/run", response_model=dict)
def run(
    payload: AlgorithmRequest,
    current_user: User = Depends(require_manager),
    db: Session = Depends(get_db),
):
    from datetime import timedelta
    from app.models.shift_template import ShiftTemplate

    if payload.algorithm not in ALGORITHMS:
        raise HTTPException(status_code=400, detail=f"Unknown algorithm: {payload.algorithm}")

    week_end = payload.week_start + timedelta(days=6)

    # ── Step 1: Wipe all shifts for the week so we start clean ──
    db.query(Shift).filter(
        Shift.organization_id == current_user.organization_id,
        Shift.date >= payload.week_start,
        Shift.date <= week_end,
    ).delete(synchronize_session=False)

    # ── Step 2: Regenerate shifts from templates ──
    templates = db.query(ShiftTemplate).filter(
        ShiftTemplate.organization_id == current_user.organization_id
    ).all()
    for tmpl in templates:
        shift_date = payload.week_start + timedelta(days=tmpl.day_of_week)
        slots = tmpl.slots if tmpl.slots else []
        slot_entries = (
            [(s.worker_type_id, s.required_count) for s in slots]
            if slots
            else [(tmpl.worker_type_id, tmpl.required_count or 1)] if tmpl.worker_type_id
            else []
        )
        for worker_type_id, required_count in slot_entries:
            db.add(Shift(
                organization_id=current_user.organization_id,
                template_id=tmpl.id,
                title=tmpl.name,
                date=shift_date,
                start_time=tmpl.start_time,
                end_time=tmpl.end_time,
                worker_type_id=worker_type_id,
                location=tmpl.location,
                notes=tmpl.notes,
                required_count=required_count,
            ))
    db.flush()  # make new shifts visible to the algorithm query below

    # ── Step 3: Run the algorithm ──
    result = run_algorithm(
        org_id=current_user.organization_id,
        week_start=payload.week_start,
        algorithm=payload.algorithm,
        params=payload.params,
        db=db,
    )

    # ── Step 4: Save / update draft record ──
    schedule_id = payload.schedule_id
    pending = {
        "assignments": result["assignments"],
        "params": payload.params,
    }
    if not schedule_id:
        sched = ScheduleDraft(
            organization_id=current_user.organization_id,
            week_start=payload.week_start,
            algorithm_used=payload.algorithm,
            algorithm_params=pending,
            generated_by=current_user.id,
            coverage_pct=result["stats"]["coverage_pct"],
            estimated_cost=result["stats"]["estimated_cost"],
        )
        db.add(sched)
        db.flush()
        schedule_id = sched.id
    else:
        sched = db.query(ScheduleDraft).filter(
            ScheduleDraft.id == schedule_id,
            ScheduleDraft.organization_id == current_user.organization_id,
        ).first()
        if not sched:
            raise HTTPException(status_code=404, detail="Schedule not found")
        sched.algorithm_used = payload.algorithm
        sched.algorithm_params = pending
        sched.coverage_pct = result["stats"]["coverage_pct"]
        sched.estimated_cost = result["stats"]["estimated_cost"]
        sched.status = "draft"

    # ── Step 5: Apply assignments to shifts immediately ──
    assignments = result["assignments"]
    by_shift: dict = {}
    for asgn in assignments:
        by_shift.setdefault(asgn["shift_id"], []).append(asgn["worker_id"])

    for shift_id, worker_ids in by_shift.items():
        shift = db.query(Shift).filter(Shift.id == shift_id).first()
        if not shift:
            continue
        shift.assigned_to = worker_ids[0]
        shift.status = "assigned"
        shift.schedule_id = schedule_id
        for wid in worker_ids[1:]:
            db.add(Shift(
                organization_id=shift.organization_id,
                worker_type_id=shift.worker_type_id,
                schedule_id=schedule_id,
                template_id=shift.template_id,
                title=shift.title,
                date=shift.date,
                start_time=shift.start_time,
                end_time=shift.end_time,
                location=shift.location,
                notes=shift.notes,
                required_count=1,
                status="assigned",
                assigned_to=wid,
            ))

    db.commit()

    return {
        "schedule_id": schedule_id,
        "week_start": str(payload.week_start),
        "algorithm": payload.algorithm,
        **result,
    }


@router.post("/generate-from-templates")
def generate_from_templates(
    week_start: date,
    current_user: User = Depends(require_manager),
    db: Session = Depends(get_db),
):
    """Instantiate shifts from templates for a given week, then return them."""
    from app.models.shift_template import ShiftTemplate
    from datetime import timedelta

    templates = db.query(ShiftTemplate).filter(
        ShiftTemplate.organization_id == current_user.organization_id
    ).all()

    if not templates:
        raise HTTPException(status_code=404, detail="No templates defined")

    # Create a draft schedule
    sched = ScheduleDraft(
        organization_id=current_user.organization_id,
        week_start=week_start,
        generated_by=current_user.id,
    )
    db.add(sched)
    db.flush()

    created = 0
    for tmpl in templates:
        shift_date = week_start + timedelta(days=tmpl.day_of_week)

        # Use template slots if defined (e.g. 2× Sandwich, 3× Grill), otherwise fall back to legacy required_count
        slots = tmpl.slots if tmpl.slots else []
        if slots:
            slot_entries = [(slot.worker_type_id, slot.required_count) for slot in slots]
        else:
            wt_id = tmpl.worker_type_id
            count = tmpl.required_count if tmpl.required_count else 1
            slot_entries = [(wt_id, count)] if wt_id else []

        for worker_type_id, required_count in slot_entries:
            # One shift per slot — skip if it already exists
            exists = db.query(Shift).filter(
                Shift.organization_id == current_user.organization_id,
                Shift.template_id == tmpl.id,
                Shift.date == shift_date,
                Shift.worker_type_id == worker_type_id,
            ).first()
            if exists:
                continue
            shift = Shift(
                organization_id=current_user.organization_id,
                schedule_id=sched.id,
                template_id=tmpl.id,
                title=tmpl.name,
                date=shift_date,
                start_time=tmpl.start_time,
                end_time=tmpl.end_time,
                worker_type_id=worker_type_id,
                location=tmpl.location,
                notes=tmpl.notes,
                required_count=required_count,
            )
            db.add(shift)
            created += 1

    db.commit()
    return {
        "schedule_id": sched.id,
        "week_start": str(week_start),
        "shifts_created": created,
        "detail": "Shifts generated from templates. Run an algorithm to assign workers.",
    }
