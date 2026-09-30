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
from app.models.shift_bid import ShiftBid
from app.models.shift_swap import ShiftSwapRequest
from app.models.time_clock import TimeClock
from app.services.scheduling import ALGORITHMS, ALGORITHM_LABELS, DEFAULT_ALGORITHM, run_algorithm
from app.services.notification_service import notify_org

router = APIRouter()

@router.get("/algorithms")
def list_algorithms():
    """Algorithms shown to managers, in display order, with plain-English labels."""
    return [
        {
            "key": key,
            "label": label,
            "description": desc,
            "default": key == DEFAULT_ALGORITHM,
        }
        for key, (label, desc) in ALGORITHM_LABELS.items()
    ]


def _protected_shift_ids(db: Session, shifts: List[Shift]) -> set:
    """Shifts in the week the AI Scheduler must never delete or reassign.

    - created by hand (not from a template)
    - linked to time-clock records, swap requests or bids
    - open for pickup, completed or cancelled
    """
    ids = [s.id for s in shifts]
    if not ids:
        return set()
    protected = {
        s.id for s in shifts
        if s.template_id is None
        or s.is_open_for_pickup
        or s.status in ("completed", "cancelled")
    }
    protected |= {r[0] for r in db.query(TimeClock.shift_id).filter(TimeClock.shift_id.in_(ids))}
    protected |= {r[0] for r in db.query(ShiftSwapRequest.shift_id).filter(ShiftSwapRequest.shift_id.in_(ids))}
    protected |= {r[0] for r in db.query(ShiftBid.shift_id).filter(ShiftBid.shift_id.in_(ids))}
    return protected


@router.post("/run", response_model=dict)
def run(
    payload: AlgorithmRequest,
    current_user: User = Depends(require_manager),
    db: Session = Depends(get_db),
):
    """Build (or rebuild) the week's schedule from templates and assign workers.

    Safe to run more than once: hand-made shifts, shifts with swaps/bids/time
    clock records and open-for-pickup shifts are kept and their workers stay
    on them. A published week is only rebuilt when `replace_published` is set.
    """
    from datetime import timedelta
    from app.models.shift_template import ShiftTemplate

    if payload.algorithm not in ALGORITHMS:
        raise HTTPException(status_code=400, detail=f"Unknown algorithm: {payload.algorithm}")

    org_id = current_user.organization_id
    week_end = payload.week_start + timedelta(days=6)

    published = db.query(ScheduleDraft).filter(
        ScheduleDraft.organization_id == org_id,
        ScheduleDraft.week_start == payload.week_start,
        ScheduleDraft.status == "published",
    ).first()
    if published and not payload.replace_published:
        raise HTTPException(
            status_code=409,
            detail="This week is already published. Rebuilding it will change shifts your team can already see.",
        )

    existing = db.query(Shift).filter(
        Shift.organization_id == org_id,
        Shift.date >= payload.week_start,
        Shift.date <= week_end,
    ).all()
    protected = _protected_shift_ids(db, existing)

    # ── Step 1: Remove only template-generated, untouched shifts ──
    removable = [s.id for s in existing if s.id not in protected]
    if removable:
        db.query(Shift).filter(Shift.id.in_(removable)).delete(synchronize_session=False)

    # Positions already covered by protected shifts: (template, date, role) -> count
    kept_positions: Dict[tuple, int] = {}
    for s in existing:
        if s.id in protected and s.template_id and s.status != "cancelled":
            key = (s.template_id, s.date, s.worker_type_id)
            kept_positions[key] = kept_positions.get(key, 0) + 1

    # ── Step 2: Regenerate shifts from templates ──
    templates = db.query(ShiftTemplate).filter(ShiftTemplate.organization_id == org_id).all()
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
            remaining = (required_count or 1) - kept_positions.get((tmpl.id, shift_date, worker_type_id), 0)
            if remaining <= 0:
                continue
            db.add(Shift(
                organization_id=org_id,
                template_id=tmpl.id,
                title=tmpl.name,
                date=shift_date,
                start_time=tmpl.start_time,
                end_time=tmpl.end_time,
                worker_type_id=worker_type_id,
                location=tmpl.location,
                notes=tmpl.notes,
                required_count=remaining,
            ))
    db.flush()

    # ── Step 3: Run the algorithm (protected shifts keep their workers) ──
    result = run_algorithm(
        org_id=org_id,
        week_start=payload.week_start,
        algorithm=payload.algorithm,
        params=payload.params,
        db=db,
        locked_shift_ids=protected,
    )

    # ── Step 4: Save / update draft record ──
    pending = {"assignments": result["assignments"], "params": payload.params}
    sched = None
    if payload.schedule_id:
        sched = db.query(ScheduleDraft).filter(
            ScheduleDraft.id == payload.schedule_id,
            ScheduleDraft.organization_id == org_id,
        ).first()
        if not sched:
            raise HTTPException(status_code=404, detail="Schedule not found")
    if sched is None:
        # Reuse this week's latest draft instead of piling up new ones
        sched = published or db.query(ScheduleDraft).filter(
            ScheduleDraft.organization_id == org_id,
            ScheduleDraft.week_start == payload.week_start,
            ScheduleDraft.status == "draft",
        ).order_by(ScheduleDraft.created_at.desc()).first()
    if sched is None:
        sched = ScheduleDraft(
            organization_id=org_id,
            week_start=payload.week_start,
            generated_by=current_user.id,
        )
        db.add(sched)
        db.flush()
    sched.algorithm_used = payload.algorithm
    sched.algorithm_params = pending
    sched.coverage_pct = result["stats"]["coverage_pct"]
    sched.estimated_cost = result["stats"]["estimated_cost"]
    if sched.status != "published":
        sched.status = "draft"
    schedule_id = sched.id

    # ── Step 5: Apply assignments to shifts ──
    by_shift: dict = {}
    for asgn in result["assignments"]:
        by_shift.setdefault(asgn["shift_id"], []).append(asgn["worker_id"])

    for shift_id, worker_ids in by_shift.items():
        shift = db.query(Shift).filter(Shift.id == shift_id, Shift.organization_id == org_id).first()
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
