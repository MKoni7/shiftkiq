"""Organization scheduling rules + weekly labour-law compliance check."""

from datetime import date, timedelta
from typing import Any, Dict, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.dependencies import get_current_user, require_manager, require_permission
from app.models.organization import Organization
from app.models.shift import Shift
from app.models.user import User
from app.services import labour_rules as lr
from app.services.audit_service import log_action

router = APIRouter()

DEFAULT_SWAP_RULES: Dict[str, Any] = {
    # Only notify teammates who could actually take the shift
    "notify_only_eligible": True,
    # Approve automatically when every check passes
    "auto_approve": False,
    "auto_approve_same_role_only": True,   # always true in practice — role is required
    "auto_approve_no_overtime": True,      # taker stays under the overtime line
    "auto_approve_min_hours_notice": 12,   # shift must start at least this many hours away
}

DEFAULT_AVAILABILITY_RULES: Dict[str, Any] = {
    "lock_days": 14,            # changes only apply to dates at least this far away
    "reminder_days_before_end": 14,
}


def get_swap_rules(org_settings: Optional[dict]) -> Dict[str, Any]:
    out = dict(DEFAULT_SWAP_RULES)
    out.update({k: v for k, v in ((org_settings or {}).get("swap_rules") or {}).items() if k in out})
    return out


def get_availability_rules(org_settings: Optional[dict]) -> Dict[str, Any]:
    out = dict(DEFAULT_AVAILABILITY_RULES)
    out.update({k: v for k, v in ((org_settings or {}).get("availability_rules") or {}).items() if k in out})
    return out


def _org(db: Session, user: User) -> Organization:
    org = db.query(Organization).filter(Organization.id == user.organization_id).first()
    if not org:
        raise HTTPException(status_code=404, detail="Organization not found")
    return org


@router.get("/scheduling")
def get_scheduling_settings(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    org = _org(db, current_user)
    return {
        "labour_rules": lr.get_rules(org.settings),
        "swap_rules": get_swap_rules(org.settings),
        "availability_rules": get_availability_rules(org.settings),
        "minimum_wage_today": lr.minimum_wage_on(date.today(), lr.get_rules(org.settings)),
    }


class SchedulingSettingsUpdate(BaseModel):
    labour_rules: Optional[Dict[str, Any]] = None
    swap_rules: Optional[Dict[str, Any]] = None
    availability_rules: Optional[Dict[str, Any]] = None


@router.put("/scheduling")
def update_scheduling_settings(
    payload: SchedulingSettingsUpdate,
    current_user: User = Depends(require_permission("can_manage_settings")),
    db: Session = Depends(get_db),
):
    org = _org(db, current_user)
    settings = dict(org.settings or {})
    for key, defaults in (
        ("labour_rules", lr.DEFAULT_LABOUR_RULES),
        ("swap_rules", DEFAULT_SWAP_RULES),
        ("availability_rules", DEFAULT_AVAILABILITY_RULES),
    ):
        incoming = getattr(payload, key)
        if incoming is None:
            continue
        merged = dict(settings.get(key) or {})
        merged.update({k: v for k, v in incoming.items() if k in defaults})
        settings[key] = merged
    org.settings = settings
    log_action(
        db, org_id=org.id, user=current_user,
        action="update", entity_type="organization", entity_id=org.id,
        description=f"{current_user.full_name} updated scheduling rules",
    )
    db.commit()
    return get_scheduling_settings(current_user, db)


@router.get("/compliance")
def week_compliance(
    week_start: date,
    current_user: User = Depends(require_manager),
    db: Session = Depends(get_db),
):
    """Labour-law check for everything assigned in a week."""
    week_start = week_start - timedelta(days=week_start.weekday())
    org = _org(db, current_user)
    shifts = db.query(Shift).filter(
        Shift.organization_id == org.id,
        Shift.date >= week_start,
        Shift.date <= week_start + timedelta(days=6),
    ).all()
    workers = {
        u.id: u for u in db.query(User).filter(User.organization_id == org.id).all()
    }
    return lr.compliance_report(shifts, workers, lr.get_rules(org.settings), week_start)
