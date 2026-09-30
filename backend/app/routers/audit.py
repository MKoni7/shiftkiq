import json
from typing import Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.dependencies import require_manager
from app.models.audit_log import AuditLog
from app.models.user import User

router = APIRouter()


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
                "details": json.loads(log.details) if log.details else None,
                "created_at": log.created_at,
            }
            for log in logs
        ],
    }
