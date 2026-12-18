from datetime import date, datetime, timedelta
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.dependencies import get_current_user, require_manager
from app.models.shift import Shift
from app.models.shift_template import ShiftTemplate
from app.services.push_service import send_push_to_org, send_push_to_user
from app.models.template_slot import TemplateSlot
from app.models.template_role_requirement import TemplateRoleRequirement
from app.models.user import User
from app.schemas.shift import (
    ShiftCreate,
    ShiftResponse,
    ShiftTemplateCreate,
    ShiftTemplateResponse,
    ShiftTemplateUpdate,
    ShiftUpdate,
    TemplateSlotIn,
)
from app.services.audit_service import log_action
from app.services.org_guard import ensure_in_org
from app.services import template_rules as tr
from app.services import cover
from app.core.time import utcnow

router = APIRouter()


def _shift_hours(shift: Shift) -> float:
    start = datetime.combine(date.today(), shift.start_time)
    end = datetime.combine(date.today(), shift.end_time)
    return max(0.0, (end - start).seconds / 3600)


def _enrich_shift(shift: Shift) -> dict:
    return {
        "id": shift.id,
        "organization_id": shift.organization_id,
        "schedule_id": shift.schedule_id,
        "template_id": shift.template_id,
        "title": shift.title,
        "date": shift.date,
        "start_time": shift.start_time,
        "end_time": shift.end_time,
        "worker_type_id": shift.worker_type_id,
        "worker_type_name": shift.worker_type_rel.name if shift.worker_type_rel else None,
        "worker_type_color": shift.worker_type_rel.color if shift.worker_type_rel else None,
        "required_count": shift.required_count,
        "location": shift.location,
        "notes": shift.notes,
        "handover_notes": shift.handover_notes,
        "status": shift.status,
        "assigned_to": shift.assigned_to,
        "assigned_worker_name": shift.assigned_worker.full_name if shift.assigned_worker else None,
        "is_open_for_pickup": shift.is_open_for_pickup,
        "is_urgent": shift.is_urgent,
        "original_worker_id": shift.original_worker_id,
        "call_out_reason": shift.call_out_reason,
        "called_out_at": shift.called_out_at,
        "duration_hours": _shift_hours(shift),
        "created_at": shift.created_at,
    }


# ── Shift Templates ────────────────────────────────────────────────────────


def _enrich_template(t: ShiftTemplate) -> dict:
    return {
        "id": t.id,
        "organization_id": t.organization_id,
        "name": t.name,
        "day_of_week": t.day_of_week,
        "start_time": t.start_time,
        "end_time": t.end_time,
        "worker_type_id": t.worker_type_id,
        "worker_type_name": t.worker_type_rel.name if t.worker_type_rel else None,
        "worker_type_color": t.worker_type_rel.color if t.worker_type_rel else None,
        "required_count": t.required_count,
        "location": t.location,
        "notes": t.notes,
        "flexible_roles": t.flexible_roles,
        "slots": [
            {
                "id": s.id,
                "worker_type_id": s.worker_type_id,
                "worker_type_name": s.worker_type_rel.name if s.worker_type_rel else None,
                "worker_type_color": s.worker_type_rel.color if s.worker_type_rel else None,
                "required_count": s.required_count,
            }
            for s in (t.slots or [])
        ],
        "role_requirements": [
            {
                "id": r.id,
                "custom_role_id": r.custom_role_id,
                "custom_role_name": r.custom_role_rel.name if r.custom_role_rel else None,
                "custom_role_color": r.custom_role_rel.color if r.custom_role_rel else None,
                "required_count": r.required_count,
            }
            for r in (t.role_requirements or [])
        ],
        "created_at": t.created_at,
    }


def _ensure_valid_day_templates(db: Session, org_id: str, name: str, day_of_week: int, start, end, exclude_id: Optional[str] = None):
    """Reject a template that would overlap another on the same day (or end before it starts).

    Same rule and wording as validateDayTemplates() in the Shift templates form (lib/templates.ts).
    """
    others = db.query(ShiftTemplate).filter(
        ShiftTemplate.organization_id == org_id,
        ShiftTemplate.day_of_week == day_of_week,
    )
    if exclude_id:
        others = others.filter(ShiftTemplate.id != exclude_id)
    candidate = tr.TemplateRange(name=name, start=tr.parse_time(start), end=tr.parse_time(end, is_end=True), id="__candidate__")
    problems = tr.validate_day_templates([tr.from_model(o) for o in others.all()] + [candidate])
    mine = [p for p in problems if "__candidate__" in p.template_ids]
    if mine:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail=mine[0].message)


@router.get("/templates", response_model=List[dict])
def list_templates(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    templates = db.query(ShiftTemplate).filter(
        ShiftTemplate.organization_id == current_user.organization_id
    ).all()
    return [_enrich_template(t) for t in templates]


@router.post("/templates", status_code=status.HTTP_201_CREATED)
def create_template(
    payload: ShiftTemplateCreate,
    current_user: User = Depends(require_manager),
    db: Session = Depends(get_db),
):
    ensure_in_org(
        db, current_user.organization_id,
        worker_type_ids=[payload.worker_type_id] + [sl.worker_type_id for sl in (payload.slots or [])],
        custom_role_ids=[rr.custom_role_id for rr in (payload.role_requirements or [])],
    )
    _ensure_valid_day_templates(db, current_user.organization_id, payload.name, payload.day_of_week, payload.start_time, payload.end_time)
    data = payload.model_dump(exclude={"slots", "role_requirements"})
    # Fall back to the first slot's worker_type_id when top-level is missing
    if not data.get("worker_type_id") and payload.slots:
        data["worker_type_id"] = payload.slots[0].worker_type_id
    tmpl = ShiftTemplate(organization_id=current_user.organization_id, **data)
    db.add(tmpl)
    db.flush()
    if payload.slots:
        for s in payload.slots:
            tmpl.slots.append(TemplateSlot(
                worker_type_id=s.worker_type_id,
                required_count=s.required_count,
            ))
    if payload.role_requirements:
        for rr in payload.role_requirements:
            tmpl.role_requirements.append(TemplateRoleRequirement(
                custom_role_id=rr.custom_role_id,
                required_count=rr.required_count,
            ))
    log_action(
        db, org_id=current_user.organization_id, user=current_user,
        action="create", entity_type="shift_template", entity_id=tmpl.id,
        description=f"{current_user.full_name} created shift template '{payload.name}'",
    )
    db.commit()
    tmpl = db.query(ShiftTemplate).filter(ShiftTemplate.id == tmpl.id).first()
    return _enrich_template(tmpl)


@router.put("/templates/{tmpl_id}")
def update_template(
    tmpl_id: str,
    payload: ShiftTemplateUpdate,
    current_user: User = Depends(require_manager),
    db: Session = Depends(get_db),
):
    tmpl = db.query(ShiftTemplate).filter(
        ShiftTemplate.id == tmpl_id,
        ShiftTemplate.organization_id == current_user.organization_id,
    ).first()
    if not tmpl:
        raise HTTPException(status_code=404, detail="Template not found")
    ensure_in_org(
        db, current_user.organization_id,
        worker_type_ids=[payload.worker_type_id] + [sl.worker_type_id for sl in (payload.slots or [])],
        custom_role_ids=[rr.custom_role_id for rr in (payload.role_requirements or [])],
    )
    update_data = payload.model_dump(exclude_unset=True, exclude={"slots", "role_requirements"})
    _ensure_valid_day_templates(
        db, current_user.organization_id,
        update_data.get("name", tmpl.name),
        update_data.get("day_of_week", tmpl.day_of_week),
        update_data.get("start_time", tmpl.start_time),
        update_data.get("end_time", tmpl.end_time),
        exclude_id=tmpl.id,
    )
    for field, value in update_data.items():
        setattr(tmpl, field, value)
    if payload.slots is not None:
        # Replace all slots
        tmpl.slots.clear()
        for s in payload.slots:
            tmpl.slots.append(TemplateSlot(
                worker_type_id=s.worker_type_id,
                required_count=s.required_count,
            ))
    if payload.role_requirements is not None:
        # Replace all role requirements
        tmpl.role_requirements.clear()
        for rr in payload.role_requirements:
            tmpl.role_requirements.append(TemplateRoleRequirement(
                custom_role_id=rr.custom_role_id,
                required_count=rr.required_count,
            ))
    log_action(
        db, org_id=current_user.organization_id, user=current_user,
        action="update", entity_type="shift_template", entity_id=tmpl_id,
        description=f"{current_user.full_name} updated shift template '{tmpl.name}'",
    )
    db.commit()
    tmpl = db.query(ShiftTemplate).filter(ShiftTemplate.id == tmpl_id).first()
    return _enrich_template(tmpl)


@router.delete("/templates/{tmpl_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_template(
    tmpl_id: str,
    current_user: User = Depends(require_manager),
    db: Session = Depends(get_db),
):
    tmpl = db.query(ShiftTemplate).filter(
        ShiftTemplate.id == tmpl_id,
        ShiftTemplate.organization_id == current_user.organization_id,
    ).first()
    if not tmpl:
        raise HTTPException(status_code=404, detail="Template not found")
    log_action(
        db, org_id=current_user.organization_id, user=current_user,
        action="delete", entity_type="shift_template", entity_id=tmpl_id,
        description=f"{current_user.full_name} deleted shift template '{tmpl.name}'",
    )
    db.delete(tmpl)
    db.commit()


# ── Shift CRUD ─────────────────────────────────────────────────────────────


@router.get("/", response_model=List[dict])
def list_shifts(
    week_start: Optional[date] = Query(None),
    week_end: Optional[date] = Query(None),
    open_only: bool = False,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = db.query(Shift).filter(Shift.organization_id == current_user.organization_id)
    if week_start:
        q = q.filter(Shift.date >= week_start)
    if week_end:
        q = q.filter(Shift.date <= week_end)
    if open_only:
        q = q.filter(Shift.is_open_for_pickup == True)
    shifts = q.order_by(Shift.date, Shift.start_time).all()
    return [_enrich_shift(s) for s in shifts]


@router.get("/open", response_model=List[dict])
def list_open_shifts(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """All shifts open for pickup (sick/rescheduled) — for workers to claim.

    Each shift also says what picking it up means for the person asking (IMPLEMENTATION.md 3d):
    - `fits` / `why_not`: the same check as claiming (role, conflicts, hours, labour rules; usual availability
      isn't enforced when you volunteer)
    - `adds_hours`, `overtime_hours` (hours past the overtime line it would cause)
    - `pickup`: "claim" (posted by a manager or called out: yours on tap) or "bid" (a teammate is giving it away:
      goes through the swap rules), and `needs_approval_because` for a bid that a manager must approve first.
    """
    from app.models.organization import Organization
    from app.models.shift_swap import ShiftSwapRequest
    from app.routers.scheduling_settings import get_swap_rules
    from app.services import labour_rules as lr
    from app.services.swap_eligibility import _context_and_state, auto_approve_blocker, why_not

    shifts = (
        db.query(Shift)
        .filter(
            Shift.organization_id == current_user.organization_id,
            Shift.is_open_for_pickup == True,
            Shift.status == "open",
        )
        .order_by(Shift.date, Shift.start_time)
        .all()
    )
    if not shifts:
        return []
    org = db.query(Organization).filter(Organization.id == current_user.organization_id).first()
    swap_rules = get_swap_rules((org.settings or {}) if org else {})
    swapping = {
        r[0] for r in db.query(ShiftSwapRequest.shift_id).filter(
            ShiftSwapRequest.shift_id.in_([s.id for s in shifts]),
            ShiftSwapRequest.status.in_(["pending", "pending_approval"]),
        )
    }
    weeks: dict = {}
    out = []
    for s in shifts:
        week = s.date - timedelta(days=s.date.weekday())
        if week not in weeks:
            weeks[week] = _context_and_state(db, s)
        ctx, state = weeks[week]
        reason = why_not(db, s, current_user, voluntary=True, _cache=(ctx, state))
        adds = round(lr.shift_hours(s), 2)
        ot_line = float(ctx.rules.get("overtime_threshold_hours") or 44)
        before = state.hours.get(current_user.id, 0.0)
        overtime = round(max(0.0, before + adds - max(ot_line, before)), 2)
        pickup = "bid" if s.id in swapping else "claim"
        needs_approval = None
        if pickup == "bid" and reason is None:
            needs_approval = auto_approve_blocker(db, s, current_user, swap_rules)
        out.append({
            **_enrich_shift(s),
            "fits": reason is None,
            "why_not": reason,
            "adds_hours": adds,
            "overtime_hours": overtime,
            "pickup": pickup,
            "needs_approval_because": needs_approval,
        })
    return out


@router.get("/open/reasons")
def open_shift_reasons(
    week_start: date,
    current_user: User = Depends(require_manager),
    db: Session = Depends(get_db),
):
    """Why each open spot this week is open, and the best person to offer it to.

    For weeks the algorithm didn't just build (its result carries unfilled_reason itself). Runs the
    scheduler's eligibility check per open shift. Titles read "Sat Close · Grill · 8 PM – 12 AM".

    Shifts are grouped like the calendar groups them (day, template, role, hours), so a template slot that
    needs 3 Grill and has 1 gets one row with `open_count` 2, even though its shift row is "assigned".
    `shift_id` is an unassigned shift in the group when there is one (`can_post`: it can be posted for
    pickup), otherwise the filled shift, which an offer adds a position to.
    """
    week = cover.monday(week_start)
    org_id = current_user.organization_id
    week_shifts = (
        db.query(Shift).filter(
            Shift.organization_id == org_id, Shift.status != "cancelled",
            Shift.date >= week, Shift.date <= week + timedelta(days=6),
        ).order_by(Shift.date, Shift.start_time).all()
    )
    groups: dict = {}
    for s in week_shifts:
        key = (s.date, s.template_id or s.title, s.worker_type_id, s.start_time, s.end_time)
        groups.setdefault(key, []).append(s)
    open_groups = []
    for group in groups.values():
        needed = max(max(g.required_count or 1 for g in group), len(group))
        taken = [g for g in group if g.assigned_to]
        if needed - len(taken) <= 0:
            continue
        unassigned = [g for g in group if not g.assigned_to and g.status == "open"]
        rep = unassigned[0] if unassigned else max(group, key=lambda g: g.required_count or 1)
        open_groups.append((rep, needed - len(taken), {g.assigned_to for g in taken}, bool(unassigned)))
    if not open_groups:
        return []
    names = {t.id: t.name for t in db.query(ShiftTemplate).filter(ShiftTemplate.organization_id == org_id)}
    ctx, state = cover.week_state(db, org_id, week)
    out = []
    for s, open_count, on_it, can_post in open_groups:
        role = s.worker_type_rel.name if s.worker_type_rel else "Shift"
        block = names.get(s.template_id) or s.title
        hours = f"{tr.format_hour(tr.parse_time(s.start_time))} – {tr.format_hour(tr.parse_time(s.end_time, is_end=True))}"
        who, reasons, no_ot = cover.best_cover(s, ctx, state, exclude=on_it)
        if who:
            others = f"{sum(reasons.values())} other {role} staff can't: {cover.reasons_text(reasons)}. " if reasons else ""
            reason = f"{others}{who.full_name} is free then{', with no overtime' if no_ot else ''}."
            suggestion = {"label": f"Offer to {who.first_name}", "worker_id": who.id,
                          "note": "No overtime" if no_ot else "Goes into overtime"}
        else:
            reason = cover.unfilled_sentence(role, cover.qualified_count(s, ctx), reasons)
            suggestion = None
        out.append({
            "shift_id": s.id,
            "date": str(s.date),
            "title": f"{s.date.strftime('%a')} {block} · {role} · {hours}",
            "role": role,
            "role_color": s.worker_type_rel.color if s.worker_type_rel else None,
            "open_count": open_count,
            "can_post": can_post,
            "is_open_for_pickup": bool(s.is_open_for_pickup) if can_post else False,
            "reason": reason,
            "suggestion": suggestion,
        })
    return out


@router.post("/", status_code=status.HTTP_201_CREATED)
def create_shift(
    payload: ShiftCreate,
    current_user: User = Depends(require_manager),
    db: Session = Depends(get_db),
):
    ensure_in_org(
        db, current_user.organization_id,
        worker_type_ids=[payload.worker_type_id],
        schedule_id=payload.schedule_id,
        template_id=payload.template_id,
    )
    duplicate = db.query(Shift).filter(
        Shift.organization_id == current_user.organization_id,
        Shift.date == payload.date,
        Shift.start_time == payload.start_time,
        Shift.end_time == payload.end_time,
        Shift.worker_type_id == payload.worker_type_id,
    ).first()
    if duplicate:
        raise HTTPException(status_code=409, detail="A shift with the same date, time, and worker type already exists")

    shift = Shift(organization_id=current_user.organization_id, **payload.model_dump())
    db.add(shift)
    log_action(
        db, org_id=current_user.organization_id, user=current_user,
        action="create", entity_type="shift", entity_id=shift.id,
        description=f"{current_user.full_name} created shift '{payload.title}' on {payload.date}",
        details={"title": payload.title, "date": str(payload.date)},
    )
    db.commit()
    db.refresh(shift)
    return _enrich_shift(shift)


@router.put("/{shift_id}")
def update_shift(
    shift_id: str,
    payload: ShiftUpdate,
    current_user: User = Depends(require_manager),
    db: Session = Depends(get_db),
):
    shift = db.query(Shift).filter(
        Shift.id == shift_id,
        Shift.organization_id == current_user.organization_id,
    ).first()
    if not shift:
        raise HTTPException(status_code=404, detail="Shift not found")
    changes = payload.model_dump(exclude_none=True)
    ensure_in_org(
        db, current_user.organization_id,
        worker_type_ids=[changes.get("worker_type_id")],
        user_ids=[changes.get("assigned_to")],
    )
    for field, value in changes.items():
        setattr(shift, field, value)
    log_action(
        db, org_id=current_user.organization_id, user=current_user,
        action="update", entity_type="shift", entity_id=shift_id,
        description=f"{current_user.full_name} updated shift '{shift.title}'",
        details={"fields": list(changes.keys())},
    )
    db.commit()
    db.refresh(shift)
    return _enrich_shift(shift)


@router.delete("/week", status_code=status.HTTP_200_OK)
def delete_week_shifts(
    week_start: date = Query(...),
    week_end: date = Query(...),
    current_user: User = Depends(require_manager),
    db: Session = Depends(get_db),
):
    """Delete all shifts for the given date range (inclusive)."""
    shifts_to_delete = db.query(Shift).filter(
        Shift.organization_id == current_user.organization_id,
        Shift.date >= week_start,
        Shift.date <= week_end,
    ).all()
    count = len(shifts_to_delete)
    for s in shifts_to_delete:
        db.delete(s)
    if count:
        log_action(
            db, org_id=current_user.organization_id, user=current_user,
            action="delete", entity_type="shift", entity_id="bulk",
            description=f"{current_user.full_name} deleted {count} shifts for week of {week_start}",
        )
    db.commit()
    return {"deleted": count}


@router.delete("/{shift_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_shift(
    shift_id: str,
    current_user: User = Depends(require_manager),
    db: Session = Depends(get_db),
):
    shift = db.query(Shift).filter(
        Shift.id == shift_id,
        Shift.organization_id == current_user.organization_id,
    ).first()
    if not shift:
        raise HTTPException(status_code=404, detail="Shift not found")
    log_action(
        db, org_id=current_user.organization_id, user=current_user,
        action="delete", entity_type="shift", entity_id=shift_id,
        description=f"{current_user.full_name} deleted shift '{shift.title}' on {shift.date}",
    )
    db.delete(shift)
    db.commit()


@router.post("/{shift_id}/add-person")
def add_person_to_shift(
    shift_id: str,
    user_id: str = Query(..., description="Employee to add"),
    current_user: User = Depends(require_manager),
    db: Session = Depends(get_db),
):
    """Fill one more position on a multi-person shift (e.g. the 2nd of '2 × Grill')."""
    shift = db.query(Shift).filter(
        Shift.id == shift_id, Shift.organization_id == current_user.organization_id,
    ).first()
    if not shift:
        raise HTTPException(status_code=404, detail="Shift not found")
    ensure_in_org(db, current_user.organization_id, user_ids=[user_id])
    if not shift.assigned_to:
        shift.assigned_to = user_id
        shift.status = "assigned"
        target = shift
    else:
        target = Shift(
            organization_id=shift.organization_id, worker_type_id=shift.worker_type_id,
            schedule_id=shift.schedule_id, template_id=shift.template_id, title=shift.title,
            date=shift.date, start_time=shift.start_time, end_time=shift.end_time,
            location=shift.location, notes=shift.notes, required_count=1,
            status="assigned", assigned_to=user_id,
        )
        db.add(target)
    log_action(
        db, org_id=current_user.organization_id, user=current_user,
        action="assign", entity_type="shift", entity_id=shift.id,
        description=f"{current_user.full_name} added someone to '{shift.title}' on {shift.date}",
    )
    db.commit()
    db.refresh(target)
    return _enrich_shift(target)


@router.post("/{shift_id}/open-for-pickup")
def open_shift_for_pickup(
    shift_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Worker or manager marks a shift as available for pickup."""
    shift = db.query(Shift).filter(
        Shift.id == shift_id,
        Shift.organization_id == current_user.organization_id,
    ).first()
    if not shift:
        raise HTTPException(status_code=404, detail="Shift not found")

    # Verify worker owns this shift or caller is a manager
    if current_user.role == "worker" and shift.assigned_to != current_user.id:
        raise HTTPException(status_code=403, detail="Not your shift")

    shift.original_worker_id = shift.assigned_to
    shift.assigned_to = None
    shift.status = "open"
    shift.is_open_for_pickup = True
    log_action(
        db, org_id=current_user.organization_id, user=current_user,
        action="release", entity_type="shift", entity_id=shift_id,
        description=f"{current_user.full_name} opened shift '{shift.title}' for pickup",
    )
    db.commit()
    db.refresh(shift)

    # Push notification to all org workers about the open shift
    send_push_to_org(
        db,
        org_id=current_user.organization_id,
        title="Shift Available for Pickup",
        body=f"{shift.title} on {shift.date} is now available",
        data={"type": "shift_open", "shift_id": shift_id},
        exclude_user_id=current_user.id,
    )

    return _enrich_shift(shift)


@router.post("/{shift_id}/sick-call")
def sick_call(
    shift_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Manager marks an assigned shift as a last-minute sick call.
    Unassigns the worker, flags as urgent + open for pickup, and notifies all org workers."""
    if current_user.role not in ("owner", "admin", "manager"):
        raise HTTPException(status_code=403, detail="Managers only")

    from datetime import datetime as _dt
    shift = db.query(Shift).filter(
        Shift.id == shift_id,
        Shift.organization_id == current_user.organization_id,
    ).first()
    if not shift:
        raise HTTPException(status_code=404, detail="Shift not found")

    sick_worker_name = shift.assigned_worker.full_name if shift.assigned_worker else "Worker"
    shift.original_worker_id = shift.assigned_to
    shift.assigned_to = None
    shift.status = "open"
    shift.is_open_for_pickup = True
    shift.is_urgent = True
    shift.call_out_reason = "sick"
    shift.called_out_at = utcnow()

    log_action(
        db, org_id=current_user.organization_id, user=current_user,
        action="sick_call", entity_type="shift", entity_id=shift_id,
        description=f"{sick_worker_name} called in sick for '{shift.title}' on {shift.date}",
    )
    db.commit()
    db.refresh(shift)

    send_push_to_org(
        db,
        org_id=current_user.organization_id,
        title="🚨 Urgent: Shift Needs Coverage",
        body=f"{shift.title} on {shift.date} ({shift.start_time.strftime('%H:%M')}–{shift.end_time.strftime('%H:%M')}) — sick call, can you cover?",
        data={"type": "sick_call", "shift_id": shift_id},
    )

    return _enrich_shift(shift)


@router.post("/{shift_id}/claim")
def claim_shift(
    shift_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Worker claims an open shift."""
    shift = db.query(Shift).filter(
        Shift.id == shift_id,
        Shift.organization_id == current_user.organization_id,
        Shift.is_open_for_pickup == True,
        Shift.status == "open",
    ).first()
    if not shift:
        raise HTTPException(status_code=404, detail="Shift not available")

    # Check worker type match — legacy column OR join table
    from app.models.user_worker_type import UserWorkerType
    user_wt_ids = (
        db.query(UserWorkerType.worker_type_id)
        .filter(UserWorkerType.user_id == current_user.id)
        .all()
    )
    user_wt_id_set = {r[0] for r in user_wt_ids}
    if current_user.worker_type_id:
        user_wt_id_set.add(current_user.worker_type_id)
    if shift.worker_type_id not in user_wt_id_set:
        raise HTTPException(status_code=400, detail="Worker type mismatch")
    from app.services.swap_eligibility import why_not
    reason = why_not(db, shift, current_user, voluntary=True)
    if reason:
        raise HTTPException(status_code=400, detail=f"You can't take this shift: {reason}")

    shift.assigned_to = current_user.id
    shift.status = "assigned"
    shift.is_open_for_pickup = False
    log_action(
        db, org_id=current_user.organization_id, user=current_user,
        action="claim", entity_type="shift", entity_id=shift_id,
        description=f"{current_user.full_name} claimed shift '{shift.title}' on {shift.date}",
    )
    db.commit()
    db.refresh(shift)
    return _enrich_shift(shift)


@router.put("/{shift_id}/handover")
def submit_handover_notes(
    shift_id: str,
    notes: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    shift = db.query(Shift).filter(
        Shift.id == shift_id,
        Shift.assigned_to == current_user.id,
    ).first()
    if not shift:
        raise HTTPException(status_code=404, detail="Shift not found or not assigned to you")
    shift.handover_notes = notes
    db.commit()
    return {"detail": "Handover notes saved"}


@router.post("/{shift_id}/call-out")
def call_out_sick(
    shift_id: str,
    reason: str = Query("Sick", description="Reason for calling out"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Worker calls out of an assigned shift (sick, emergency, etc.).

    - Opens the shift for pickup by other eligible workers
    - Notifies managers immediately
    - Sends push to eligible coworkers about the available shift
    """
    from app.services.notification_service import create_notification

    shift = db.query(Shift).filter(
        Shift.id == shift_id,
        Shift.organization_id == current_user.organization_id,
        Shift.status == "assigned",
    ).first()
    if not shift:
        raise HTTPException(status_code=404, detail="Shift not found")

    # Workers can only call out of their own shifts
    if current_user.role == "worker" and shift.assigned_to != current_user.id:
        raise HTTPException(status_code=403, detail="Not your shift")

    # Record call-out details
    shift.original_worker_id = shift.assigned_to
    shift.call_out_reason = reason
    shift.called_out_at = utcnow()

    # Open for pickup
    shift.assigned_to = None
    shift.status = "open"
    shift.is_open_for_pickup = True

    log_action(
        db, org_id=current_user.organization_id, user=current_user,
        action="call_out", entity_type="shift", entity_id=shift_id,
        description=f"{current_user.full_name} called out of '{shift.title}' on {shift.date} — {reason}",
    )
    db.commit()
    db.refresh(shift)

    # Notify all managers in org
    managers = db.query(User).filter(
        User.organization_id == current_user.organization_id,
        User.role.in_(["manager", "owner"]),
        User.is_active == True,
    ).all()
    for mgr in managers:
        create_notification(
            db, mgr.id,
            title="Sick Call-Out",
            message=f"{current_user.full_name} called out of '{shift.title}' on {shift.date}. Reason: {reason}. The shift is now open for pickup.",
            notif_type="shift_cancelled",
            meta={"shift_id": shift_id, "call_out": True},
        )
        send_push_to_user(
            db, mgr.id,
            title="⚠️ Sick Call-Out",
            body=f"{current_user.full_name} can't work '{shift.title}' on {shift.date}",
            data={"type": "call_out", "shift_id": shift_id},
        )

    # Push all org workers about the open shift
    send_push_to_org(
        db,
        org_id=current_user.organization_id,
        title="Shift Needs Coverage",
        body=f"'{shift.title}' on {shift.date} needs coverage — someone called out",
        data={"type": "shift_open", "shift_id": shift_id},
        exclude_user_id=current_user.id,
    )

    db.commit()
    return _enrich_shift(shift)


@router.get("/call-outs")
def list_call_outs(
    days: int = Query(7, ge=1, le=90),
    current_user: User = Depends(require_manager),
    db: Session = Depends(get_db),
):
    """List recent call-outs for the manager's organization."""
    cutoff = utcnow() - timedelta(days=days)
    shifts = (
        db.query(Shift)
        .filter(
            Shift.organization_id == current_user.organization_id,
            Shift.called_out_at != None,
            Shift.called_out_at >= cutoff,
        )
        .order_by(Shift.called_out_at.desc())
        .all()
    )
    results = []
    # Look up original worker names in bulk
    orig_ids = {s.original_worker_id for s in shifts if s.original_worker_id}
    orig_users = {u.id: u for u in db.query(User).filter(User.id.in_(orig_ids)).all()} if orig_ids else {}

    for s in shifts:
        d = _enrich_shift(s)
        orig = orig_users.get(s.original_worker_id)
        d["original_worker_name"] = orig.full_name if orig else None
        results.append(d)
    return results


@router.post("/propagate-week")
def propagate_week(
    week_start: date = Query(..., description="Monday of the target week"),
    current_user: User = Depends(require_manager),
    db: Session = Depends(get_db),
):
    """Auto-propagate shifts from the most recent week into a future empty week.

    Returns without creating anything if the target week already has shifts.
    Copies shift structure (title, times, worker type, location) but leaves
    them unassigned so the manager can review and the algorithm can reassign.
    """
    org_id = current_user.organization_id
    week_end = week_start + timedelta(days=6)

    # Don't propagate if shifts already exist for this week
    existing = (
        db.query(func.count(Shift.id))
        .filter(
            Shift.organization_id == org_id,
            Shift.date >= week_start,
            Shift.date <= week_end,
        )
        .scalar()
    )
    if existing:
        return {
            "propagated": False,
            "shifts_created": 0,
            "reason": "Shifts already exist for this week",
        }

    # Walk backwards up to 8 weeks to find the most recent week with shifts
    source_shifts = []
    source_week_start = None
    for offset in range(1, 9):
        candidate_start = week_start - timedelta(weeks=offset)
        candidate_end = candidate_start + timedelta(days=6)
        source_shifts = (
            db.query(Shift)
            .filter(
                Shift.organization_id == org_id,
                Shift.date >= candidate_start,
                Shift.date <= candidate_end,
                Shift.status != "cancelled",
            )
            .all()
        )
        if source_shifts:
            source_week_start = candidate_start
            break

    if not source_shifts:
        return {
            "propagated": False,
            "shifts_created": 0,
            "reason": "No recent shifts found to propagate",
        }

    # Copy each shift with dates offset to the target week
    created = 0
    for s in source_shifts:
        day_offset = (s.date - source_week_start).days
        new_date = week_start + timedelta(days=day_offset)
        new_shift = Shift(
            organization_id=org_id,
            worker_type_id=s.worker_type_id,
            template_id=s.template_id,
            title=s.title,
            date=new_date,
            start_time=s.start_time,
            end_time=s.end_time,
            location=s.location,
            notes=s.notes,
            status="open",
        )
        db.add(new_shift)
        created += 1

    log_action(
        db, org_id=org_id, user=current_user,
        action="propagate", entity_type="shift", entity_id=None,
        description=f"{current_user.full_name} auto-propagated {created} shifts from week of {source_week_start} to {week_start}",
        details={"source_week": str(source_week_start), "target_week": str(week_start), "count": created},
    )
    db.commit()

    return {
        "propagated": True,
        "shifts_created": created,
        "source_week": str(source_week_start),
    }


