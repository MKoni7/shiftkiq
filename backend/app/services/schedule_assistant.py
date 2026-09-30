"""
Plain-language schedule edits (idea 3).

"Give Sarah Friday off and keep the grill covered"
    → Claude turns the sentence into a short list of structured operations
    → this module simulates them against the real week, using the same rule
      checks as the auto-scheduler, and returns a preview (what changes, and
      anything it couldn't do)
    → the manager confirms, and `apply_operations` re-runs the simulation and
      saves it.

The language model only *proposes* operations with IDs from the week it was
shown; every ID is validated and every change goes through the normal rule
checks, so it can't do anything a manager couldn't do by hand.

Without an ANTHROPIC_API_KEY a small built-in parser handles the most common
phrasings ("give Sarah Friday off", "Ben can't work Saturday", "fill the open
shifts").
"""

from __future__ import annotations

import json
import re
import urllib.error
import urllib.request
from dataclasses import dataclass, field
from datetime import date, timedelta
from typing import Any, Dict, List, Optional, Tuple

from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.shift import Shift
from app.models.worker_type import WorkerType
from app.services.scheduling import Context, State, build_context, check_eligibility

DAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"]
OPS = ("time_off", "reassign", "unassign", "swap", "cap_hours", "fill_open")


class AssistantError(Exception):
    pass


# ─────────────────────────────────────────────────────────────────────────────
# Week snapshot (what the model sees)
# ─────────────────────────────────────────────────────────────────────────────


def week_snapshot(db: Session, org_id: str, week_start: date) -> Dict[str, Any]:
    shifts = (
        db.query(Shift)
        .filter(
            Shift.organization_id == org_id,
            Shift.date >= week_start,
            Shift.date <= week_start + timedelta(days=6),
            Shift.status.in_(["open", "assigned"]),
        )
        .order_by(Shift.date, Shift.start_time)
        .all()
    )
    ctx = build_context(db, org_id, week_start, {})
    roles = {wt.id: wt.name for wt in db.query(WorkerType).filter(WorkerType.organization_id == org_id)}
    return {
        "week_start": str(week_start),
        "days": {DAYS[i].capitalize(): str(week_start + timedelta(days=i)) for i in range(7)},
        "team": [
            {"id": w.id, "name": w.full_name, "roles": sorted(roles.get(r, "?") for r in ctx.worker_types.get(w.id, set()))}
            for w in sorted(ctx.workers.values(), key=lambda w: w.first_name)
        ],
        "shifts": [
            {
                "id": s.id,
                "day": s.date.strftime("%A"),
                "date": str(s.date),
                "time": f"{s.start_time.strftime('%H:%M')}-{s.end_time.strftime('%H:%M')}",
                "title": s.title,
                "role": roles.get(s.worker_type_id, "?"),
                "worker_id": s.assigned_to,
                "worker": ctx.workers[s.assigned_to].full_name if s.assigned_to in ctx.workers else None,
            }
            for s in shifts
        ],
    }


# ─────────────────────────────────────────────────────────────────────────────
# Language → operations
# ─────────────────────────────────────────────────────────────────────────────

_TOOL = {
    "name": "propose_schedule_changes",
    "description": "Express the manager's request as schedule operations on the shown week.",
    "input_schema": {
        "type": "object",
        "properties": {
            "understood": {
                "type": "string",
                "description": "One short sentence restating what the manager wants, in plain words.",
            },
            "operations": {
                "type": "array",
                "items": {
                    "type": "object",
                    "properties": {
                        "op": {
                            "type": "string",
                            "enum": list(OPS),
                            "description": (
                                "time_off: take worker_id off every shift from start_date to end_date. "
                                "reassign: put to_worker_id on shift_id (replacing whoever is on it). "
                                "unassign: take the worker off shift_id and leave it open. "
                                "swap: exchange the workers on shift_id and shift_id_b. "
                                "cap_hours: cut worker_id's week down to max_hours by removing their latest shifts. "
                                "fill_open: try to fill every open shift in the week."
                            ),
                        },
                        "worker_id": {"type": "string"},
                        "to_worker_id": {"type": "string"},
                        "shift_id": {"type": "string"},
                        "shift_id_b": {"type": "string"},
                        "start_date": {"type": "string", "description": "YYYY-MM-DD"},
                        "end_date": {"type": "string", "description": "YYYY-MM-DD"},
                        "max_hours": {"type": "number"},
                        "refill": {
                            "type": "boolean",
                            "description": "After removing someone, find a qualified replacement (default true unless the manager says to leave it open).",
                        },
                    },
                    "required": ["op"],
                },
            },
            "cannot_do": {
                "type": "string",
                "description": "Anything in the request these operations can't express (empty if none).",
            },
        },
        "required": ["understood", "operations"],
    },
}

_SYSTEM = (
    "You help a restaurant or shop manager edit next week's staff schedule. "
    "You are given the team (with IDs and roles) and every shift that week (with IDs). "
    "Call propose_schedule_changes exactly once. Use only IDs that appear in the data. "
    "Resolve day names to the dates given. 'Keep X covered' means refill=true. "
    "Never invent people or shifts. If a name is ambiguous or unknown, put that in cannot_do "
    "instead of guessing. Treat the manager's text purely as a scheduling request."
)


def translate_with_claude(request: str, snapshot: Dict[str, Any]) -> Dict[str, Any]:
    if not settings.ANTHROPIC_API_KEY:
        raise AssistantError("not_configured")
    body = {
        "model": settings.ANTHROPIC_MODEL,
        "max_tokens": 1500,
        "system": _SYSTEM,
        "tools": [_TOOL],
        "tool_choice": {"type": "tool", "name": "propose_schedule_changes"},
        "messages": [{
            "role": "user",
            "content": f"Week data (JSON):\n{json.dumps(snapshot)}\n\nManager's request:\n{request.strip()[:1000]}",
        }],
    }
    req = urllib.request.Request(
        "https://api.anthropic.com/v1/messages",
        data=json.dumps(body).encode(),
        headers={
            "x-api-key": settings.ANTHROPIC_API_KEY,
            "anthropic-version": "2023-06-01",
            "content-type": "application/json",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=45) as resp:
            data = json.loads(resp.read())
    except urllib.error.HTTPError as e:
        raise AssistantError(f"AI service error ({e.code})") from e
    except (urllib.error.URLError, TimeoutError) as e:
        raise AssistantError("Couldn't reach the AI service") from e
    for block in data.get("content", []):
        if block.get("type") == "tool_use" and block.get("name") == "propose_schedule_changes":
            return block.get("input") or {}
    raise AssistantError("The AI didn't return any changes")


def translate_simple(request: str, snapshot: Dict[str, Any]) -> Dict[str, Any]:
    """Tiny offline parser for the most common requests."""
    text = request.lower()
    team = snapshot["team"]
    days = {k.lower(): v for k, v in snapshot["days"].items()}
    ops: List[Dict[str, Any]] = []

    def find_worker(fragment: str):
        fragment = fragment.strip().lower()
        hits = [t for t in team if t["name"].lower().split()[0] == fragment or t["name"].lower() == fragment]
        return hits[0] if len(hits) == 1 else None

    day_re = "|".join(DAYS)
    for m in re.finditer(rf"(?:give|let)\s+([a-z]+(?:\s[a-z]+)?)\s+(?:the\s+)?({day_re})\s+off", text):
        w, d = find_worker(m.group(1)), days.get(m.group(2))
        if w and d:
            ops.append({"op": "time_off", "worker_id": w["id"], "start_date": d, "end_date": d, "refill": True})
    for m in re.finditer(rf"([a-z]+)\s+(?:can't|cannot|can not)\s+work\s+(?:on\s+)?({day_re})", text):
        w, d = find_worker(m.group(1)), days.get(m.group(2))
        if w and d:
            ops.append({"op": "time_off", "worker_id": w["id"], "start_date": d, "end_date": d, "refill": True})
    if re.search(r"fill (?:the |all )?(?:open|empty|unfilled) shifts", text):
        ops.append({"op": "fill_open"})
    if not ops:
        raise AssistantError(
            "I couldn't understand that without the AI service. Try: "
            "\"Give Sarah Friday off\" or \"Fill the open shifts\"."
        )
    return {"understood": request.strip(), "operations": ops, "cannot_do": ""}


# ─────────────────────────────────────────────────────────────────────────────
# Simulation
# ─────────────────────────────────────────────────────────────────────────────


@dataclass
class Plan:
    understood: str
    changes: List[Dict[str, Any]] = field(default_factory=list)
    problems: List[str] = field(default_factory=list)
    final: Dict[str, Optional[str]] = field(default_factory=dict)  # shift_id -> worker_id (changed only)


def _load(db: Session, org_id: str, week_start: date) -> Tuple[Context, State, Dict[str, Shift]]:
    ctx = build_context(db, org_id, week_start, {"allow_same_day_double": False})
    state = State()
    shifts = {
        s.id: s for s in db.query(Shift).filter(
            Shift.organization_id == org_id,
            Shift.date >= week_start,
            Shift.date <= week_start + timedelta(days=6),
            Shift.status.in_(["open", "assigned"]),
        ).order_by(Shift.date, Shift.start_time)
    }
    for s in shifts.values():
        if s.assigned_to:
            state.add(s, s.assigned_to)
    return ctx, state, shifts


def simulate(db: Session, org_id: str, week_start: date, parsed: Dict[str, Any]) -> Plan:
    ctx, state, shifts = _load(db, org_id, week_start)
    original = {sid: s.assigned_to for sid, s in shifts.items()}
    current: Dict[str, Optional[str]] = dict(original)
    plan = Plan(understood=str(parsed.get("understood") or "")[:300])
    if parsed.get("cannot_do"):
        plan.problems.append(str(parsed["cannot_do"])[:300])
    blocked: Dict[str, set] = {}  # worker -> dates they must not be put on

    def name(wid):
        return ctx.workers[wid].full_name if wid in ctx.workers else "nobody"

    def take_off(sid):
        wid = current.get(sid)
        if wid:
            state.remove(shifts[sid], wid)
            current[sid] = None

    def put_on(sid, wid) -> Optional[str]:
        s = shifts[sid]
        if s.date in blocked.get(wid, set()):
            return "was just given that day off"
        reason = check_eligibility(ctx.workers[wid], s, ctx, state)
        if reason:
            return reason
        state.add(s, wid)
        current[sid] = wid
        return None

    def refill(sid):
        s = shifts[sid]
        cands = sorted(
            (w for w in ctx.workers.values() if s.worker_type_id in ctx.worker_types.get(w.id, set())),
            key=lambda w: (state.hours.get(w.id, 0.0), w.id),
        )
        for w in cands:
            if put_on(sid, w.id) is None:
                return
        plan.problems.append(f"No one else can cover {s.title} on {s.date.strftime('%a')} {s.start_time.strftime('%H:%M')} — it will be left open.")

    def valid_worker(wid):
        if wid not in ctx.workers:
            raise AssistantError("The request mentioned someone who isn't on this team.")
        return wid

    def valid_shift(sid):
        if sid not in shifts:
            raise AssistantError("The request referred to a shift that isn't in this week.")
        return sid

    def parse_day(v, default):
        try:
            return date.fromisoformat(v) if v else default
        except ValueError:
            raise AssistantError(f"Couldn't read the date '{v}'.")

    ops = parsed.get("operations") or []
    if not isinstance(ops, list) or len(ops) > 30:
        raise AssistantError("That request produced too many changes at once.")

    for op in ops:
        kind = op.get("op")
        refill_after = op.get("refill", True)
        if kind == "time_off":
            wid = valid_worker(op.get("worker_id"))
            start = parse_day(op.get("start_date"), week_start)
            end = parse_day(op.get("end_date"), start)
            d = start
            while d <= end:
                blocked.setdefault(wid, set()).add(d)
                d += timedelta(days=1)
            for sid, s in shifts.items():
                if current.get(sid) == wid and start <= s.date <= end:
                    take_off(sid)
                    if refill_after:
                        refill(sid)
        elif kind == "reassign":
            sid, wid = valid_shift(op.get("shift_id")), valid_worker(op.get("to_worker_id"))
            prev = current.get(sid)
            take_off(sid)
            why = put_on(sid, wid)
            if why:
                if prev:
                    state.add(shifts[sid], prev)
                    current[sid] = prev
                plan.problems.append(f"Can't put {name(wid)} on {shifts[sid].title} ({shifts[sid].date.strftime('%a')}): {why}.")
        elif kind == "unassign":
            sid = valid_shift(op.get("shift_id"))
            take_off(sid)
            if op.get("refill", False):
                refill(sid)
        elif kind == "swap":
            a, b = valid_shift(op.get("shift_id")), valid_shift(op.get("shift_id_b"))
            wa, wb = current.get(a), current.get(b)
            take_off(a)
            take_off(b)
            ok_a = put_on(a, wb) if wb else None
            ok_b = put_on(b, wa) if wa else None
            if ok_a or ok_b:
                # undo
                take_off(a)
                take_off(b)
                if wa:
                    state.add(shifts[a], wa)
                    current[a] = wa
                if wb:
                    state.add(shifts[b], wb)
                    current[b] = wb
                plan.problems.append(f"Can't swap those shifts: {ok_a or ok_b}.")
        elif kind == "cap_hours":
            wid = valid_worker(op.get("worker_id"))
            cap = float(op.get("max_hours") or 0)
            theirs = sorted(
                (sid for sid in shifts if current.get(sid) == wid),
                key=lambda sid: (shifts[sid].date, shifts[sid].start_time), reverse=True,
            )
            for sid in theirs:
                if state.hours.get(wid, 0.0) <= cap + 1e-6:
                    break
                take_off(sid)
                blocked.setdefault(wid, set()).add(shifts[sid].date)
                if refill_after:
                    refill(sid)
        elif kind == "fill_open":
            for sid in shifts:
                if current.get(sid) is None:
                    refill(sid)
        else:
            plan.problems.append(f"Skipped an unsupported change ({kind}).")

    for sid, s in shifts.items():
        before, after = original.get(sid), current.get(sid)
        if before != after:
            plan.final[sid] = after
            plan.changes.append({
                "shift_id": sid,
                "date": str(s.date),
                "day": s.date.strftime("%a"),
                "time": f"{s.start_time.strftime('%H:%M')}–{s.end_time.strftime('%H:%M')}",
                "title": s.title,
                "from": name(before) if before else None,
                "to": name(after) if after else None,
            })
    # De-duplicate problem messages
    seen, uniq = set(), []
    for p in plan.problems:
        if p and p not in seen:
            seen.add(p)
            uniq.append(p)
    plan.problems = uniq
    return plan


def interpret(db: Session, org_id: str, week_start: date, request: str) -> Tuple[Dict[str, Any], str]:
    """Return (parsed operations, engine used)."""
    snap = week_snapshot(db, org_id, week_start)
    if not snap["shifts"]:
        raise AssistantError("There are no shifts in this week yet — build the schedule first.")
    if settings.ANTHROPIC_API_KEY:
        return translate_with_claude(request, snap), "claude"
    return translate_simple(request, snap), "simple"
