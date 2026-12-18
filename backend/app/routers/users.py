import secrets
import string
from datetime import datetime, timedelta
from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.core.security import get_password_hash, verify_password
from app.dependencies import get_current_user, require_manager, require_permission
from app.models.password_reset import PasswordResetToken
from app.models.user import User
from app.models.user import DEFAULT_NOTIFICATION_PREFERENCES
from app.models.worker_type import WorkerType
from app.models.user_worker_type import UserWorkerType
from app.schemas.user import UserCreate, UserResponse, UserSelfUpdate, UserSummary, UserUpdate, PasswordChange
from app.services.org_guard import ensure_in_org
from app.services.email_service import send_welcome_email
from app.services.audit_service import log_action
from app.core.time import utcnow

router = APIRouter()


def _enrich_user(user: User) -> dict:
    # Collect all worker types from the join table
    wt_ids = []
    wt_names = []
    wt_colors = []
    for assoc in (user.worker_types_assoc or []):
        wt = assoc.worker_type
        if wt:
            wt_ids.append(wt.id)
            wt_names.append(wt.name)
            wt_colors.append(wt.color)

    # Backward compat: primary worker type from the legacy column
    primary_wt_name = user.worker_type_rel.name if user.worker_type_rel else None
    primary_wt_color = user.worker_type_rel.color if user.worker_type_rel else None

    # If user has join-table entries but no legacy column, use the first one
    if not primary_wt_name and wt_names:
        primary_wt_name = wt_names[0]
        primary_wt_color = wt_colors[0] if wt_colors else None

    data = {
        "id": user.id,
        "email": user.email,
        "first_name": user.first_name,
        "last_name": user.last_name,
        "full_name": user.full_name,
        "phone": user.phone,
        "role": user.role,
        "worker_type_id": user.worker_type_id or (wt_ids[0] if wt_ids else None),
        "worker_type_name": primary_wt_name,
        "worker_type_color": primary_wt_color,
        "worker_type_ids": wt_ids,
        "worker_type_names": wt_names,
        "worker_type_colors": wt_colors,
        "hourly_rate": user.hourly_rate,
        "max_hours_per_week": user.max_hours_per_week,
        "min_hours_per_week": user.min_hours_per_week,
        "seniority_date": user.seniority_date,
        "organization_id": user.organization_id,
        "is_active": user.is_active,
        "is_schedulable": user.is_schedulable,
        "notification_preferences": {**DEFAULT_NOTIFICATION_PREFERENCES, **(user.notification_preferences or {})},
        "custom_role_id": user.custom_role_id,
        "custom_role": {
            "id": user.custom_role.id,
            "name": user.custom_role.name,
            "color": user.custom_role.color,
            "rank": user.custom_role.rank,
            "can_manage_schedule": user.custom_role.can_manage_schedule,
            "can_manage_employees": user.custom_role.can_manage_employees,
            "can_approve_requests": user.custom_role.can_approve_requests,
            "can_view_reports": user.custom_role.can_view_reports,
            "can_manage_settings": user.custom_role.can_manage_settings,
            "can_manage_billing": user.custom_role.can_manage_billing,
        } if user.custom_role else None,
        "created_at": user.created_at,
    }
    return data


# Roles an org member may hand out. "admin" is the platform super-admin and can
# never be created or assigned through these endpoints.
_ASSIGNABLE_ROLES = {
    "owner": {"worker", "manager", "owner"},
    "manager": {"worker", "manager"},
}


def _check_role_change(current_user: User, new_role: str, target: User = None) -> None:
    allowed = _ASSIGNABLE_ROLES.get(current_user.role, {"worker"})
    if new_role not in allowed:
        raise HTTPException(status_code=403, detail=f"You can't give someone the '{new_role}' role")
    if target is not None and target.role in ("owner", "admin") and current_user.role != "owner":
        raise HTTPException(status_code=403, detail="Only an owner can change an owner's account")


@router.get("/me")
def get_me(current_user: User = Depends(get_current_user)):
    return _enrich_user(current_user)


@router.put("/me")
def update_me(
    payload: UserSelfUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(current_user, field, value)
    db.commit()
    db.refresh(current_user)
    return _enrich_user(current_user)


@router.get("/me/preferences")
def get_preferences(current_user: User = Depends(get_current_user)):
    """Return merged notification preferences (defaults + user overrides)."""
    return {**DEFAULT_NOTIFICATION_PREFERENCES, **(current_user.notification_preferences or {})}


@router.put("/me/preferences")
def update_preferences(
    payload: dict,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Partial-update notification preferences."""
    valid_keys = set(DEFAULT_NOTIFICATION_PREFERENCES.keys())
    current = dict(current_user.notification_preferences or {})
    for key, value in payload.items():
        if key in valid_keys:
            current[key] = value
    current_user.notification_preferences = current
    db.commit()
    db.refresh(current_user)
    return {**DEFAULT_NOTIFICATION_PREFERENCES, **current}


@router.put("/me/password")
def change_password(
    payload: PasswordChange,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not verify_password(payload.current_password, current_user.password_hash):
        raise HTTPException(status_code=400, detail="Current password is incorrect")
    if len(payload.new_password) < 6:
        raise HTTPException(status_code=400, detail="New password must be at least 6 characters")
    current_user.password_hash = get_password_hash(payload.new_password)
    db.commit()
    return {"message": "Password updated successfully"}


@router.delete("/me", status_code=status.HTTP_204_NO_CONTENT)
def delete_own_account(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Permanently delete the authenticated user's account and associated data."""
    from app.models.availability import Availability
    from app.models.shift import Shift
    from app.models.time_off import TimeOffRequest
    from app.models.notification import Notification
    from app.models.push_device import PushDevice

    user_id = current_user.id
    org_id = current_user.organization_id

    log_action(
        db, org_id=org_id, user=current_user,
        action="delete_account", entity_type="user", entity_id=user_id,
        description=f"{current_user.full_name} deleted their own account",
    )

    # Unassign shifts rather than delete them (schedule integrity)
    db.query(Shift).filter(Shift.assigned_to == user_id).update(
        {"assigned_to": None, "status": "open"}, synchronize_session=False
    )

    # Remove personal data
    db.query(Availability).filter(Availability.user_id == user_id).delete(synchronize_session=False)
    db.query(TimeOffRequest).filter(TimeOffRequest.user_id == user_id).delete(synchronize_session=False)
    db.query(Notification).filter(Notification.user_id == user_id).delete(synchronize_session=False)
    db.query(PushDevice).filter(PushDevice.user_id == user_id).delete(synchronize_session=False)

    # Delete the user record
    db.delete(current_user)
    db.commit()


@router.get("/", response_model=List[dict])
def list_users(
    current_user: User = Depends(require_manager),
    db: Session = Depends(get_db),
):
    users = (
        db.query(User)
        .filter(User.organization_id == current_user.organization_id)
        .all()
    )
    return [_enrich_user(u) for u in users]


@router.post("/", status_code=status.HTTP_201_CREATED)
def create_user(
    payload: UserCreate,
    current_user: User = Depends(require_permission("can_manage_employees")),
    db: Session = Depends(get_db),
):
    """Manager creates a worker account directly."""
    _check_role_change(current_user, payload.role or "worker")
    ensure_in_org(
        db, current_user.organization_id,
        worker_type_ids=[payload.worker_type_id] + list(payload.worker_type_ids or []),
    )
    if db.query(User).filter(User.email == payload.email).first():
        raise HTTPException(status_code=400, detail="Email already registered")

    password = payload.password or ''.join(secrets.choice(string.ascii_letters + string.digits) for _ in range(16))
    # is_schedulable defaults to True for all roles; caller can set it explicitly
    schedulable = payload.is_schedulable if payload.is_schedulable is not None else True
    user = User(
        email=payload.email,
        password_hash=get_password_hash(password),
        first_name=payload.first_name,
        last_name=payload.last_name,
        phone=payload.phone,
        role=payload.role,
        is_schedulable=schedulable,
        worker_type_id=payload.worker_type_id,
        hourly_rate=payload.hourly_rate,
        max_hours_per_week=payload.max_hours_per_week,
        min_hours_per_week=payload.min_hours_per_week,
        seniority_date=payload.seniority_date,
        organization_id=current_user.organization_id,
    )
    db.add(user)
    db.flush()

    # Sync worker type associations (many-to-many)
    wt_ids = payload.worker_type_ids or ([payload.worker_type_id] if payload.worker_type_id else [])
    for wt_id in wt_ids:
        if wt_id:
            db.add(UserWorkerType(user_id=user.id, worker_type_id=wt_id))
    # Keep legacy column in sync with first type
    if wt_ids and not user.worker_type_id:
        user.worker_type_id = wt_ids[0]

    db.commit()
    db.refresh(user)

    # Create a password reset token so the employee can set their own password
    token = secrets.token_urlsafe(48)
    reset = PasswordResetToken(
        user_id=user.id,
        token=token,
        expires_at=utcnow() + timedelta(hours=72),  # 3 days for welcome
    )
    db.add(reset)
    db.commit()

    # Send welcome email with set-password link
    org_name = current_user.organization.name if current_user.organization else "your team"
    reset_url = f"{settings.FRONTEND_URL}/reset-password?token={token}"
    send_welcome_email(user.email, user.first_name, org_name, reset_url)

    log_action(
        db, org_id=current_user.organization_id, user=current_user,
        action="create", entity_type="employee", entity_id=user.id,
        description=f"{current_user.full_name} created employee '{user.first_name} {user.last_name}'",
    )
    db.commit()

    return _enrich_user(user)


@router.put("/{user_id}")
def update_user(
    user_id: str,
    payload: UserUpdate,
    current_user: User = Depends(require_permission("can_manage_employees")),
    db: Session = Depends(get_db),
):
    user = db.query(User).filter(
        User.id == user_id, User.organization_id == current_user.organization_id
    ).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    changes = payload.model_dump(exclude_unset=True)

    if user.role in ("owner", "admin") and current_user.role != "owner":
        raise HTTPException(status_code=403, detail="Only an owner can change an owner's account")
    # Only owners can change roles, and never to platform admin
    if "role" in changes:
        if current_user.role != "owner":
            changes.pop("role")
        else:
            _check_role_change(current_user, changes["role"], user)
    ensure_in_org(
        db, current_user.organization_id,
        worker_type_ids=[changes.get("worker_type_id")] + list(changes.get("worker_type_ids") or []),
        custom_role_ids=[changes.get("custom_role_id")],
    )

    # custom_role_id="" means "clear" — treat as None
    if "custom_role_id" in changes and changes["custom_role_id"] == "":
        changes["custom_role_id"] = None

    # Handle worker_type_ids separately
    wt_ids = changes.pop("worker_type_ids", None)

    for field, value in changes.items():
        setattr(user, field, value)

    # Sync the many-to-many join table if worker_type_ids was provided
    if wt_ids is not None:
        db.query(UserWorkerType).filter(UserWorkerType.user_id == user_id).delete(synchronize_session=False)
        for wt_id in wt_ids:
            if wt_id:
                db.add(UserWorkerType(user_id=user_id, worker_type_id=wt_id))
        # Keep legacy column in sync
        user.worker_type_id = wt_ids[0] if wt_ids else None

    log_action(
        db, org_id=current_user.organization_id, user=current_user,
        action="update", entity_type="employee", entity_id=user_id,
        description=f"{current_user.full_name} updated employee '{user.first_name} {user.last_name}'",
        details={"fields": list(changes.keys())},
    )
    db.commit()
    db.refresh(user)
    return _enrich_user(user)


@router.delete("/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
def deactivate_user(
    user_id: str,
    current_user: User = Depends(require_permission("can_manage_employees")),
    db: Session = Depends(get_db),
):
    user = db.query(User).filter(
        User.id == user_id, User.organization_id == current_user.organization_id
    ).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    if user.id == current_user.id:
        raise HTTPException(status_code=400, detail="You can't deactivate your own account here")
    if user.role in ("owner", "admin") and current_user.role != "owner":
        raise HTTPException(status_code=403, detail="Only an owner can deactivate an owner")
    log_action(
        db, org_id=current_user.organization_id, user=current_user,
        action="deactivate", entity_type="employee", entity_id=user_id,
        description=f"{current_user.full_name} deactivated employee '{user.first_name} {user.last_name}'",
    )
    user.is_active = False
    db.commit()
