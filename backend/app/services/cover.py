"""Who can cover a shift, and why others can't, using the scheduler's own eligibility check.

Shared by Manager · Today (routers/manager.py) and the schedule's open-spot reasons (GET /shifts/open/reasons).
"""

from collections import Counter
from datetime import date, timedelta
from typing import Iterable, Optional, Tuple

from sqlalchemy.orm import Session

from app.models import Shift, User
from app.services import labour_rules as lr
from app.services.scheduling import Context, State, build_context, check_eligibility


def monday(d: date) -> date:
    return d - timedelta(days=d.weekday())


def week_state(db: Session, org_id: str, week_start: date, exclude_shift_ids: Iterable[str] = ()) -> Tuple[Context, State]:
    """Scheduler context for the week plus everything already assigned (minus excluded shifts)."""
    excluded = set(exclude_shift_ids)
    ctx = build_context(db, org_id, week_start, {"allow_same_day_double": False})
    state = State()
    for s in db.query(Shift).filter(
        Shift.organization_id == org_id,
        Shift.date >= week_start,
        Shift.date <= week_start + timedelta(days=6),
        Shift.assigned_to.isnot(None),
        Shift.status.in_(["assigned", "completed"]),
    ):
        if s.id not in excluded:
            state.add(s, s.assigned_to)
    return ctx, state


def best_cover(shift: Shift, ctx: Context, state: State, exclude: set) -> Tuple[Optional[User], Counter, bool]:
    """Who should take *shift*: eligible, preferring no overtime, then the fewest hours this week.

    Returns (worker or None, Counter of reasons the others can't, whether the pick stays under overtime).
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


def qualified_count(shift: Shift, ctx: Context) -> int:
    return sum(1 for w in ctx.workers.values() if shift.worker_type_id in ctx.worker_types.get(w.id, set()))


_PLURAL = (("has ", "have "), ("doesn't ", "don't "), ("is ", "are "), ("isn't ", "aren't "))


def agree(n: int, why: str) -> str:
    """'2 already have a shift that day' (the scheduler's reasons are written for one person)."""
    if n == 1:
        return why
    for one, many in _PLURAL:
        for prefix in ("", "already "):
            if why.startswith(prefix + one):
                return prefix + many + why[len(prefix + one):]
    return why


def reasons_text(reasons: Counter) -> str:
    return "; ".join(f"{n} {agree(n, why)}" for why, n in reasons.most_common(3))


def unfilled_sentence(role: str, qualified: int, reasons: Counter) -> str:
    if not qualified:
        return f"No one on the team has the {role} role."
    return f"All {qualified} {role} staff are unavailable: {reasons_text(reasons)}."
