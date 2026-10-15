"""Manager · Today: the things Shiftkiq couldn't decide alone, each with a suggested fix.

Suggestions use the same eligibility check as the scheduler (services/scheduling.py), so
"Dev Rao can cover it with no overtime" is computed, not invented.
"""

from collections import Counter
from datetime import date, datetime, timedelta
from typing import Any, Dict, List, Optional, Tuple

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.dependencies import require_manager
from app.models import Organization, Shift, ShiftSwapRequest, TimeOffRequest, User, WorkerType
from app.routers.scheduling_settings import get_swap_rules
from app.services import labour_rules as lr
from app.services.audit_service import log_action
from app.services.notification_service import create_notification
from app.services.phrasing import date_span, first_name, short_day, time_range
from app.services.scheduling import Context, State, build_context, check_eligibility
from app.services.swap_eligibility import auto_approve_blocker, eligible_takers, why_not

router = APIRouter()

MAX_OPEN_ITEMS = 5


def _monday(d: date) -> date:
    return d - timedelta(days=d.weekday())


def _week_state(db: Session, org_id: str, week_start: date, exclude_shift_ids=()) -> Tuple[Context, State]:
    ctx = build_context(db, org_id, week_start, {"allow_same_day_double": False})
    state = State()
    for s in db.query(Shift).filter(
        Shift.organization_id == org_id,
        Shift.date >= week_start,
        Shift.date <= week_start + timedelta(days=6),
        Shift.assigned_to.isnot(None),
        Shift.status.in_(["assigned", "completed"]),
    ):
        if s.id not in exclude_shift_ids:
            state.add(s, s.assigned_to)
    return ctx, state


def _best_cover(shift: Shift, ctx: Context, state: State, exclude: set) -> Tuple[Optional[User], Counter, bool]:
    """Who should take *shift*: eligible, preferring no overtime, then the fewest hours this week.

    Returns (worker or None, Counter of reasons others can't, whether the pick stays under overtime).
    """
    ot_line = float(ctx.rules.get("overtime_threshold_hours") or 44)
    hrs = lr.shift_hours(shift)
    reasons: Counter = Counter()
    options = []
    for w in ctx.workers.values():
        if w.id in exclude or shift.worker_type_id not in ctx.worker_types.get(w.id, set()):
            continue
        why = check_eligibility(w, shift, ctx, state)
        if why:
            reasons[why] += 1
            continue
        after = state.hours.get(w.id, 0.0) + hrs
        options.append((after > ot_line, state.hours.get(w.id, 0.0), w.first_name, w))
    if not options:
        return None, reasons, False
    options.sort(key=lambda o: o[:3])
    over, _, _, best = options[0]
    return best, reasons, not over


_PLURAL = (("has ", "have "), ("doesn't ", "don't "), ("is ", "are "), ("isn't ", "aren't "), ("would go over their", "would go over their"))


def _agree(n: int, why: str) -> str:
    """'2 already have a shift that day' (the scheduler's reasons are written for one person)."""
    if n == 1:
        return why
    for one, many in _PLURAL:
        for prefix in ("", "already "):
            if why.startswith(prefix + one):
                return prefix + many + why[len(prefix + one):]
    return why


def _reasons_text(reasons: Counter) -> str:
    return "; ".join(f"{n} {_agree(n, why)}" for why, n in reasons.most_common(3))


def _shift_line(shift: Shift, role: str) -> str:
    return f"{short_day(shift.date)} · {role} {time_range(shift.start_time, shift.end_time)}"


# ── GET /decisions ───────────────────────────────────────────────────────────


@router.get("/decisions")
def decisions(
    week_start: Optional[date] = Query(None),
    current_user: User = Depends(require_manager),
    db: Session = Depends(get_db),
):
    """Time off, open shifts and swaps waiting for a manager, each with Shiftkiq's suggested fix.

    Item: {id, kind, title, body, person?, when, suggestion: {label, action, payload} | null, alternatives: [...]}
    """
    org_id = current_user.organization_id
    week = _monday(week_start or date.today())
    today = date.today()
    roles = {wt.id: wt.name for wt in db.query(WorkerType).filter(WorkerType.organization_id == org_id)}
    org = db.query(Organization).filter(Organization.id == org_id).first()
    swap_rules = get_swap_rules(org.settings if org else None)
    items: List[Dict[str, Any]] = []

    # 1. Time off requests: who covers the shifts the person would miss.
    pending = (
        db.query(TimeOffRequest).join(User, User.id == TimeOffRequest.worker_id)
        .filter(User.organization_id == org_id, TimeOffRequest.status == "pending")
        .order_by(TimeOffRequest.start_date).all()
    )
    for req in pending:
        worker = req.worker
        name = worker.full_name if worker else "Someone"
        affected = (
            db.query(Shift).filter(
                Shift.organization_id == org_id, Shift.assigned_to == req.worker_id,
                Shift.date >= req.start_date, Shift.date <= req.end_date, Shift.status == "assigned",
            ).order_by(Shift.date, Shift.start_time).all()
        )
        title = f"{name} asks for {date_span(req.start_date, req.end_date)} off"
        reassign, uncovered, covers = [], [], []
        if affected:
            ctx, state = _week_state(db, org_id, _monday(affected[0].date), exclude_shift_ids={s.id for s in affected})
            for s in affected:
                if _monday(s.date) != ctx.week_start:  # spans into another week
                    ctx, state = _week_state(db, org_id, _monday(s.date), exclude_shift_ids={x.id for x in affected})
                # The requester is off, so they can't cover their own shifts.
                ctx.time_off.setdefault(req.worker_id, set()).add(s.date)
                cover, reasons, no_ot = _best_cover(s, ctx, state, exclude={req.worker_id})
                if cover:
                    state.add(s, cover.id)
                    reassign.append({"shift_id": s.id, "worker_id": cover.id})
                    covers.append((s, cover, no_ot))
                else:
                    uncovered.append((s, reasons))

        if not affected:
            body = "No shifts are affected."
            suggestion = {"label": "Approve", "action": "approve_time_off", "payload": {"request_id": req.id}}
            alternatives = [{"label": "Decline", "action": "deny_time_off", "payload": {"request_id": req.id}}]
        else:
            first = affected[0]
            role = roles.get(first.worker_type_id, "")
            lead = (f"{short_day(first.date)} · {first_name(worker)}'s {role} shift {time_range(first.start_time, first.end_time)}."
                    if len(affected) == 1 else f"{len(affected)} of {first_name(worker)}'s shifts are affected.")
            parts = [lead]
            if covers and not uncovered and len(covers) == 1:
                _, c, no_ot = covers[0]
                parts.append(f"{c.full_name} can cover it{' with no overtime' if no_ot else ''}, and every rule still passes.")
            else:
                for s, c, _ in covers:
                    parts.append(f"{c.full_name} can cover {short_day(s.date)}.")
                for s, reasons in uncovered:
                    where = "it" if len(affected) == 1 else short_day(s.date)
                    parts.append(f"Nobody else can cover {where}: {_reasons_text(reasons) or 'no one else has the role'}.")
            body = " ".join(parts)
            if covers:
                label = (f"Approve and give shift to {first_name(covers[0][1])}" if len(affected) == 1
                         else f"Approve and reassign {len(covers)} shift{'s' if len(covers) != 1 else ''}")
                suggestion = {"label": label, "action": "approve_time_off", "payload": {"request_id": req.id, "reassign": reassign}}
                alternatives = [
                    {"label": "Approve, leave shift open" if len(affected) == 1 else "Approve, leave shifts open",
                     "action": "approve_time_off", "payload": {"request_id": req.id}},
                    {"label": "Decline", "action": "deny_time_off", "payload": {"request_id": req.id}},
                ]
            else:
                suggestion = {"label": "Approve, leave shift open" if len(affected) == 1 else "Approve, leave shifts open",
                              "action": "approve_time_off", "payload": {"request_id": req.id}}
                alternatives = [{"label": "Decline", "action": "deny_time_off", "payload": {"request_id": req.id}}]
        items.append({
            "id": f"time_off:{req.id}", "kind": "time_off", "title": title, "body": body,
            "person": name, "when": str(req.start_date), "suggestion": suggestion, "alternatives": alternatives,
        })

    # 2. Open shifts this week (from today on): the best person to offer it to.
    open_shifts = (
        db.query(Shift).filter(
            Shift.organization_id == org_id, Shift.status == "open", Shift.assigned_to.is_(None),
            Shift.date >= max(week, today), Shift.date <= week + timedelta(days=6),
        ).order_by(Shift.date, Shift.start_time).all()
    )
    if open_shifts:
        ctx, state = _week_state(db, org_id, week)
        for s in open_shifts[:MAX_OPEN_ITEMS]:
            role = roles.get(s.worker_type_id, "Shift")
            cover, reasons, no_ot = _best_cover(s, ctx, state, exclude=set())
            title = f"{short_day(s.date)} {time_range(s.start_time, s.end_time)} {role} is still open"
            post = {"label": "Post to everyone eligible", "action": "post_open_shift", "payload": {"shift_id": s.id}}
            if cover:
                others = f"{sum(reasons.values())} other {role} staff can't: {_reasons_text(reasons)}. " if reasons else ""
                body = f"{others}{cover.full_name} is free then{', with no overtime' if no_ot else ''}."
                suggestion = {"label": f"Offer to {first_name(cover)}", "action": "assign_shift",
                              "payload": {"shift_id": s.id, "worker_id": cover.id}}
                alternatives = [post] if not s.is_open_for_pickup else []
            else:
                qualified = sum(1 for w in ctx.workers.values() if s.worker_type_id in ctx.worker_types.get(w.id, set()))
                body = (f"All {qualified} {role} staff are unavailable: {_reasons_text(reasons)}." if qualified
                        else f"No one on the team has the {role} role.")
                if s.is_open_for_pickup:
                    body += " It's posted for pickup."
                suggestion = None if s.is_open_for_pickup else post
                alternatives = []
            items.append({
                "id": f"open:{s.id}", "kind": "open_shift", "title": title, "body": body, "person": None,
                "when": str(s.date), "suggestion": suggestion, "alternatives": alternatives,
            })

    # 3. Swaps waiting for approval: why it needs a manager.
    swaps = (
        db.query(ShiftSwapRequest).join(User, User.id == ShiftSwapRequest.requester_id)
        .filter(User.organization_id == org_id, ShiftSwapRequest.status == "pending_approval")
        .order_by(ShiftSwapRequest.created_at).all()
    )
    for sw in swaps:
        shift, taker = sw.shift, (sw.responder or sw.target_worker)
        if not shift:
            continue
        requester = sw.requester.full_name if sw.requester else "Someone"
        role = roles.get(shift.worker_type_id, "")
        title = f"{requester} wants to swap with {taker.full_name}" if taker else f"{requester} wants to give away a shift"
        blocker = auto_approve_blocker(db, shift, taker, swap_rules) if taker else "nobody has taken it yet"
        rule_problem = blocker and blocker not in ("auto-approve is off",) and not blocker.startswith("starts in less than")
        if not blocker:
            why = "Every rule passes."
        elif rule_problem:
            why = f"{first_name(taker) if taker else 'The taker'} {blocker}."
        else:
            reason = "auto-approve is off" if blocker == "auto-approve is off" else f"the shift {blocker}"
            why = f"Every rule passes. It needs you only because {reason}."
        items.append({
            "id": f"swap:{sw.id}", "kind": "swap", "title": title,
            "body": f"{_shift_line(shift, role)}. {why}", "person": requester, "when": str(shift.date),
            "suggestion": {"label": "Approve swap", "action": "approve_swap", "payload": {"swap_id": sw.id}},
            "alternatives": [{"label": "Decline", "action": "deny_swap", "payload": {"swap_id": sw.id}}],
        })

    counts = {
        "time_off": len(pending),
        "open_shift": len(open_shifts),
        "swap": sum(1 for i in items if i["kind"] == "swap"),
    }
    return {"week_start": str(week), "items": items, "counts": counts, "total": counts["time_off"] + counts["open_shift"] + counts["swap"]}


# ── Actions ──────────────────────────────────────────────────────────────────


class Reassign(BaseModel):
    shift_id: str
    worker_id: str


class TimeOffDecision(BaseModel):
    approve: bool
    # Approving: shifts listed here go to that person; the rest of the person's shifts are left open.
    reassign: List[Reassign] = []


@router.post("/decisions/time-off/{req_id}")
def decide_time_off(
    req_id: str,
    payload: TimeOffDecision,
    current_user: User = Depends(require_manager),
    db: Session = Depends(get_db),
):
    org_id = current_user.organization_id
    req = (
        db.query(TimeOffRequest).join(User, User.id == TimeOffRequest.worker_id)
        .filter(TimeOffRequest.id == req_id, User.organization_id == org_id).first()
    )
    if not req:
        raise HTTPException(status_code=404, detail="Request not found")
    if req.status != "pending":
        raise HTTPException(status_code=409, detail="This request was already reviewed")

    worker_name = req.worker.full_name if req.worker else "Someone"
    req.status = "approved" if payload.approve else "denied"
    req.reviewed_by = current_user.id
    req.reviewed_at = datetime.utcnow()
    reassigned, opened = 0, 0
    if payload.approve:
        wanted = {r.shift_id: r.worker_id for r in payload.reassign}
        affected = db.query(Shift).filter(
            Shift.organization_id == org_id, Shift.assigned_to == req.worker_id,
            Shift.date >= req.start_date, Shift.date <= req.end_date, Shift.status == "assigned",
        ).all()
        for s in affected:
            s.original_worker_id = req.worker_id
            s.assigned_to, s.status = None, "open"
            new_id = wanted.get(s.id)
            if new_id:
                taker = db.query(User).filter(User.id == new_id, User.organization_id == org_id).first()
                reason = why_not(db, s, taker, voluntary=False) if taker else "isn't on this team"
                if reason:
                    db.rollback()
                    raise HTTPException(status_code=409, detail=f"{taker.full_name if taker else 'That person'} can't take the {short_day(s.date)} shift any more: {reason}.")
                s.assigned_to, s.status = taker.id, "assigned"
                reassigned += 1
                create_notification(db, user_id=taker.id, title="You picked up a shift",
                                    message=f"{s.title} on {short_day(s.date)}, {time_range(s.start_time, s.end_time)}.",
                                    notif_type="shift_assigned", meta={"shift_id": s.id})
            else:
                s.is_open_for_pickup = True
                opened += 1
    create_notification(
        db, user_id=req.worker_id,
        title=f"Time off {'approved' if payload.approve else 'declined'}",
        message=f"{date_span(req.start_date, req.end_date)}.", notif_type="time_off_status",
        meta={"request_id": req.id},
    )
    extra = f" ({reassigned} shift(s) reassigned, {opened} left open)" if payload.approve and (reassigned or opened) else ""
    log_action(
        db, org_id=org_id, user=current_user, action=req.status, entity_type="time_off", entity_id=req.id,
        description=f"{current_user.full_name} {req.status} time-off request from {worker_name}{extra}",
    )
    db.commit()
    return {"status": req.status, "reassigned": reassigned, "left_open": opened}


class AssignIn(BaseModel):
    worker_id: str


def _open_shift(db: Session, org_id: str, shift_id: str) -> Shift:
    s = db.query(Shift).filter(Shift.id == shift_id, Shift.organization_id == org_id).first()
    if not s:
        raise HTTPException(status_code=404, detail="Shift not found")
    if s.assigned_to:
        raise HTTPException(status_code=409, detail="Someone already took this shift")
    return s


@router.post("/decisions/open-shift/{shift_id}/assign")
def offer_open_shift(
    shift_id: str,
    payload: AssignIn,
    current_user: User = Depends(require_manager),
    db: Session = Depends(get_db),
):
    """Give an open shift to the suggested person, re-checking every rule first."""
    s = _open_shift(db, current_user.organization_id, shift_id)
    taker = db.query(User).filter(User.id == payload.worker_id, User.organization_id == current_user.organization_id).first()
    if not taker:
        raise HTTPException(status_code=404, detail="Person not found")
    reason = why_not(db, s, taker, voluntary=False)
    if reason:
        raise HTTPException(status_code=409, detail=f"{taker.full_name} can't take it any more: {reason}.")
    s.assigned_to, s.status, s.is_open_for_pickup = taker.id, "assigned", False
    create_notification(db, user_id=taker.id, title="You've been given a shift",
                        message=f"{s.title} on {short_day(s.date)}, {time_range(s.start_time, s.end_time)}.",
                        notif_type="shift_assigned", meta={"shift_id": s.id})
    log_action(db, org_id=current_user.organization_id, user=current_user, action="assign", entity_type="shift",
               entity_id=s.id, description=f"{current_user.full_name} gave the open {s.title} shift on {s.date} to {taker.full_name}")
    db.commit()
    return {"shift_id": s.id, "assigned_to": taker.id}


@router.post("/decisions/open-shift/{shift_id}/post")
def post_open_shift(
    shift_id: str,
    current_user: User = Depends(require_manager),
    db: Session = Depends(get_db),
):
    """Post an open shift for pickup and tell only the people who could actually take it."""
    s = _open_shift(db, current_user.organization_id, shift_id)
    s.is_open_for_pickup = True
    takers = eligible_takers(db, s)
    for w in takers:
        create_notification(db, user_id=w.id, title="Shift up for grabs",
                            message=f"{s.title} on {short_day(s.date)}, {time_range(s.start_time, s.end_time)}.",
                            notif_type="open_shift", meta={"shift_id": s.id})
    log_action(db, org_id=current_user.organization_id, user=current_user, action="post", entity_type="shift",
               entity_id=s.id, description=f"{current_user.full_name} posted the open {s.title} shift on {s.date} to {len(takers)} eligible people")
    db.commit()
    return {"shift_id": s.id, "notified": len(takers)}
