"""Shift templates on the same day run back to back and never overlap.

Python port of `validateDayTemplates()` in design-system/src/lib/templates.ts (copied to
frontend/src/ui/lib/templates.ts) so the server and the Shift templates form give the same messages.
Hours are decimal 0-24; an end time of 00:00 means midnight at the end of the day (24).
"""

from dataclasses import dataclass
from datetime import time
from math import floor
from typing import Iterable, List, Optional

OVERLAP_PREFIX = "Overlapping shifts aren't allowed."


@dataclass
class TemplateRange:
    name: str
    start: float
    end: float
    id: Optional[str] = None


@dataclass
class TemplateProblem:
    message: str
    # Templates the problem is about (ids), so a caller can keep only problems with one template.
    template_ids: List[Optional[str]]
    overlap: bool


def parse_time(t: time, is_end: bool = False) -> float:
    v = t.hour + t.minute / 60
    return 24.0 if is_end and v == 0 else v


def format_hour(h: float, long: bool = False) -> str:
    """"6 AM", "2 PM", "12 AM"; long form "6:00 AM", "1:30 PM" (same as formatHour in templates.ts)."""
    x = ((h % 24) + 24) % 24
    ap = "AM" if x < 12 else "PM"
    hh = floor(x) % 12 or 12
    mm = round((x - floor(x)) * 60)
    if not long and mm == 0:
        return f"{hh} {ap}"
    return f"{hh}:{mm:02d} {ap}"


def validate_day_templates(templates: Iterable[TemplateRange]) -> List[TemplateProblem]:
    """Problems with one day's templates, as plain sentences. Empty list = valid."""
    problems: List[TemplateProblem] = []
    ordered = sorted(templates, key=lambda t: t.start)
    for t in ordered:
        if t.end <= t.start:
            problems.append(TemplateProblem(f"{t.name} must end after it starts.", [t.id], overlap=False))
    for prev, cur in zip(ordered, ordered[1:]):
        if cur.start < prev.end:
            problems.append(TemplateProblem(
                f"{OVERLAP_PREFIX} {cur.name} starts at {format_hour(cur.start)}, before {prev.name} ends at "
                f"{format_hour(prev.end)}. Start it at {format_hour(prev.end)} or later.",
                [prev.id, cur.id], overlap=True,
            ))
    return problems


def from_model(t) -> TemplateRange:
    """A ShiftTemplate row (or anything with name/start_time/end_time/id) as a TemplateRange."""
    return TemplateRange(name=t.name, start=parse_time(t.start_time), end=parse_time(t.end_time, is_end=True), id=t.id)
