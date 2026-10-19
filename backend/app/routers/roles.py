"""Custom privilege roles — CRUD for org owners."""

from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.dependencies import get_current_user, require_owner, require_manager
from app.models.custom_role import CustomRole
from app.models.user import User
from app.services.audit_service import log_action

router = APIRouter()


def _enrich(cr: CustomRole) -> dict:
    return {
        "id": cr.id,
        "organization_id": cr.organization_id,
        "name": cr.name,
        "description": cr.description,
        "color": cr.color,
        "rank": cr.rank,
        "can_manage_schedule": cr.can_manage_schedule,
        "can_manage_employees": cr.can_manage_employees,
        "can_approve_requests": cr.can_approve_requests,
        "can_view_reports": cr.can_view_reports,
        "can_manage_settings": cr.can_manage_settings,
        "can_manage_billing": cr.can_manage_billing,
        "created_at": cr.created_at.isoformat() if cr.created_at else None,
    }


@router.get("/")
def list_roles(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Any authenticated org member can view custom roles."""
    roles = db.query(CustomRole).filter(
        CustomRole.organization_id == current_user.organization_id
    ).order_by(CustomRole.rank, CustomRole.created_at, CustomRole.id).all()
    return [_enrich(r) for r in roles]


@router.post("/", status_code=status.HTTP_201_CREATED)
def create_role(
    payload: dict,
    current_user: User = Depends(require_manager),
    db: Session = Depends(get_db),
):
    name = payload.get("name", "").strip()
    if not name:
        raise HTTPException(status_code=422, detail="Name is required")

    # Prevent duplicate names within the org
    existing = db.query(CustomRole).filter(
        CustomRole.organization_id == current_user.organization_id,
        CustomRole.name == name,
    ).first()
    if existing:
        raise HTTPException(status_code=400, detail="A role with this name already exists")

    last_rank = db.query(func.max(CustomRole.rank)).filter(
        CustomRole.organization_id == current_user.organization_id
    ).scalar() or 0

    role = CustomRole(
        organization_id=current_user.organization_id,
        name=name,
        rank=last_rank + 1,
        description=payload.get("description"),
        color=payload.get("color", "#6366f1"),
        can_manage_schedule=bool(payload.get("can_manage_schedule", False)),
        can_manage_employees=bool(payload.get("can_manage_employees", False)),
        can_approve_requests=bool(payload.get("can_approve_requests", False)),
        can_view_reports=bool(payload.get("can_view_reports", False)),
        can_manage_settings=bool(payload.get("can_manage_settings", False)),
        can_manage_billing=bool(payload.get("can_manage_billing", False)),
    )
    db.add(role)
    log_action(
        db, org_id=current_user.organization_id, user=current_user,
        action="create", entity_type="custom_role", entity_id=role.id,
        description=f"{current_user.full_name} created custom role '{name}'",
    )
    db.commit()
    db.refresh(role)
    return _enrich(role)


@router.put("/reorder")
def reorder_roles(
    payload: dict,
    current_user: User = Depends(require_owner),
    db: Session = Depends(get_db),
):
    """Set the order of every privilege level: `{"ids": [highest, ..., lowest]}`."""
    ids = payload.get("ids")
    roles = db.query(CustomRole).filter(
        CustomRole.organization_id == current_user.organization_id
    ).all()
    if not isinstance(ids, list) or len(ids) != len(set(ids)) or set(ids) != {r.id for r in roles}:
        raise HTTPException(status_code=422, detail="Send every privilege level exactly once")

    by_id = {r.id: r for r in roles}
    for position, role_id in enumerate(ids, start=1):
        by_id[role_id].rank = position

    log_action(
        db, org_id=current_user.organization_id, user=current_user,
        action="update", entity_type="custom_role", entity_id=None,
        description=f"{current_user.full_name} reordered privilege levels",
    )
    db.commit()
    return [_enrich(by_id[i]) for i in ids]


@router.put("/{role_id}")
def update_role(
    role_id: str,
    payload: dict,
    current_user: User = Depends(require_owner),
    db: Session = Depends(get_db),
):
    role = db.query(CustomRole).filter(
        CustomRole.id == role_id,
        CustomRole.organization_id == current_user.organization_id,
    ).first()
    if not role:
        raise HTTPException(status_code=404, detail="Role not found")

    bool_fields = (
        "can_manage_schedule", "can_manage_employees", "can_approve_requests",
        "can_view_reports", "can_manage_settings", "can_manage_billing",
    )
    for f in ("name", "description", "color"):
        if f in payload:
            setattr(role, f, payload[f])
    for f in bool_fields:
        if f in payload:
            setattr(role, f, bool(payload[f]))

    log_action(
        db, org_id=current_user.organization_id, user=current_user,
        action="update", entity_type="custom_role", entity_id=role_id,
        description=f"{current_user.full_name} updated custom role '{role.name}'",
    )
    db.commit()
    db.refresh(role)
    return _enrich(role)


@router.delete("/{role_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_role(
    role_id: str,
    current_user: User = Depends(require_owner),
    db: Session = Depends(get_db),
):
    role = db.query(CustomRole).filter(
        CustomRole.id == role_id,
        CustomRole.organization_id == current_user.organization_id,
    ).first()
    if not role:
        raise HTTPException(status_code=404, detail="Role not found")

    # Unassign from all users first
    db.query(User).filter(
        User.organization_id == current_user.organization_id,
        User.custom_role_id == role_id,
    ).update({"custom_role_id": None})

    log_action(
        db, org_id=current_user.organization_id, user=current_user,
        action="delete", entity_type="custom_role", entity_id=role_id,
        description=f"{current_user.full_name} deleted custom role '{role.name}'",
    )
    db.delete(role)
    db.commit()
