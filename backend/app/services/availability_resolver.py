"""
Work out when each worker can work on a given date.

Priority (first match wins):
  1. Week-specific availability (manager override for that week)
  2. Availability exceptions (exam week, trips)        → unavailable
  3. Availability period covering the date (term-based) → that weekday's slots
  4. Standing weekly template (legacy)                  → that weekday's slots
  5. Nothing submitted                                  → "unknown"

"unknown" workers are treated as available by the scheduler (so a brand-new
team isn't empty), but they're reported so the manager can chase them.
A worker who *submitted* availability and left a day empty is unavailable
that day — never "available anytime".
"""

from __future__ import annotations

from datetime import date, datetime, time, timedelta
from typing import Dict, Iterable, List, Optional, Set, Tuple

from sqlalchemy.orm import Session

from app.models.availability import (
    Availability,
    AvailabilityException,
    AvailabilityPeriod,
    AvailabilityTemplate,
)

Window = Tuple[time, time]


class _Period:
    __slots__ = ("start_date", "end_date", "slots", "created_at")

    def __init__(self, start_date, end_date, slots, created_at=None):
        self.start_date = start_date
        self.end_date = end_date
        self.slots = slots
        self.created_at = created_at or datetime.min


def monday_of(d: date) -> date:
    return d - timedelta(days=d.weekday())


class AvailabilityResolver:
    def __init__(self, db: Session, worker_ids: Iterable[str], start: date, end: date):
        self.worker_ids = list(worker_ids)
        self.start = start
        self.end = end
        ids = self.worker_ids or ["__none__"]

        # 1. Week-specific rows for every week touching the range
        self.weekly: Dict[Tuple[str, date], List[Tuple[int, time, time]]] = {}
        for a in db.query(Availability).filter(
            Availability.worker_id.in_(ids),
            Availability.week_start >= monday_of(start),
            Availability.week_start <= monday_of(end),
        ):
            self.weekly.setdefault((a.worker_id, a.week_start), []).append(
                (a.day_of_week, a.start_time, a.end_time)
            )

        # 2. Exceptions overlapping the range
        self.exceptions: Dict[str, List[Tuple[date, date]]] = {}
        for x in db.query(AvailabilityException).filter(
            AvailabilityException.worker_id.in_(ids),
            AvailabilityException.start_date <= end,
            AvailabilityException.end_date >= start,
        ):
            self.exceptions.setdefault(x.worker_id, []).append((x.start_date, x.end_date))

        # 3. Periods overlapping the range — copied into plain tuples so this
        #    resolver is a snapshot (used for before/after comparisons)
        self.periods: Dict[str, List[_Period]] = {}
        for p in db.query(AvailabilityPeriod).filter(
            AvailabilityPeriod.worker_id.in_(ids),
            AvailabilityPeriod.start_date <= end,
        ):
            if p.end_date is None or p.end_date >= start:
                self.periods.setdefault(p.worker_id, []).append(_Period(
                    p.start_date, p.end_date,
                    [(sl.day_of_week, sl.start_time, sl.end_time) for sl in p.slots],
                    p.created_at,
                ))
        for plist in self.periods.values():
            # Latest start wins; for the same start, the most recently saved wins
            plist.sort(key=lambda p: (p.start_date, p.created_at), reverse=True)

        # 4. Legacy templates (any row at all = the worker has submitted one)
        self.templates: Dict[str, List[Tuple[int, time, time]]] = {}
        self.has_template: Set[str] = set()
        for t in db.query(AvailabilityTemplate).filter(AvailabilityTemplate.worker_id.in_(ids)):
            self.has_template.add(t.worker_id)
            if t.is_available:
                self.templates.setdefault(t.worker_id, []).append(
                    (t.day_of_week, t.start_time, t.end_time)
                )

    # ------------------------------------------------------------------ API

    def windows(self, worker_id: str, d: date) -> Optional[List[Window]]:
        """Available windows on date *d*. None = unknown (nothing submitted)."""
        dow = d.weekday()
        wk = self.weekly.get((worker_id, monday_of(d)))
        if wk is not None:
            return [(s, e) for day, s, e in wk if day == dow]

        for s, e in self.exceptions.get(worker_id, []):
            if s <= d <= e:
                return []

        for p in self.periods.get(worker_id, []):
            if p.start_date <= d and (p.end_date is None or d <= p.end_date):
                return [(st, en) for day, st, en in p.slots if day == dow]

        if worker_id in self.has_template:
            return [(s, e) for day, s, e in self.templates.get(worker_id, []) if day == dow]

        return None

    def source(self, worker_id: str, d: date) -> str:
        if (worker_id, monday_of(d)) in self.weekly:
            return "week_override"
        if any(s <= d <= e for s, e in self.exceptions.get(worker_id, [])):
            return "exception"
        if any(p.start_date <= d and (p.end_date is None or d <= p.end_date)
               for p in self.periods.get(worker_id, [])):
            return "period"
        if worker_id in self.has_template:
            return "template"
        return "unknown"

    def can_work(self, worker_id: str, d: date, start: time, end: time) -> bool:
        wins = self.windows(worker_id, d)
        if wins is None:
            return True  # unknown → don't block (reported separately)
        overnight = end <= start
        for s, e in wins:
            if overnight:
                # Overnight shift: window must run from start until midnight (end 00:00 or 23:59+)
                if s <= start and (e >= time(23, 59) or e == time(0, 0)):
                    return True
            elif s <= start and (e >= end or e == time(0, 0)):
                return True
        return False

    def unknown_workers(self) -> List[str]:
        """Workers with nothing submitted for any day in the range."""
        out = []
        d_range = [self.start + timedelta(days=i) for i in range((self.end - self.start).days + 1)]
        for wid in self.worker_ids:
            if all(self.windows(wid, d) is None for d in d_range):
                out.append(wid)
        return out
