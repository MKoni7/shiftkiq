"""Make sure IDs sent by a client belong to the caller's organization."""

from typing import Iterable, Optional

from fastapi import HTTPException
from sqlalchemy.orm import Session


def ensure_in_org(
    db: Session,
    org_id: str,
    *,
    worker_type_ids: Iterable[Optional[str]] = (),
    user_ids: Iterable[Optional[str]] = (),
    schedule_id: Optional[str] = None,
    template_id: Optional[str] = None,
    custom_role_ids: Iterable[Optional[str]] = (),
) -> None:
    from app.models.custom_role import CustomRole
    from app.models.schedule import ScheduleDraft
    from app.models.shift_template import ShiftTemplate
    from app.models.user import User
    from app.models.worker_type import WorkerType

    def _check(model, ids, label):
        ids = {i for i in ids if i}
        if not ids:
            return
        found = db.query(model.id).filter(model.id.in_(ids), model.organization_id == org_id).count()
        if found != len(ids):
            raise HTTPException(status_code=400, detail=f"Unknown {label} for your organization")

    _check(WorkerType, worker_type_ids, "role")
    _check(User, user_ids, "employee")
    _check(ScheduleDraft, [schedule_id], "schedule")
    _check(ShiftTemplate, [template_id], "shift template")
    _check(CustomRole, custom_role_ids, "privilege level")
