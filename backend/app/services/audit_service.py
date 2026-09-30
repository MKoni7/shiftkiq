import json
from typing import Optional

from sqlalchemy.orm import Session

from app.models.audit_log import AuditLog
from app.models.user import User


def log_action(
    db: Session,
    *,
    org_id: str,
    user: User,
    action: str,
    entity_type: str,
    entity_id: Optional[str] = None,
    description: str,
    details: Optional[dict] = None,
) -> AuditLog:
    """Create a single audit log entry."""
    entry = AuditLog(
        organization_id=org_id,
        user_id=user.id,
        user_name=user.full_name,
        action=action,
        entity_type=entity_type,
        entity_id=entity_id,
        description=description,
        details=json.dumps(details) if details else None,
    )
    db.add(entry)
    # Don't commit here — let the caller commit as part of the same transaction
    return entry
