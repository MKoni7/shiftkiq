"""Plain-language schedule edits: preview, then apply."""

from datetime import date, timedelta
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.dependencies import require_permission
from app.models.schedule import ScheduleDraft
from app.models.shift import Shift
from app.models.user import User
from app.services import schedule_assistant as sa
from app.services.audit_service import log_action
from app.services.notification_service import create_notification

router = APIRouter()


class PreviewIn(BaseModel):
    week_start: date
    request: str = Field(min_length=3, max_length=1000)


class ApplyIn(BaseModel):
    week_start: date
    understood: str = ""
    operations: List[Dict[str, Any]]


def _monday(d: date) -> date:
    return d - timedelta(days=d.weekday())


@router.get("/status")
def assistant_status(current_user: User = Depends(require_permission("can_manage_schedule"))):
    return {
        "ai_enabled": bool(settings.ANTHROPIC_API_KEY),
        "examples": [
            "Give Sarah Friday off and keep the grill covered",
            "Ben can't work Saturday",
            "Swap Ann's Tuesday close with Ben's Wednesday close",
            "Keep Omar under 30 hours this week",
            "Fill the open shifts",
        ],
    }


@router.post("/preview")
def preview(
    payload: PreviewIn,
    current_user: User = Depends(require_permission("can_manage_schedule")),
    db: Session = Depends(get_db),
):
    week = _monday(payload.week_start)
    try:
        parsed, engine = sa.interpret(db, current_user.organization_id, week, payload.request)
        plan = sa.simulate(db, current_user.organization_id, week, parsed)
    except sa.AssistantError as e:
        raise HTTPException(status_code=400, detail=str(e))
    return {
        "engine": engine,
        "understood": plan.understood,
        "operations": parsed.get("operations", []),
        "changes": plan.changes,
        "problems": plan.problems,
    }


@router.post("/apply")
def apply(
    payload: ApplyIn,
    current_user: User = Depends(require_permission("can_manage_schedule")),
    db: Session = Depends(get_db),
):
    week = _monday(payload.week_start)
    try:
        plan = sa.simulate(
            db, current_user.organization_id, week,
            {"understood": payload.understood, "operations": payload.operations},
        )
    except sa.AssistantError as e:
        raise HTTPException(status_code=400, detail=str(e))
    if not plan.final:
        return {"applied": 0, "changes": [], "problems": plan.problems}

    published = db.query(ScheduleDraft).filter(
        ScheduleDraft.organization_id == current_user.organization_id,
        ScheduleDraft.week_start == week,
        ScheduleDraft.status == "published",
    ).first() is not None

    touched_workers = set()
    for sid, wid in plan.final.items():
        s = db.query(Shift).filter(Shift.id == sid, Shift.organization_id == current_user.organization_id).first()
        if not s:
            continue
        if s.assigned_to:
            touched_workers.add(s.assigned_to)
        s.assigned_to = wid
        s.status = "assigned" if wid else "open"
        if wid:
            touched_workers.add(wid)

    if published:
        for wid in touched_workers:
            create_notification(
                db, user_id=wid, title="Your schedule changed",
                message="Your shifts for the week of "
                        f"{week.strftime('%b')} {week.day} were updated. Check My Schedule.",
                notif_type="shift_updated", meta={"week_start": str(week)},
            )

    log_action(
        db, org_id=current_user.organization_id, user=current_user,
        action="assistant_edit", entity_type="schedule", entity_id=str(week),
        description=f"{current_user.full_name} used the assistant: {plan.understood[:150]} ({len(plan.changes)} change(s))",
        details={"changes": plan.changes},
    )
    db.commit()
    return {"applied": len(plan.changes), "changes": plan.changes, "problems": plan.problems}
