"""
Who can take a shift that's being given away (idea 5).

Uses the same checks as the auto-scheduler, against everything already
scheduled that week, so:
  * only people who could actually work it get notified
  * a bid / claim that would break a rule is refused with a clear reason
  * swaps can be auto-approved when every check passes
"""

from __future__ import annotations

from datetime import datetime, timedelta
from typing import List, Optional, Tuple

from sqlalchemy.orm import Session

from app.models.shift import Shift
from app.models.user import User
from app.services import labour_rules as lr
from app.services.scheduling import Context, State, build_context, check_eligibility


def _week_start(shift: Shift):
    return shift.date - timedelta(days=shift.date.weekday())


def _context_and_state(db: Session, shift: Shift) -> Tuple[Context, State]:
    week_start = _week_start(shift)
    ctx = build_context(db, shift.organization_id, week_start, {"allow_same_day_double": False})
    state = State()
    for s in db.query(Shift).filter(
        Shift.organization_id == shift.organization_id,
        Shift.date >= week_start,
        Shift.date <= week_start + timedelta(days=6),
        Shift.assigned_to.isnot(None),
        Shift.status.in_(["assigned", "completed"]),
        Shift.id != shift.id,
    ):
        state.add(s, s.assigned_to)
    return ctx, state


def why_not(db: Session, shift: Shift, worker: User, voluntary: bool = True,
            _cache: Optional[Tuple[Context, State]] = None) -> Optional[str]:
    """None if *worker* can take *shift*, else the reason.

    voluntary=True (worker is choosing to pick it up): their usual
    availability isn't enforced — only role, conflicts, hours and labour rules.
    """
    if worker.id in (shift.assigned_to, shift.original_worker_id):
        return "it's your own shift"
    ctx, state = _cache or _context_and_state(db, shift)
    if worker.id not in ctx.workers:
        return "isn't active on the schedule"
    return check_eligibility(ctx.workers[worker.id], shift, ctx, state, check_availability=not voluntary)


def eligible_takers(db: Session, shift: Shift) -> List[User]:
    """Teammates who have the role, are available then, and wouldn't break any rule."""
    cache = _context_and_state(db, shift)
    ctx, _ = cache
    out = []
    for w in ctx.workers.values():
        if w.role not in ("worker", "manager"):
            continue
        if why_not(db, shift, w, voluntary=False, _cache=cache) is None:
            out.append(w)
    return sorted(out, key=lambda w: (w.first_name, w.last_name))


def auto_approve_blocker(db: Session, shift: Shift, taker: User, swap_rules: dict) -> Optional[str]:
    """None if the swap can be approved automatically, else why a manager must look."""
    if not swap_rules.get("auto_approve"):
        return "auto-approve is off"
    cache = _context_and_state(db, shift)
    reason = why_not(db, shift, taker, voluntary=True, _cache=cache)
    if reason:
        return reason
    ctx, state = cache
    notice = float(swap_rules.get("auto_approve_min_hours_notice") or 0)
    start, _ = lr.shift_bounds(shift.date, shift.start_time, shift.end_time)
    if notice and start - datetime.now() < timedelta(hours=notice):
        return f"starts in less than {notice:g} hours"
    if swap_rules.get("auto_approve_no_overtime", True):
        ot_line = float(ctx.rules.get("overtime_threshold_hours") or 44)
        if state.hours.get(taker.id, 0.0) + lr.shift_hours(shift) > ot_line:
            return "would put them into overtime"
    return None
