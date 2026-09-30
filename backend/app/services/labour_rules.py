"""
Labour-rule checks (Ontario Employment Standards Act defaults).

Everything here is configurable per organization through
``organization.settings["labour_rules"]``. The defaults follow Ontario's
Employment Standards Act, 2000 as commonly applied to restaurant / retail
shift work. This is scheduling guidance, not legal advice.

Two kinds of checks:
  * hard rules  – the auto-scheduler will never break them
                  (rest between shifts, daily span, weekly cap, day off)
  * warnings    – surfaced to the manager (overtime cost, meal breaks,
                  3-hour rule, pay below minimum wage)
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date, datetime, timedelta
from typing import Dict, Iterable, List, Optional, Sequence, Tuple

# Ontario general minimum wage, by effective date (newest last).
ONTARIO_MINIMUM_WAGE: List[Tuple[date, float]] = [
    (date(2024, 10, 1), 17.20),
    (date(2025, 10, 1), 17.60),
    (date(2026, 10, 1), 17.95),
]

DEFAULT_LABOUR_RULES: Dict = {
    "jurisdiction": "ON",
    "enforce": True,                     # hard rules on/off for the auto-scheduler
    "overtime_threshold_hours": 44,      # ESA: overtime after 44 h/week
    "max_weekly_hours": 48,              # ESA: 48 h/week unless written agreement
    "excess_hours_agreement": False,     # org has written agreements to exceed 48
    "max_daily_span_hours": 13,          # ESA: 11 consecutive hours off each day
    "min_hours_between_shifts": 8,       # ESA: 8 h off between shifts
    "min_days_off_per_week": 1,          # ESA: 24 consecutive hours off each week
    "meal_break_after_hours": 5,         # ESA: 30-min eating period after 5 h
    "meal_break_minutes": 30,
    "min_shift_hours": 3,                # ESA "3-hour rule" for regular employees
    "minimum_wage": None,                # None = use Ontario schedule by date
}


def get_rules(org_settings: Optional[dict]) -> Dict:
    """Merge an organization's saved rules over the Ontario defaults."""
    saved = ((org_settings or {}).get("labour_rules") or {})
    rules = dict(DEFAULT_LABOUR_RULES)
    rules.update({k: v for k, v in saved.items() if k in DEFAULT_LABOUR_RULES})
    return rules


def minimum_wage_on(d: date, rules: Dict) -> float:
    if rules.get("minimum_wage"):
        return float(rules["minimum_wage"])
    rate = ONTARIO_MINIMUM_WAGE[0][1]
    for effective, value in ONTARIO_MINIMUM_WAGE:
        if d >= effective:
            rate = value
    return rate


# ─────────────────────────────────────────────────────────────────────────────
# Time helpers (overnight-safe)
# ─────────────────────────────────────────────────────────────────────────────


def shift_bounds(shift_date: date, start, end) -> Tuple[datetime, datetime]:
    """Start/end datetimes; an end at or before the start means the shift ends next day."""
    s = datetime.combine(shift_date, start)
    e = datetime.combine(shift_date, end)
    if e <= s:
        e += timedelta(days=1)
    return s, e


def shift_hours(shift) -> float:
    s, e = shift_bounds(shift.date, shift.start_time, shift.end_time)
    return (e - s).total_seconds() / 3600


@dataclass
class Block:
    """A worked block of time (one assigned shift)."""
    shift_id: str
    start: datetime
    end: datetime

    @property
    def hours(self) -> float:
        return (self.end - self.start).total_seconds() / 3600


def block_for(shift) -> Block:
    s, e = shift_bounds(shift.date, shift.start_time, shift.end_time)
    return Block(shift.id, s, e)


# ─────────────────────────────────────────────────────────────────────────────
# Hard rules — used by the auto-scheduler and swap eligibility
# ─────────────────────────────────────────────────────────────────────────────


def hard_rule_violation(
    new: Block,
    existing: Sequence[Block],
    rules: Dict,
    week_start: Optional[date] = None,
) -> Optional[str]:
    """Return a human-readable reason if adding *new* to *existing* breaks a hard rule.

    *existing* are the worker's other blocks in (and around) the same week.
    Overlaps are not checked here (the scheduler handles role overlap rules).
    """
    if not rules.get("enforce", True):
        return None

    # 1. Rest between shifts
    min_gap = float(rules.get("min_hours_between_shifts") or 0)
    if min_gap > 0:
        for b in existing:
            if b.shift_id == new.shift_id:
                continue
            overlaps = new.start < b.end and b.start < new.end
            if overlaps:
                continue  # overlap is judged by the caller
            gap = (new.start - b.end) if new.start >= b.end else (b.start - new.end)
            gap_h = gap.total_seconds() / 3600
            # Back-to-back pieces of one continuous shift (gap 0) are fine
            if 0 < gap_h < min_gap:
                return f"needs {min_gap:g}h rest between shifts"

    # 2. Daily span (first start → last end on the same calendar day)
    max_span = float(rules.get("max_daily_span_hours") or 0)
    if max_span > 0:
        same_day = [b for b in existing if b.start.date() == new.start.date()] + [new]
        first = min(b.start for b in same_day)
        last = max(b.end for b in same_day)
        if (last - first).total_seconds() / 3600 > max_span:
            return f"workday would span more than {max_span:g}h (needs 11h off each day)"

    if week_start is not None:
        week_end = week_start + timedelta(days=7)
        in_week = [b for b in existing if week_start <= b.start.date() < week_end]

        # 3. Weekly hours cap (48 h unless there's an excess-hours agreement)
        if not rules.get("excess_hours_agreement"):
            cap = float(rules.get("max_weekly_hours") or 0)
            if cap > 0:
                total = sum(b.hours for b in in_week) + new.hours
                if total > cap + 1e-6:
                    return f"would exceed the {cap:g}h weekly limit"

        # 4. Days off per week
        min_off = int(rules.get("min_days_off_per_week") or 0)
        if min_off > 0:
            days = {b.start.date() for b in in_week} | {new.start.date()}
            if len(days) > 7 - min_off:
                return f"needs at least {min_off} day(s) off per week"

    return None


# ─────────────────────────────────────────────────────────────────────────────
# Full compliance report for a week of assigned shifts
# ─────────────────────────────────────────────────────────────────────────────


def compliance_report(
    shifts: Iterable,
    workers: Dict[str, object],
    rules: Dict,
    week_start: date,
) -> Dict:
    """Check every assigned shift in a week.

    Returns {"compliant": bool, "violations": [...], "warnings": [...], "overtime": [...]}.
    Each item: {"worker_id", "worker_name", "shift_id", "rule", "message"}.
    """
    by_worker: Dict[str, List] = {}
    for s in shifts:
        if s.assigned_to and s.status in ("assigned", "completed"):
            by_worker.setdefault(s.assigned_to, []).append(s)

    violations: List[Dict] = []
    warnings: List[Dict] = []
    overtime: List[Dict] = []
    min_wage = minimum_wage_on(week_start, rules)
    ot_line = float(rules.get("overtime_threshold_hours") or 44)
    meal_after = float(rules.get("meal_break_after_hours") or 0)
    min_shift = float(rules.get("min_shift_hours") or 0)

    for wid, wshifts in by_worker.items():
        w = workers.get(wid)
        name = getattr(w, "full_name", "Unknown")
        wshifts = sorted(wshifts, key=lambda s: shift_bounds(s.date, s.start_time, s.end_time)[0])
        blocks = [block_for(s) for s in wshifts]

        # Hard rules: check each block against the ones before it
        for i, (s, b) in enumerate(zip(wshifts, blocks)):
            reason = hard_rule_violation(b, blocks[:i], rules, week_start)
            if reason:
                violations.append({
                    "worker_id": wid, "worker_name": name, "shift_id": s.id,
                    "date": str(s.date), "rule": "hard", "message": f"{name} on {s.date}: {reason}",
                })
            # Warnings per shift
            if meal_after and b.hours > meal_after:
                warnings.append({
                    "worker_id": wid, "worker_name": name, "shift_id": s.id, "date": str(s.date),
                    "rule": "meal_break",
                    "message": f"{name} on {s.date}: {b.hours:g}h shift needs a {rules.get('meal_break_minutes', 30)}-min unpaid meal break",
                })
            if min_shift and b.hours < min_shift:
                warnings.append({
                    "worker_id": wid, "worker_name": name, "shift_id": s.id, "date": str(s.date),
                    "rule": "three_hour_rule",
                    "message": f"{name} on {s.date}: {b.hours:g}h shift is under {min_shift:g}h — if they regularly work longer, the 3-hour rule may require 3h pay",
                })

        total = sum(b.hours for b in blocks)
        if total > ot_line:
            rate = getattr(w, "hourly_rate", None) or 0
            ot_hours = round(total - ot_line, 2)
            overtime.append({
                "worker_id": wid, "worker_name": name, "hours": round(total, 2),
                "overtime_hours": ot_hours,
                "overtime_cost": round(ot_hours * rate * 0.5, 2) if rate else None,  # the extra half on top of regular pay
                "message": f"{name}: {round(total, 1)}h this week — {ot_hours}h overtime (paid at 1.5×)",
            })

        rate = getattr(w, "hourly_rate", None)
        if rate and rate < min_wage:
            warnings.append({
                "worker_id": wid, "worker_name": name, "shift_id": None, "date": None,
                "rule": "minimum_wage",
                "message": f"{name} is paid ${rate:.2f}/h — below Ontario's ${min_wage:.2f}/h minimum wage",
            })

    warnings = _group_warnings(warnings, rules)
    return {
        "compliant": not violations,
        "violations": violations,
        "warnings": warnings,
        "overtime": overtime,
        "minimum_wage": min_wage,
        "rules": rules,
    }


def _group_warnings(warnings: List[Dict], rules: Dict) -> List[Dict]:
    """One line per person per rule ("Omar: Mon, Tue, Wed …") instead of one per shift."""
    grouped: Dict[Tuple[str, str], List[Dict]] = {}
    out: List[Dict] = []
    for w in warnings:
        if w["rule"] in ("meal_break", "three_hour_rule") and w.get("date"):
            grouped.setdefault((w["worker_id"], w["rule"]), []).append(w)
        else:
            out.append(w)
    for (wid, rule), items in grouped.items():
        days = ", ".join(date.fromisoformat(i["date"]).strftime("%a") for i in sorted(items, key=lambda i: i["date"]))
        name = items[0]["worker_name"]
        if rule == "meal_break":
            msg = (f"{name} ({days}): shifts over {rules.get('meal_break_after_hours', 5):g}h need a "
                   f"{rules.get('meal_break_minutes', 30)}-min unpaid meal break")
        else:
            msg = (f"{name} ({days}): shifts under {rules.get('min_shift_hours', 3):g}h — if they usually work "
                   f"longer, the 3-hour rule may require 3h pay")
        out.append({"worker_id": wid, "worker_name": name, "shift_id": None, "date": None,
                    "rule": rule, "message": msg, "count": len(items)})
    return out
