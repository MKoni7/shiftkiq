"""
Shiftkiq Scheduling Algorithm Engine
======================================
Supported algorithms:
  basic           – fill each shift with first available matching worker
  balanced_hours  – minimize variance in weekly hours across workers
  seniority       – senior workers get priority roster picks
  min_cost        – minimize estimated labour cost
"""

from __future__ import annotations

import heapq
from datetime import date, datetime, time
from typing import Any, Dict, List, Optional, Tuple

from sqlalchemy.orm import Session

from app.models.availability import Availability
from app.models.shift import Shift
from app.models.time_off import TimeOffRequest
from app.models.user import User
from app.models.worker_type import WorkerType
from app.models.user_worker_type import UserWorkerType


DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
WEEKEND_DAYS = {5, 6}  # Saturday, Sunday


# ─────────────────────────────────────────────────────────────────────────────
# Helpers
# ─────────────────────────────────────────────────────────────────────────────


def _shift_hours(shift: Shift) -> float:
    start = datetime.combine(date.today(), shift.start_time)
    end = datetime.combine(date.today(), shift.end_time)
    return max(0.0, (end - start).seconds / 3600)


def _assignment_cost(
    worker: User, shift: Shift, worker_hours: Dict[str, float]
) -> float:
    """Estimate the cost of assigning *worker* to *shift*, accounting for OT."""
    hrs = _shift_hours(shift)
    rate = worker.hourly_rate or 0
    if rate == 0:
        return 0.0
    current = worker_hours.get(worker.id, 0)
    max_regular = worker.max_hours_per_week
    new_total = current + hrs
    if new_total <= max_regular:
        return hrs * rate
    regular_hrs = max(0.0, max_regular - current)
    ot_hrs = hrs - regular_hrs
    multiplier = worker.overtime_multiplier or 1.5
    return (regular_hrs * rate) + (ot_hrs * rate * multiplier)


def _fatigue_warning(
    shift: Shift, worker_id: str, assignments: Dict[str, List[str]], all_shifts: List[Shift]
) -> Optional[str]:
    """Return a warning string if the worker would have < 8 h gap before/after this shift."""
    new_start = datetime.combine(shift.date, shift.start_time)
    new_end = datetime.combine(shift.date, shift.end_time)
    worker_shifts = [s for s in all_shifts if worker_id in (assignments.get(s.id) or [])]
    for s in worker_shifts:
        s_start = datetime.combine(s.date, s.start_time)
        s_end = datetime.combine(s.date, s.end_time)
        gap_before = (new_start - s_end).total_seconds() / 3600
        gap_after = (s_start - new_end).total_seconds() / 3600
        if 0 < gap_before < 8 or 0 < gap_after < 8:
            return f"< 8 h gap for worker on {shift.date}"
    return None


def _build_availability_map(
    workers: List[User],
    week_start: date,
    db: Session,
) -> Dict[str, List[Tuple[int, time, time]]]:
    """Return {worker_id: [(day_of_week, start, end), ...]}.
    
    Checks week-specific availability first; falls back to the worker's
    standing availability template when no week-specific records exist.
    """
    from app.models.availability import AvailabilityTemplate

    avail_map: Dict[str, List[Tuple[int, time, time]]] = {w.id: [] for w in workers}
    worker_ids = [w.id for w in workers]

    # 1. Week-specific availability
    avails = (
        db.query(Availability)
        .filter(
            Availability.worker_id.in_(worker_ids),
            Availability.week_start == week_start,
        )
        .all()
    )
    workers_with_weekly: set = set()
    for a in avails:
        avail_map[a.worker_id].append((a.day_of_week, a.start_time, a.end_time))
        workers_with_weekly.add(a.worker_id)

    # 2. Fall back to standing templates for workers without week-specific records
    workers_needing_template = [wid for wid in worker_ids if wid not in workers_with_weekly]
    if workers_needing_template:
        templates = (
            db.query(AvailabilityTemplate)
            .filter(
                AvailabilityTemplate.worker_id.in_(workers_needing_template),
                AvailabilityTemplate.is_available == 1,
            )
            .all()
        )
        for t in templates:
            avail_map[t.worker_id].append((t.day_of_week, t.start_time, t.end_time))

    return avail_map


def _build_time_off_set(
    workers: List[User],
    week_start: date,
    week_end: date,
    db: Session,
) -> Dict[str, List[date]]:
    """Return {worker_id: [blocked_date, ...]} for approved time off."""
    blocked: Dict[str, List[date]] = {w.id: [] for w in workers}
    requests = (
        db.query(TimeOffRequest)
        .filter(
            TimeOffRequest.worker_id.in_([w.id for w in workers]),
            TimeOffRequest.status == "approved",
            TimeOffRequest.start_date <= week_end,
            TimeOffRequest.end_date >= week_start,
        )
        .all()
    )
    for r in requests:
        d = max(r.start_date, week_start)
        while d <= min(r.end_date, week_end):
            blocked[r.worker_id].append(d)
            from datetime import timedelta
            d = d + timedelta(days=1)
    return blocked


def _is_available(
    worker: User,
    shift: Shift,
    avail_map: Dict[str, List[Tuple[int, time, time]]],
    time_off: Dict[str, List[date]],
    worker_hours: Dict[str, float],
    assignments: Optional[Dict[str, str]] = None,
    all_shifts: Optional[List[Shift]] = None,
    allow_overtime: bool = False,
    overtime_cap: float = 20.0,
    allow_same_day_double: bool = False,
    flexible_template_ids: set = None,
) -> bool:
    """Check all eligibility conditions for assigning worker to shift."""
    # Worker type match — check legacy column AND join table
    worker_wt_ids = getattr(worker, '_all_worker_type_ids', None)
    if worker_wt_ids is None:
        # Fallback: single type from legacy column
        worker_wt_ids = {worker.worker_type_id} if worker.worker_type_id else set()
    if shift.worker_type_id not in worker_wt_ids:
        return False

    # Block multi-role overlap: if the worker is already assigned to a shift of
    # a *different* worker type that overlaps in time, reject unless the shift's
    # template explicitly allows flexible roles.
    shift_is_flexible = flexible_template_ids and shift.template_id in flexible_template_ids
    if not shift_is_flexible and assignments and all_shifts:
        new_start = datetime.combine(shift.date, shift.start_time)
        new_end = datetime.combine(shift.date, shift.end_time)
        for s in all_shifts:
            if worker.id not in (assignments.get(s.id) or []):
                continue
            if s.worker_type_id == shift.worker_type_id:
                continue  # same role is fine
            s_start = datetime.combine(s.date, s.start_time)
            s_end = datetime.combine(s.date, s.end_time)
            # Overlap?
            if new_start < s_end and s_start < new_end:
                return False

    # Time off
    if shift.date in time_off.get(worker.id, []):
        return False

    # Max-hours check (with overtime support)
    shift_hrs = _shift_hours(shift)
    current_hours = worker_hours.get(worker.id, 0)
    max_allowed = worker.max_hours_per_week
    if allow_overtime:
        max_allowed = worker.max_hours_per_week + overtime_cap
    if current_hours + shift_hrs > max_allowed:
        return False

    # Availability window
    day = shift.date.weekday()  # 0=Mon
    slots = avail_map.get(worker.id, [])
    if slots:
        # Worker has submitted availability — honour it
        fits = any(
            d == day and s <= shift.start_time and e >= shift.end_time
            for d, s, e in slots
        )
        if not fits:
            return False

    # Don't double-assign the same worker to the same shift
    if assignments and worker.id in (assignments.get(shift.id) or []):
        return False

    # Block same-day double booking unless explicitly allowed
    if not allow_same_day_double and assignments and all_shifts:
        for s in all_shifts:
            if s.id == shift.id:
                continue
            if s.date == shift.date and worker.id in (assignments.get(s.id) or []):
                return False

    return True


# ─────────────────────────────────────────────────────────────────────────────
# Algorithm implementations
# ─────────────────────────────────────────────────────────────────────────────


def _greedy(
    shifts: List[Shift],
    workers_by_type: Dict[str, List[User]],
    avail_map: Dict,
    time_off: Dict,
    params: Dict,
) -> Dict[str, List[str]]:
    assignments: Dict[str, List[str]] = {}
    worker_hours: Dict[str, float] = {}
    allow_ot = params.get("allow_overtime", False)
    ot_cap = params.get("overtime_cap", 20)
    allow_sdd = params.get("allow_same_day_double", False)
    flex_tids = params.get("flexible_template_ids", set())
    budget_limit = params.get("budget_limit")
    running_cost = 0.0

    for shift in shifts:
        needed = getattr(shift, 'required_count', 1) or 1
        candidates = workers_by_type.get(shift.worker_type_id, [])
        for worker in candidates:
            if len(assignments.get(shift.id, [])) >= needed:
                break
            if _is_available(worker, shift, avail_map, time_off, worker_hours, assignments, shifts, allow_ot, ot_cap, allow_sdd, flex_tids):
                if budget_limit and budget_limit > 0:
                    cost = _assignment_cost(worker, shift, worker_hours)
                    if running_cost + cost > budget_limit:
                        continue
                    running_cost += cost
                assignments.setdefault(shift.id, []).append(worker.id)
                worker_hours[worker.id] = worker_hours.get(worker.id, 0) + _shift_hours(shift)
    return assignments


def _balanced_hours(
    shifts: List[Shift],
    workers_by_type: Dict[str, List[User]],
    avail_map: Dict,
    time_off: Dict,
    params: Dict,
) -> Dict[str, List[str]]:
    assignments: Dict[str, List[str]] = {}
    worker_hours: Dict[str, float] = {}
    allow_ot = params.get("allow_overtime", False)
    ot_cap = params.get("overtime_cap", 20)
    allow_sdd = params.get("allow_same_day_double", False)
    flex_tids = params.get("flexible_template_ids", set())
    budget_limit = params.get("budget_limit")
    running_cost = 0.0

    # Build per-type min-heaps: (hours_so_far, worker_id)
    heaps: Dict[str, list] = {}
    for type_id, workers in workers_by_type.items():
        heaps[type_id] = [(0.0, w.id) for w in workers]
        heapq.heapify(heaps[type_id])

    worker_lookup: Dict[str, User] = {
        w.id: w for wlist in workers_by_type.values() for w in wlist
    }

    for shift in shifts:
        needed = getattr(shift, 'required_count', 1) or 1
        heap = heaps.get(shift.worker_type_id)
        if not heap:
            continue
        temp: list = []
        while heap and len(assignments.get(shift.id, [])) < needed:
            hours, wid = heapq.heappop(heap)
            worker = worker_lookup.get(wid)
            if worker and _is_available(worker, shift, avail_map, time_off, worker_hours, assignments, shifts, allow_ot, ot_cap, allow_sdd, flex_tids):
                # Budget check
                if budget_limit and budget_limit > 0:
                    cost = _assignment_cost(worker, shift, worker_hours)
                    if running_cost + cost > budget_limit:
                        temp.append((hours, wid))
                        continue
                    running_cost += cost
                sh = _shift_hours(shift)
                assignments.setdefault(shift.id, []).append(wid)
                worker_hours[wid] = worker_hours.get(wid, 0) + sh
                heapq.heappush(heap, (hours + sh, wid))
            else:
                temp.append((hours, wid))
        for item in temp:
            heapq.heappush(heap, item)

    return assignments


def _seniority(
    shifts: List[Shift],
    workers_by_type: Dict[str, List[User]],
    avail_map: Dict,
    time_off: Dict,
    params: Dict,
) -> Dict[str, List[str]]:
    """Senior (earliest hire date) workers get first pick."""
    sorted_by_type: Dict[str, List[User]] = {}
    for type_id, workers in workers_by_type.items():
        sorted_by_type[type_id] = sorted(
            workers,
            key=lambda w: (w.seniority_date or date(9999, 1, 1)),
        )
    return _greedy(shifts, sorted_by_type, avail_map, time_off, params)


def _fairness(
    shifts: List[Shift],
    workers_by_type: Dict[str, List[User]],
    avail_map: Dict,
    time_off: Dict,
    params: Dict,
) -> Dict[str, List[str]]:
    """Prioritise distributing weekend shifts evenly; then balance hours."""
    weekend_shifts = [s for s in shifts if s.date.weekday() in WEEKEND_DAYS]
    weekday_shifts = [s for s in shifts if s.date.weekday() not in WEEKEND_DAYS]

    assignments: Dict[str, List[str]] = {}
    worker_hours: Dict[str, float] = {}
    worker_weekend: Dict[str, int] = {}
    allow_ot = params.get("allow_overtime", False)
    ot_cap = params.get("overtime_cap", 20)
    allow_sdd = params.get("allow_same_day_double", False)
    flex_tids = params.get("flexible_template_ids", set())

    heaps: Dict[str, list] = {}
    for type_id, workers in workers_by_type.items():
        heaps[type_id] = [(0, 0.0, w.id) for w in workers]  # (weekend_count, hours, id)
        heapq.heapify(heaps[type_id])

    worker_lookup: Dict[str, User] = {
        w.id: w for wlist in workers_by_type.values() for w in wlist
    }

    def assign_batch(batch: List[Shift]):
        for shift in batch:
            needed = getattr(shift, 'required_count', 1) or 1
            heap = heaps.get(shift.worker_type_id)
            if not heap:
                continue
            temp: list = []
            while heap and len(assignments.get(shift.id, [])) < needed:
                wknd, hours, wid = heapq.heappop(heap)
                worker = worker_lookup.get(wid)
                if worker and _is_available(worker, shift, avail_map, time_off, worker_hours, assignments, shifts, allow_ot, ot_cap, allow_sdd, flex_tids):
                    sh = _shift_hours(shift)
                    assignments.setdefault(shift.id, []).append(wid)
                    worker_hours[wid] = worker_hours.get(wid, 0) + sh
                    is_wknd = 1 if shift.date.weekday() in WEEKEND_DAYS else 0
                    heapq.heappush(heap, (wknd + is_wknd, hours + sh, wid))
                else:
                    temp.append((wknd, hours, wid))
            for item in temp:
                heapq.heappush(heap, item)

    assign_batch(weekday_shifts)
    return assignments


def _min_cost(
    shifts: List[Shift],
    workers_by_type: Dict[str, List[User]],
    avail_map: Dict,
    time_off: Dict,
    params: Dict,
) -> Dict[str, List[str]]:
    """Assign cheapest available worker per shift."""
    sorted_by_type: Dict[str, List[User]] = {}
    for type_id, workers in workers_by_type.items():
        sorted_by_type[type_id] = sorted(
            workers, key=lambda w: (w.hourly_rate or 0)
        )
    return _greedy(shifts, sorted_by_type, avail_map, time_off, params)


ALGORITHMS = {
    "basic": _greedy,
    "balanced_hours": _balanced_hours,
    "seniority": _seniority,
    "min_cost": _min_cost,
}


# ─────────────────────────────────────────────────────────────────────────────
# Engine entry point
# ─────────────────────────────────────────────────────────────────────────────


def run_algorithm(
    org_id: str,
    week_start: date,
    algorithm: str,
    params: Dict[str, Any],
    db: Session,
) -> Dict[str, Any]:
    from datetime import timedelta

    week_end = week_start + timedelta(days=6)

    # Fetch data
    shifts = (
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

    workers = (
        db.query(User)
        .filter(User.organization_id == org_id, User.is_schedulable == True, User.is_active == True)
        .all()
    )

    # Load all worker type associations for each worker
    all_assocs = (
        db.query(UserWorkerType)
        .filter(UserWorkerType.user_id.in_([w.id for w in workers]))
        .all()
    )
    user_wt_map: Dict[str, set] = {}
    for a in all_assocs:
        user_wt_map.setdefault(a.user_id, set()).add(a.worker_type_id)
    # Include legacy worker_type_id too
    for w in workers:
        if w.worker_type_id:
            user_wt_map.setdefault(w.id, set()).add(w.worker_type_id)
        # Attach to worker object for _is_available check
        w._all_worker_type_ids = user_wt_map.get(w.id, set())

    avail_map = _build_availability_map(workers, week_start, db)
    time_off = _build_time_off_set(workers, week_start, week_end, db)

    # Build worker-type name lookup
    from app.models.worker_type import WorkerType
    wt_ids = {s.worker_type_id for s in shifts if s.worker_type_id}
    wt_rows = db.query(WorkerType).filter(WorkerType.id.in_(wt_ids)).all() if wt_ids else []
    wt_name_map: Dict[str, str] = {wt.id: wt.name for wt in wt_rows}

    # Group workers by type — a worker can appear under multiple types
    workers_by_type: Dict[str, List[User]] = {}
    for w in workers:
        for wt_id in w._all_worker_type_ids:
            workers_by_type.setdefault(wt_id, []).append(w)

    fn = ALGORITHMS.get(algorithm, ALGORITHMS["basic"])
    # Load template IDs that have flexible_roles enabled for this org
    from app.models.shift_template import ShiftTemplate as _ST
    flex_rows = db.query(_ST.id).filter(
        _ST.organization_id == org_id,
        _ST.flexible_roles == True,
    ).all()
    params["flexible_template_ids"] = {row.id for row in flex_rows}
    assignments = fn(shifts, workers_by_type, avail_map, time_off, params)
    # Remove the set before params is serialised to JSON for DB storage
    params.pop("flexible_template_ids", None)

    # Build stats
    total_slots = sum(getattr(s, 'required_count', 1) or 1 for s in shifts)
    filled_slots = sum(len(wids) for wids in assignments.values())
    total = len(shifts)
    filled = len([s for s in shifts if assignments.get(s.id)])
    unassigned_ids = [
        s.id for s in shifts
        if len(assignments.get(s.id, [])) < (getattr(s, 'required_count', 1) or 1)
    ]
    coverage_pct = round(filled_slots / total_slots * 100, 1) if total_slots else 0.0

    worker_lookup_local: Dict[str, User] = {w.id: w for w in workers}
    shift_lookup: Dict[str, Shift] = {s.id: s for s in shifts}

    worker_hours: Dict[str, float] = {}
    est_cost = 0.0
    est_overtime_cost = 0.0
    total_overtime_hours = 0.0
    for sid, wids in assignments.items():
        shift = shift_lookup.get(sid)
        if not shift:
            continue
        for wid in wids:
            worker = worker_lookup_local.get(wid)
            if worker:
                h = _shift_hours(shift)
                worker_hours[wid] = worker_hours.get(wid, 0) + h

    # Calculate cost with overtime split per worker
    for wid, total_hrs in worker_hours.items():
        worker = next((w for w in workers if w.id == wid), None)
        if not worker or not worker.hourly_rate:
            continue
        regular_hrs = min(total_hrs, worker.max_hours_per_week)
        ot_hrs = max(0.0, total_hrs - worker.max_hours_per_week)
        multiplier = worker.overtime_multiplier or 1.5
        regular_cost = regular_hrs * worker.hourly_rate
        ot_cost = ot_hrs * worker.hourly_rate * multiplier
        est_cost += regular_cost + ot_cost
        est_overtime_cost += ot_cost
        total_overtime_hours += ot_hrs

    warnings: List[str] = []
    # Overtime warnings
    for wid, hrs in worker_hours.items():
        w = worker_lookup_local.get(wid)
        if w and hrs > w.max_hours_per_week:
            ot = round(hrs - w.max_hours_per_week, 1)
            warnings.append(f"{w.full_name}: {ot}h overtime ({round(hrs, 1)}h total vs {w.max_hours_per_week}h max)")

    assignment_list = [
        {
            "shift_id": sid,
            "worker_id": wid,
            "worker_name": worker_lookup_local[wid].full_name if wid in worker_lookup_local else None,
            "shift_title": shift_lookup[sid].title if sid in shift_lookup else None,
            "shift_date": str(shift_lookup[sid].date) if sid in shift_lookup else None,
        }
        for sid, wids in assignments.items()
        for wid in wids
    ]

    # Build per-shift preview with slot coverage
    from datetime import datetime as dt
    shift_preview = []
    for shift in shifts:
        needed = getattr(shift, 'required_count', 1) or 1
        assigned_workers = assignments.get(shift.id, [])
        filled = len(assigned_workers)
        worker_names = [
            worker_lookup_local[wid].full_name
            for wid in assigned_workers
            if wid in worker_lookup_local
        ]
        start_dt = dt.combine(shift.date, shift.start_time)
        end_dt = dt.combine(shift.date, shift.end_time)
        shift_hours = max(0.0, (end_dt - start_dt).seconds / 3600)
        shift_preview.append({
            "shift_id": shift.id,
            "title": shift.title,
            "date": str(shift.date),
            "day_of_week": shift.date.strftime("%A"),
            "start_time": shift.start_time.strftime("%H:%M"),
            "end_time": shift.end_time.strftime("%H:%M"),
            "location": shift.location or "",
            "worker_type_name": wt_name_map.get(shift.worker_type_id, ""),
            "required_count": needed,
            "assigned_count": filled,
            "worker_names": worker_names,
            "worker_ids": assigned_workers,
            "hours": round(shift_hours, 1),
            "fully_covered": filled >= needed,
        })

    hours_dist = {
        worker_lookup_local[wid].full_name: round(hrs, 2)
        for wid, hrs in worker_hours.items()
        if wid in worker_lookup_local
    }

    return {
        "assignments": assignment_list,
        "shift_preview": shift_preview,
        "unassigned_shift_ids": unassigned_ids,
        "stats": {
            "coverage_pct": coverage_pct,
            "total_shifts": total,
            "filled_shifts": filled,
            "total_slots": total_slots,
            "filled_slots": filled_slots,
            "unassigned_shifts": len(unassigned_ids),
            "estimated_cost": round(est_cost, 2),
            "overtime_hours": round(total_overtime_hours, 2),
            "overtime_cost": round(est_overtime_cost, 2),
            "budget_limit": params.get("budget_limit"),
            "hours_distribution": hours_dist,
            "warnings": warnings,
        },
    }
