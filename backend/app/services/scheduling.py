"""
Shiftkiq Scheduling Algorithm Engine
======================================
Supported algorithms:
  balanced_hours  – "Fair hours": spread hours evenly across the team (default)
  min_cost        – "Lowest cost": cheapest eligible worker first
  seniority       – "Seniority first": earliest hire date gets first pick
  fairness        – "Fair weekends": spread weekend shifts evenly, then hours
  basic           – "Quick fill": first eligible worker (kept for compatibility)

Every algorithm uses the same eligibility check (`check_eligibility`), which
covers role, availability, time off, max hours, double-booking and the
Ontario labour rules in `labour_rules.py`. Shifts passed in `locked` keep
their current worker and count toward that worker's hours.
"""

from __future__ import annotations

import heapq
from collections import Counter
from dataclasses import dataclass, field
from datetime import date, timedelta
from typing import Any, Dict, List, Optional, Set

from sqlalchemy.orm import Session

from app.models.organization import Organization
from app.models.shift import Shift
from app.models.time_off import TimeOffRequest
from app.models.user import User
from app.models.user_worker_type import UserWorkerType
from app.models.worker_type import WorkerType
from app.services import labour_rules as lr
from app.services.availability_resolver import AvailabilityResolver

DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
WEEKEND_DAYS = {5, 6}  # Saturday, Sunday

ALGORITHM_LABELS = {
    "balanced_hours": ("Fair hours", "Spreads hours evenly so nobody gets too many or too few."),
    "min_cost": ("Lowest cost", "Uses the lowest-paid qualified person first to keep labour cost down."),
    "seniority": ("Seniority first", "Longest-serving staff get first pick of shifts."),
    "fairness": ("Fair weekends", "Shares weekend shifts evenly, then balances hours."),
    "basic": ("Quick fill", "Fills each shift with the first qualified person available."),
}
DEFAULT_ALGORITHM = "balanced_hours"


def _shift_hours(shift) -> float:
    return lr.shift_hours(shift)


# ─────────────────────────────────────────────────────────────────────────────
# Context & state
# ─────────────────────────────────────────────────────────────────────────────


@dataclass
class Context:
    week_start: date
    workers: Dict[str, User]
    worker_types: Dict[str, Set[str]]          # worker_id -> {worker_type_id}
    resolver: AvailabilityResolver
    time_off: Dict[str, Set[date]]
    rules: Dict
    params: Dict
    flexible_template_ids: Set[str] = field(default_factory=set)
    outside_blocks: Dict[str, List[lr.Block]] = field(default_factory=dict)  # shifts just outside the week


@dataclass
class State:
    assignments: Dict[str, List[str]] = field(default_factory=dict)   # shift_id -> [worker_id]
    hours: Dict[str, float] = field(default_factory=dict)             # worker_id -> hours this week
    blocks: Dict[str, List[lr.Block]] = field(default_factory=dict)   # worker_id -> worked blocks
    shift_of_block: Dict[str, object] = field(default_factory=dict)   # shift_id -> Shift
    cost: float = 0.0

    def add(self, shift, worker_id: str):
        self.assignments.setdefault(shift.id, []).append(worker_id)
        self.hours[worker_id] = self.hours.get(worker_id, 0.0) + _shift_hours(shift)
        self.blocks.setdefault(worker_id, []).append(lr.block_for(shift))
        self.shift_of_block[shift.id] = shift

    def remove(self, shift, worker_id: str):
        wids = self.assignments.get(shift.id, [])
        if worker_id in wids:
            wids.remove(worker_id)
            self.hours[worker_id] = max(0.0, self.hours.get(worker_id, 0.0) - _shift_hours(shift))
            self.blocks[worker_id] = [b for b in self.blocks.get(worker_id, []) if b.shift_id != shift.id]


def check_eligibility(
    worker: User, shift, ctx: Context, state: State, check_availability: bool = True
) -> Optional[str]:
    """Return None if *worker* can take *shift*, else a short plain-English reason.

    check_availability=False is used when a worker volunteers for a shift
    (their usual availability shouldn't stop them picking up extra work).
    """
    if shift.worker_type_id not in ctx.worker_types.get(worker.id, set()):
        return "doesn't have this role"

    if worker.id in (state.assignments.get(shift.id) or []):
        return "already on this shift"

    if shift.date in ctx.time_off.get(worker.id, set()):
        return "has approved time off"

    if check_availability and not ctx.resolver.can_work(worker.id, shift.date, shift.start_time, shift.end_time):
        return "not available then"

    new = lr.block_for(shift)
    mine = state.blocks.get(worker.id, [])

    # Double-booking: overlapping shifts are only OK for flexible-role templates
    shift_is_flexible = shift.template_id in ctx.flexible_template_ids if shift.template_id else False
    for b in mine:
        if new.start < b.end and b.start < new.end:
            other = state.shift_of_block.get(b.shift_id)
            same_role = other is not None and other.worker_type_id == shift.worker_type_id
            if same_role or not shift_is_flexible:
                return "already working at that time"

    # Two separate shifts on the same day
    if not ctx.params.get("allow_same_day_double", False):
        for b in mine:
            if b.start.date() == new.start.date() and not (new.start < b.end and b.start < new.end):
                return "already has a shift that day"

    # Personal max hours (plus optional overtime allowance)
    cap = float(worker.max_hours_per_week or 40)
    if ctx.params.get("allow_overtime", False):
        cap += float(ctx.params.get("overtime_cap", 20) or 0)
    if state.hours.get(worker.id, 0.0) + new.hours > cap + 1e-6:
        return "would go over their max hours"

    # Labour law (rest, daily span, 48h cap, day off)
    reason = lr.hard_rule_violation(
        new, mine + ctx.outside_blocks.get(worker.id, []), ctx.rules, ctx.week_start
    )
    if reason:
        return reason

    return None


def _assignment_cost(worker: User, shift, state: State, ctx: Context) -> float:
    hrs = _shift_hours(shift)
    rate = worker.hourly_rate or 0
    if not rate:
        return 0.0
    ot_line = float(ctx.rules.get("overtime_threshold_hours") or 44)
    before = state.hours.get(worker.id, 0.0)
    regular = max(0.0, min(hrs, ot_line - before))
    ot = hrs - regular
    return regular * rate + ot * rate * (worker.overtime_multiplier or 1.5)


def _within_budget(worker, shift, state: State, ctx: Context) -> bool:
    budget = ctx.params.get("budget_limit")
    if not budget or budget <= 0:
        return True
    return state.cost + _assignment_cost(worker, shift, state, ctx) <= budget + 1e-6


def _needed(shift) -> int:
    return getattr(shift, "required_count", 1) or 1


def _try_assign(worker, shift, ctx, state) -> bool:
    if check_eligibility(worker, shift, ctx, state) is not None:
        return False
    if not _within_budget(worker, shift, state, ctx):
        return False
    state.cost += _assignment_cost(worker, shift, state, ctx)
    state.add(shift, worker.id)
    return True


# ─────────────────────────────────────────────────────────────────────────────
# Algorithms
# ─────────────────────────────────────────────────────────────────────────────


def _ordered_fill(shifts, order_key, ctx: Context, state: State):
    """For each shift, try workers of the right role in a fixed order."""
    for shift in shifts:
        candidates = [w for w in ctx.workers.values() if shift.worker_type_id in ctx.worker_types.get(w.id, set())]
        candidates.sort(key=order_key)
        for w in candidates:
            if len(state.assignments.get(shift.id, [])) >= _needed(shift):
                break
            _try_assign(w, shift, ctx, state)


def _greedy(shifts, ctx: Context, state: State):
    _ordered_fill(shifts, lambda w: (w.last_name or "", w.first_name or "", w.id), ctx, state)


def _seniority(shifts, ctx: Context, state: State):
    _ordered_fill(shifts, lambda w: (w.seniority_date or date(9999, 1, 1), w.id), ctx, state)


def _min_cost(shifts, ctx: Context, state: State):
    _ordered_fill(shifts, lambda w: (w.hourly_rate or 0, w.id), ctx, state)


def _balanced_hours(shifts, ctx: Context, state: State):
    """Always offer the shift to the qualified person with the fewest hours so far."""
    for shift in shifts:
        while len(state.assignments.get(shift.id, [])) < _needed(shift):
            candidates = [
                w for w in ctx.workers.values()
                if shift.worker_type_id in ctx.worker_types.get(w.id, set())
            ]
            candidates.sort(key=lambda w: (state.hours.get(w.id, 0.0), w.id))
            if not any(_try_assign(w, shift, ctx, state) for w in candidates):
                break


def _fairness(shifts, ctx: Context, state: State):
    """Weekend shifts first, handed to whoever has the fewest weekend shifts; then balance hours."""
    weekend = [s for s in shifts if s.date.weekday() in WEEKEND_DAYS]
    weekday = [s for s in shifts if s.date.weekday() not in WEEKEND_DAYS]
    weekend_count: Counter = Counter()
    for wid, blocks in state.blocks.items():
        weekend_count[wid] = sum(1 for b in blocks if b.start.weekday() in WEEKEND_DAYS)

    for shift in weekend:
        while len(state.assignments.get(shift.id, [])) < _needed(shift):
            candidates = [
                w for w in ctx.workers.values()
                if shift.worker_type_id in ctx.worker_types.get(w.id, set())
            ]
            candidates.sort(key=lambda w: (weekend_count[w.id], state.hours.get(w.id, 0.0), w.id))
            placed = None
            for w in candidates:
                if _try_assign(w, shift, ctx, state):
                    placed = w
                    break
            if not placed:
                break
            weekend_count[placed.id] += 1

    _balanced_hours(weekday, ctx, state)


ALGORITHMS = {
    "balanced_hours": _balanced_hours,
    "min_cost": _min_cost,
    "seniority": _seniority,
    "fairness": _fairness,
    "basic": _greedy,
}


# ─────────────────────────────────────────────────────────────────────────────
# Context loading
# ─────────────────────────────────────────────────────────────────────────────


def build_context(db: Session, org_id: str, week_start: date, params: Dict[str, Any]) -> Context:
    week_end = week_start + timedelta(days=6)
    workers = (
        db.query(User)
        .filter(User.organization_id == org_id, User.is_schedulable == True, User.is_active == True)  # noqa: E712
        .all()
    )
    worker_ids = [w.id for w in workers]

    worker_types: Dict[str, Set[str]] = {w.id: set() for w in workers}
    for a in db.query(UserWorkerType).filter(UserWorkerType.user_id.in_(worker_ids or ["__none__"])):
        worker_types.setdefault(a.user_id, set()).add(a.worker_type_id)
    for w in workers:
        if w.worker_type_id:
            worker_types[w.id].add(w.worker_type_id)

    time_off: Dict[str, Set[date]] = {w.id: set() for w in workers}
    for r in db.query(TimeOffRequest).filter(
        TimeOffRequest.worker_id.in_(worker_ids or ["__none__"]),
        TimeOffRequest.status == "approved",
        TimeOffRequest.start_date <= week_end,
        TimeOffRequest.end_date >= week_start,
    ):
        d = max(r.start_date, week_start)
        while d <= min(r.end_date, week_end):
            time_off[r.worker_id].add(d)
            d += timedelta(days=1)

    org = db.query(Organization).filter(Organization.id == org_id).first()
    rules = lr.get_rules(org.settings if org else None)

    from app.models.shift_template import ShiftTemplate
    flex = {
        row.id
        for row in db.query(ShiftTemplate.id).filter(
            ShiftTemplate.organization_id == org_id, ShiftTemplate.flexible_roles == True  # noqa: E712
        )
    }

    # Assigned shifts in the days either side of the week (for rest-between-shifts)
    outside: Dict[str, List[lr.Block]] = {}
    for s in db.query(Shift).filter(
        Shift.organization_id == org_id,
        Shift.assigned_to.isnot(None),
        Shift.status.in_(["assigned", "completed"]),
        ((Shift.date == week_start - timedelta(days=1)) | (Shift.date == week_end + timedelta(days=1))),
    ):
        outside.setdefault(s.assigned_to, []).append(lr.block_for(s))

    return Context(
        week_start=week_start,
        workers={w.id: w for w in workers},
        worker_types=worker_types,
        resolver=AvailabilityResolver(db, worker_ids, week_start, week_end),
        time_off=time_off,
        rules=rules,
        params=params,
        flexible_template_ids=flex,
        outside_blocks=outside,
    )


def explain_unfilled(shift, ctx: Context, state: State, wt_names: Dict[str, str]) -> str:
    """One plain-English sentence on why a shift couldn't be filled."""
    role = wt_names.get(shift.worker_type_id, "this role")
    qualified = [w for w in ctx.workers.values() if shift.worker_type_id in ctx.worker_types.get(w.id, set())]
    if not qualified:
        return f"No one on the team has the {role} role."
    reasons = Counter()
    for w in qualified:
        if w.id in (state.assignments.get(shift.id) or []):
            continue
        r = check_eligibility(w, shift, ctx, state)
        if r:
            reasons[r] += 1
    if not reasons:
        return "Blocked by the weekly budget limit."
    parts = [f"{n} {why}" for why, n in reasons.most_common(3)]
    return f"All {len(qualified)} {role} staff are unavailable: " + "; ".join(parts) + "."


# ─────────────────────────────────────────────────────────────────────────────
# Engine entry point
# ─────────────────────────────────────────────────────────────────────────────


def run_algorithm(
    org_id: str,
    week_start: date,
    algorithm: str,
    params: Dict[str, Any],
    db: Session,
    locked_shift_ids: Optional[Set[str]] = None,
) -> Dict[str, Any]:
    """Assign workers to the week's open shifts.

    Shifts in *locked_shift_ids* keep their current worker; their hours and
    times are taken into account for everyone else.
    """
    locked_shift_ids = set(locked_shift_ids or ())
    week_end = week_start + timedelta(days=6)

    all_shifts = (
        db.query(Shift)
        .filter(
            Shift.organization_id == org_id,
            Shift.date >= week_start,
            Shift.date <= week_end,
            Shift.status.in_(["open", "assigned"]),
        )
        .order_by(Shift.date, Shift.start_time)
        .all()
    )

    ctx = build_context(db, org_id, week_start, dict(params or {}))
    state = State()

    # Seed state with locked shifts (manual edits, swaps, clocked shifts…)
    to_fill = []
    for s in all_shifts:
        if s.id in locked_shift_ids and s.assigned_to:
            state.add(s, s.assigned_to)
            w = ctx.workers.get(s.assigned_to)
            if w:
                state.cost += (w.hourly_rate or 0) * _shift_hours(s)
        elif s.id not in locked_shift_ids:
            to_fill.append(s)

    fn = ALGORITHMS.get(algorithm, ALGORITHMS[DEFAULT_ALGORITHM])
    fn(to_fill, ctx, state)

    wt_ids = {s.worker_type_id for s in all_shifts if s.worker_type_id}
    wt_names = {
        wt.id: wt.name for wt in (db.query(WorkerType).filter(WorkerType.id.in_(wt_ids)).all() if wt_ids else [])
    }

    # ---------------------------------------------------------------- stats
    new_assignments = {sid: wids for sid, wids in state.assignments.items() if sid not in locked_shift_ids}
    total_slots = sum(_needed(s) for s in to_fill)
    filled_slots = sum(len(new_assignments.get(s.id, [])) for s in to_fill)
    unassigned_ids = [s.id for s in to_fill if len(new_assignments.get(s.id, [])) < _needed(s)]
    coverage_pct = round(filled_slots / total_slots * 100, 1) if total_slots else 0.0

    ot_line = float(ctx.rules.get("overtime_threshold_hours") or 44)
    est_cost = est_ot_cost = total_ot_hours = 0.0
    for wid, hrs in state.hours.items():
        w = ctx.workers.get(wid)
        if not w or not w.hourly_rate:
            continue
        reg = min(hrs, ot_line)
        ot = max(0.0, hrs - ot_line)
        ot_cost = ot * w.hourly_rate * (w.overtime_multiplier or 1.5)
        est_cost += reg * w.hourly_rate + ot_cost
        est_ot_cost += ot_cost
        total_ot_hours += ot

    warnings: List[str] = []
    for wid, hrs in state.hours.items():
        w = ctx.workers.get(wid)
        if w and hrs > ot_line:
            warnings.append(f"{w.full_name}: {round(hrs - ot_line, 1)}h overtime ({round(hrs, 1)}h this week, overtime starts after {ot_line:g}h)")
    unknown = ctx.resolver.unknown_workers()
    if unknown:
        names = ", ".join(ctx.workers[w].full_name for w in unknown[:5] if w in ctx.workers)
        more = f" and {len(unknown) - 5} more" if len(unknown) > 5 else ""
        warnings.append(f"No availability on file for {names}{more} — treated as available any time.")

    assignment_list = [
        {
            "shift_id": sid,
            "worker_id": wid,
            "worker_name": ctx.workers[wid].full_name if wid in ctx.workers else None,
            "shift_title": state.shift_of_block[sid].title if sid in state.shift_of_block else None,
            "shift_date": str(state.shift_of_block[sid].date) if sid in state.shift_of_block else None,
        }
        for sid, wids in new_assignments.items()
        for wid in wids
    ]

    shift_preview = []
    for s in all_shifts:
        wids = state.assignments.get(s.id, [])
        needed = _needed(s)
        preview = {
            "shift_id": s.id,
            "title": s.title,
            "date": str(s.date),
            "day_of_week": s.date.strftime("%A"),
            "start_time": s.start_time.strftime("%H:%M"),
            "end_time": s.end_time.strftime("%H:%M"),
            "location": s.location or "",
            "worker_type_name": wt_names.get(s.worker_type_id, ""),
            "required_count": needed,
            "assigned_count": len(wids),
            "worker_names": [ctx.workers[w].full_name for w in wids if w in ctx.workers],
            "worker_ids": wids,
            "hours": round(_shift_hours(s), 1),
            "fully_covered": len(wids) >= needed,
            "locked": s.id in locked_shift_ids,
        }
        if len(wids) < needed:
            preview["unfilled_reason"] = explain_unfilled(s, ctx, state, wt_names)
        shift_preview.append(preview)

    hours_dist = {
        ctx.workers[wid].full_name: round(h, 2) for wid, h in state.hours.items() if wid in ctx.workers
    }

    return {
        "assignments": assignment_list,
        "shift_preview": shift_preview,
        "unassigned_shift_ids": unassigned_ids,
        "stats": {
            "coverage_pct": coverage_pct,
            "total_shifts": len(to_fill),
            "filled_shifts": len([s for s in to_fill if new_assignments.get(s.id)]),
            "total_slots": total_slots,
            "filled_slots": filled_slots,
            "unassigned_shifts": len(unassigned_ids),
            "locked_shifts": len(locked_shift_ids),
            "estimated_cost": round(est_cost, 2),
            "overtime_hours": round(total_ot_hours, 2),
            "overtime_cost": round(est_ot_cost, 2),
            "budget_limit": (params or {}).get("budget_limit"),
            "hours_distribution": hours_dist,
            "warnings": warnings,
        },
    }
