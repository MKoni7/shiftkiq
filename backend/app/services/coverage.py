"""
Staffing coverage from shift templates.

Templates describe the store's needs ("Mon Lunch: 2 Grill, 1 Cash"). Given
everyone's availability we can tell, for any date, whether enough qualified
people are *able* to work each slot — before a schedule even exists.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date, timedelta
from typing import Dict, List, Optional, Set, Tuple

from sqlalchemy.orm import Session

from app.models.shift_template import ShiftTemplate
from app.models.time_off import TimeOffRequest
from app.models.user import User
from app.models.user_worker_type import UserWorkerType
from app.models.worker_type import WorkerType
from app.services.availability_resolver import AvailabilityResolver


@dataclass(frozen=True)
class Shortfall:
    date: date
    template_id: str
    template_name: str
    worker_type_id: str
    role_name: str
    required: int
    available: int

    def describe(self) -> str:
        return (
            f"{self.date.strftime('%a %b')} {self.date.day} {self.template_name} ({self.role_name}): "
            f"{self.available} of {self.required} people available"
        )


class CoverageData:
    """Everything needed to compute coverage for an org over a date range."""

    def __init__(self, db: Session, org_id: str, start: date, end: date):
        self.start, self.end = start, end
        self.templates = db.query(ShiftTemplate).filter(ShiftTemplate.organization_id == org_id).all()
        self.workers = db.query(User).filter(
            User.organization_id == org_id, User.is_active == True, User.is_schedulable == True  # noqa: E712
        ).all()
        ids = [w.id for w in self.workers] or ["__none__"]
        self.types: Dict[str, Set[str]] = {w.id: ({w.worker_type_id} if w.worker_type_id else set()) for w in self.workers}
        for a in db.query(UserWorkerType).filter(UserWorkerType.user_id.in_(ids)):
            self.types.setdefault(a.user_id, set()).add(a.worker_type_id)
        self.role_names = {
            wt.id: wt.name for wt in db.query(WorkerType).filter(WorkerType.organization_id == org_id)
        }
        self.time_off: Dict[str, List[Tuple[date, date]]] = {}
        for r in db.query(TimeOffRequest).filter(
            TimeOffRequest.worker_id.in_(ids), TimeOffRequest.status == "approved",
            TimeOffRequest.start_date <= end, TimeOffRequest.end_date >= start,
        ):
            self.time_off.setdefault(r.worker_id, []).append((r.start_date, r.end_date))
        # Template slots copied to tuples (snapshot)
        self.slots: List[Tuple[str, str, int, object, object, str, int]] = []
        for t in self.templates:
            entries = [(s.worker_type_id, s.required_count) for s in (t.slots or [])] or (
                [(t.worker_type_id, t.required_count or 1)] if t.worker_type_id else []
            )
            for wt_id, n in entries:
                self.slots.append((t.id, t.name, t.day_of_week, t.start_time, t.end_time, wt_id, n or 1))


def shortfalls(data: CoverageData, resolver: AvailabilityResolver) -> Set[Shortfall]:
    out: Set[Shortfall] = set()
    d = data.start
    while d <= data.end:
        dow = d.weekday()
        for tid, tname, tdow, st, en, wt_id, need in data.slots:
            if tdow != dow:
                continue
            able = 0
            for w in data.workers:
                if wt_id not in data.types.get(w.id, set()):
                    continue
                if any(a <= d <= b for a, b in data.time_off.get(w.id, [])):
                    continue
                if resolver.can_work(w.id, d, st, en):
                    able += 1
            if able < need:
                out.add(Shortfall(d, tid, tname, wt_id, data.role_names.get(wt_id, "role"), need, able))
        d += timedelta(days=1)
    return out


def snapshot(db: Session, org_id: str, start: date, end: date) -> Tuple[CoverageData, AvailabilityResolver]:
    data = CoverageData(db, org_id, start, end)
    return data, AvailabilityResolver(db, [w.id for w in data.workers], start, end)


def new_shortfalls_caused_by_change(
    before: Tuple[CoverageData, AvailabilityResolver],
    after: Tuple[CoverageData, AvailabilityResolver],
) -> List[Shortfall]:
    """Slots that were fully coverable before the change but aren't now."""
    b = {(s.date, s.template_id, s.worker_type_id) for s in shortfalls(*before)}
    a = shortfalls(*after)
    return sorted([s for s in a if (s.date, s.template_id, s.worker_type_id) not in b], key=lambda s: (s.date, s.template_name))
