"""Organization scheduling rules + weekly labour-law compliance check."""

import re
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


# Store opening hours per weekday ("0" = Monday). A day is {"closed": bool, "open": "HH:MM", "close": "HH:MM"};
# a close at or before the open means the store closes after midnight. Days left out are "not set".
_HHMM = re.compile(r"^([01]\d|2[0-3]):[0-5]\d$")


def get_store_hours(org_settings: Optional[dict]) -> Dict[str, Any]:
    saved = (org_settings or {}).get("store_hours") or {}
    return {str(d): saved.get(str(d)) for d in range(7)}


def _validate_store_hours(incoming: Dict[str, Any]) -> Dict[str, Any]:
    out: Dict[str, Any] = {}
    for key, day in incoming.items():
        if key not in {str(d) for d in range(7)}:
            raise HTTPException(status_code=422, detail=f"Store hours: unknown day '{key}' (use 0 for Monday to 6 for Sunday)")
        if day is None:
            continue
        if day.get("closed"):
            out[key] = {"closed": True, "open": None, "close": None}
            continue
        open_, close = day.get("open"), day.get("close")
        if not (isinstance(open_, str) and _HHMM.match(open_) and isinstance(close, str) and _HHMM.match(close)):
            raise HTTPException(status_code=422, detail="Store hours need an opening and closing time (HH:MM) for each open day")
        if open_ == close:
            raise HTTPException(status_code=422, detail="Store hours: opening and closing times can't be the same")
        out[key] = {"closed": False, "open": open_, "close": close}
    return out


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
        "store_hours": get_store_hours(org.settings),
        # Labour hours the owner plans to schedule per week (Manager · Today "Hours vs budget"); None = not set.
        "weekly_hours_budget": (org.settings or {}).get("weekly_hours_budget"),
        "minimum_wage_today": lr.minimum_wage_on(date.today(), lr.get_rules(org.settings)),
    }


class SchedulingSettingsUpdate(BaseModel):
    labour_rules: Optional[Dict[str, Any]] = None
    swap_rules: Optional[Dict[str, Any]] = None
    availability_rules: Optional[Dict[str, Any]] = None
    store_hours: Optional[Dict[str, Any]] = None  # replaces all days at once
    # A positive number of hours; 0 clears it.
    weekly_hours_budget: Optional[float] = None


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
    if payload.weekly_hours_budget is not None:
        if payload.weekly_hours_budget < 0 or payload.weekly_hours_budget > 10000:
            raise HTTPException(status_code=422, detail="Weekly hours budget must be between 0 and 10,000 hours")
        if payload.weekly_hours_budget == 0:
            settings.pop("weekly_hours_budget", None)
        else:
            settings["weekly_hours_budget"] = payload.weekly_hours_budget
    if payload.store_hours is not None:
        settings["store_hours"] = _validate_store_hours(payload.store_hours)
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
