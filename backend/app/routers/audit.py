import re
from datetime import date
import json
from typing import Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.dependencies import require_manager
from app.models.audit_log import AuditLog
from app.models.user import User

router = APIRouter()


_ISO_DATE = re.compile(r"\b(\d{4})-(\d{2})-(\d{2})\b")


def _summary(log: AuditLog) -> str:
    """The description as a short sentence for activity feeds: actor by first name, dates as "Oct 17"."""
    text = log.description or ""
    if log.user_name and text.startswith(log.user_name):
        text = log.user_name.split(" ")[0] + text[len(log.user_name):]
    if text.count("'") == 2:
        text = text.replace("'", "")
    text = _ISO_DATE.sub(lambda m: date(int(m[1]), int(m[2]), int(m[3])).strftime("%b ") + str(int(m[3])), text)
    # "Oct 17 – Oct 17" → "Oct 17"
    return re.sub(r"(\w{3} \d{1,2}) – \1\b", r"\1", text)


@router.get("/")
def list_audit_logs(
    entity_type: Optional[str] = Query(None),
    action: Optional[str] = Query(None),
    limit: int = Query(50, le=200),
    offset: int = Query(0),
    current_user: User = Depends(require_manager),
    db: Session = Depends(get_db),
):
    q = db.query(AuditLog).filter(
        AuditLog.organization_id == current_user.organization_id,
    )
    if entity_type:
        q = q.filter(AuditLog.entity_type == entity_type)
    if action:
        q = q.filter(AuditLog.action == action)

    total = q.count()
    logs = q.order_by(AuditLog.created_at.desc()).offset(offset).limit(limit).all()

    return {
        "total": total,
        "logs": [
            {
                "id": log.id,
                "user_id": log.user_id,
                "user_name": log.user_name,
                "action": log.action,
                "entity_type": log.entity_type,
                "entity_id": log.entity_id,
                "description": log.description,
                "summary": _summary(log),
                "details": json.loads(log.details) if log.details else None,
                "created_at": log.created_at,
            }
            for log in logs
        ],
    }
