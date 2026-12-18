from collections import defaultdict
from datetime import datetime, timedelta
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, EmailStr
from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_password_hash, create_access_token
from app.dependencies import get_current_user
from app.models.organization import Organization
from app.models.schedule import ScheduleDraft
from app.models.shift import Shift
from app.models.shift_swap import ShiftSwapRequest
from app.models.subscription import Subscription
from app.models.system_announcement import SystemAnnouncement
from app.models.audit_log import AuditLog
from app.models.time_off import TimeOffRequest
from app.models.user import User
from app.services.stripe_service import PLANS
from app.core.time import utcnow

router = APIRouter()

SYSTEM_ORG_ID = "00000000-0000-0000-0000-000000000001"


# ─── Guards ───────────────────────────────────────────────────────────────────

def _require_admin(
    current_user: User = Depends(get_current_user),
) -> User:
    if current_user.role != "admin":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Admin access required")
    return current_user


# ─── Schemas ──────────────────────────────────────────────────────────────────

class OrgCreate(BaseModel):
    name: str
    slug: str
    timezone: str = "America/New_York"

class OwnerCreate(BaseModel):
    email: EmailStr
    password: str
    first_name: str
    last_name: str

class OrgWithOwner(BaseModel):
    org: OrgCreate
    owner: OwnerCreate

class UserInOrg(BaseModel):
    email: EmailStr
    password: str
    first_name: str
    last_name: str
    role: str = "worker"
    phone: Optional[str] = None
    worker_type_id: Optional[str] = None
    hourly_rate: Optional[float] = None
    max_hours_per_week: int = 40

class OrgResponse(BaseModel):
    id: str
    name: str
    slug: str
    timezone: str
    invite_code: str
    is_active: bool
    owner_name: Optional[str] = None
    owner_email: Optional[str] = None
    user_count: int = 0
    subscription_plan: Optional[str] = None
    subscription_status: Optional[str] = None
    subscription_employee_limit: Optional[int] = None

class GrantSubscription(BaseModel):
    plan: str = "starter"
    employee_limit: Optional[int] = None  # override plan default if set

class AdminResetPassword(BaseModel):
    new_password: str


class AdminRoleUpdate(BaseModel):
    role: str

class AdminUserResponse(BaseModel):
    id: str
    email: str
    first_name: str
    last_name: str
    full_name: str
    role: str
    is_active: bool
    organization_id: str
    organization_name: Optional[str] = None

class AdminCreate(BaseModel):
    email: EmailStr
    password: str
    first_name: str
    last_name: str

class AdminAccountResponse(BaseModel):
    id: str
    email: str
    first_name: str
    last_name: str
    full_name: str
    is_active: bool
    created_at: str

class AdminStats(BaseModel):
    total_organizations: int
    active_organizations: int
    total_users: int
    active_users: int


# ─── Endpoints ────────────────────────────────────────────────────────────────

@router.post("/impersonate/{user_id}")
def impersonate_user(
    user_id: str,
    admin: User = Depends(_require_admin),
    db: Session = Depends(get_db),
):
    target = db.query(User).filter(User.id == user_id, User.is_active == True).first()
    if not target:
        raise HTTPException(status_code=404, detail="User not found or inactive")
    if target.role == "admin":
        raise HTTPException(status_code=400, detail="Cannot impersonate another admin")
    token = create_access_token(data={"sub": target.id})
    return {
        "access_token": token,
        "token_type": "bearer",
        "user": {
            "id": target.id,
            "email": target.email,
            "first_name": target.first_name,
            "last_name": target.last_name,
            "full_name": target.full_name,
            "role": target.role,
            "organization_id": target.organization_id,
        },
    }


@router.get("/stats", response_model=AdminStats)
def get_admin_stats(admin: User = Depends(_require_admin), db: Session = Depends(get_db)):
    orgs = db.query(Organization).filter(Organization.id != SYSTEM_ORG_ID).all()
    users = db.query(User).filter(User.role != "admin").all()
    return AdminStats(
        total_organizations=len(orgs),
        active_organizations=sum(1 for o in orgs if o.is_active),
        total_users=len(users),
        active_users=sum(1 for u in users if u.is_active),
    )


@router.get("/analytics")
def get_analytics(admin: User = Depends(_require_admin), db: Session = Depends(get_db)):
    """Rich analytics data for the admin dashboard."""
    now = utcnow()
    six_months_ago = now - timedelta(days=180)
    thirty_days_ago = now - timedelta(days=30)

    # ── Growth timelines (last 6 months, grouped by month) ──
    orgs = (
        db.query(Organization)
        .filter(Organization.id != SYSTEM_ORG_ID)
        .all()
    )
    users = db.query(User).filter(User.role != "admin").all()

    def month_key(dt: datetime) -> str:
        return dt.strftime("%Y-%m") if dt else ""

    org_by_month: Dict[str, int] = defaultdict(int)
    user_by_month: Dict[str, int] = defaultdict(int)
    for o in orgs:
        k = month_key(o.created_at)
        if k and o.created_at >= six_months_ago:
            org_by_month[k] += 1
    for u in users:
        k = month_key(u.created_at)
        if k and u.created_at >= six_months_ago:
            user_by_month[k] += 1

    # Build sorted month labels for last 6 months
    months: List[str] = []
    for i in range(5, -1, -1):
        d = now - timedelta(days=30 * i)
        months.append(d.strftime("%Y-%m"))
    # deduplicate while preserving order
    seen = set()
    month_labels = []
    for m in months:
        if m not in seen:
            seen.add(m)
            month_labels.append(m)

    org_growth = [{"month": m, "count": org_by_month.get(m, 0)} for m in month_labels]
    user_growth = [{"month": m, "count": user_by_month.get(m, 0)} for m in month_labels]

    # ── Subscription breakdown ──
    subs = db.query(Subscription).all()
    plan_counts: Dict[str, int] = defaultdict(int)
    status_counts: Dict[str, int] = defaultdict(int)
    for s in subs:
        plan_counts[s.plan] += 1
        status_counts[s.status] += 1

    # ── Role distribution ──
    role_counts: Dict[str, int] = defaultdict(int)
    for u in users:
        role_counts[u.role] += 1

    # ── Shifts analytics ──
    total_shifts = db.query(func.count(Shift.id)).scalar() or 0
    recent_shifts = (
        db.query(func.count(Shift.id))
        .filter(Shift.created_at >= thirty_days_ago)
        .scalar()
        or 0
    )
    shift_statuses: Dict[str, int] = defaultdict(int)
    shift_rows = db.query(Shift.status, func.count(Shift.id)).group_by(Shift.status).all()
    for st, cnt in shift_rows:
        shift_statuses[st] = cnt

    # ── Schedule analytics ──
    total_schedules = db.query(func.count(ScheduleDraft.id)).scalar() or 0
    schedule_statuses: Dict[str, int] = defaultdict(int)
    sched_rows = (
        db.query(ScheduleDraft.status, func.count(ScheduleDraft.id))
        .group_by(ScheduleDraft.status)
        .all()
    )
    for st, cnt in sched_rows:
        schedule_statuses[st] = cnt

    algo_counts: Dict[str, int] = defaultdict(int)
    algo_rows = (
        db.query(ScheduleDraft.algorithm_used, func.count(ScheduleDraft.id))
        .filter(ScheduleDraft.algorithm_used.isnot(None))
        .group_by(ScheduleDraft.algorithm_used)
        .all()
    )
    for alg, cnt in algo_rows:
        algo_counts[alg] = cnt

    # ── Time off analytics ──
    time_off_statuses: Dict[str, int] = defaultdict(int)
    to_rows = (
        db.query(TimeOffRequest.status, func.count(TimeOffRequest.id))
        .group_by(TimeOffRequest.status)
        .all()
    )
    for st, cnt in to_rows:
        time_off_statuses[st] = cnt

    # ── Swap analytics ──
    swap_statuses: Dict[str, int] = defaultdict(int)
    sw_rows = (
        db.query(ShiftSwapRequest.status, func.count(ShiftSwapRequest.id))
        .group_by(ShiftSwapRequest.status)
        .all()
    )
    for st, cnt in sw_rows:
        swap_statuses[st] = cnt

    # ── Top organizations by user count ──
    top_orgs = []
    for o in sorted(orgs, key=lambda x: len([u for u in x.users if u.role != "admin"]), reverse=True)[:10]:
        non_admin = [u for u in o.users if u.role != "admin"]
        sub = o.subscription
        top_orgs.append({
            "id": o.id,
            "name": o.name,
            "user_count": len(non_admin),
            "is_active": o.is_active,
            "plan": sub.plan if sub else None,
            "created_at": str(o.created_at),
        })

    # ── 30-day activity summary ──
    recent_time_off = (
        db.query(func.count(TimeOffRequest.id))
        .filter(TimeOffRequest.created_at >= thirty_days_ago)
        .scalar()
        or 0
    )
    recent_swaps = (
        db.query(func.count(ShiftSwapRequest.id))
        .filter(ShiftSwapRequest.created_at >= thirty_days_ago)
        .scalar()
        or 0
    )
    recent_schedules = (
        db.query(func.count(ScheduleDraft.id))
        .filter(ScheduleDraft.created_at >= thirty_days_ago)
        .scalar()
        or 0
    )
    new_users_30d = sum(1 for u in users if u.created_at >= thirty_days_ago)
    new_orgs_30d = sum(1 for o in orgs if o.created_at >= thirty_days_ago)

    return {
        "org_growth": org_growth,
        "user_growth": user_growth,
        "subscription_plans": dict(plan_counts),
        "subscription_statuses": dict(status_counts),
        "role_distribution": dict(role_counts),
        "shifts": {
            "total": total_shifts,
            "last_30_days": recent_shifts,
            "by_status": dict(shift_statuses),
        },
        "schedules": {
            "total": total_schedules,
            "by_status": dict(schedule_statuses),
            "by_algorithm": dict(algo_counts),
        },
        "time_off": dict(time_off_statuses),
        "swaps": dict(swap_statuses),
        "top_organizations": top_orgs,
        "last_30_days": {
            "new_users": new_users_30d,
            "new_orgs": new_orgs_30d,
            "shifts_created": recent_shifts,
            "schedules_created": recent_schedules,
            "time_off_requests": recent_time_off,
            "swap_requests": recent_swaps,
        },
    }


@router.get("/organizations", response_model=List[OrgResponse])
def list_organizations(admin: User = Depends(_require_admin), db: Session = Depends(get_db)):
    orgs = db.query(Organization).filter(Organization.id != SYSTEM_ORG_ID).order_by(Organization.created_at.desc()).all()
    result = []
    for org in orgs:
        non_admin_users = [u for u in org.users if u.role != "admin"]
        owner = next((u for u in non_admin_users if u.role == "owner"), None)
        if not owner:
            owner = next((u for u in non_admin_users if u.role == "manager"), None)
        sub = org.subscription
        result.append(OrgResponse(
            id=org.id,
            name=org.name,
            slug=org.slug,
            timezone=org.timezone,
            invite_code=org.invite_code,
            is_active=org.is_active,
            owner_name=owner.full_name if owner else None,
            owner_email=owner.email if owner else None,
            user_count=len(non_admin_users),
            subscription_plan=sub.plan if sub else None,
            subscription_status=sub.status if sub else None,
            subscription_employee_limit=sub.employee_limit if sub else None,
        ))
    return result


@router.post("/organizations", status_code=status.HTTP_201_CREATED)
def create_organization_with_owner(
    payload: OrgWithOwner,
    admin: User = Depends(_require_admin),
    db: Session = Depends(get_db),
):
    if db.query(Organization).filter(Organization.slug == payload.org.slug).first():
        raise HTTPException(status_code=400, detail="Slug already taken")
    if db.query(User).filter(User.email == payload.owner.email).first():
        raise HTTPException(status_code=400, detail="Email already registered")

    org = Organization(
        name=payload.org.name,
        slug=payload.org.slug,
        timezone=payload.org.timezone,
    )
    db.add(org)
    db.flush()

    owner = User(
        email=payload.owner.email,
        password_hash=get_password_hash(payload.owner.password),
        first_name=payload.owner.first_name,
        last_name=payload.owner.last_name,
        role="owner",
        organization_id=org.id,
    )
    db.add(owner)
    db.commit()
    db.refresh(org)

    return {"id": org.id, "name": org.name, "owner_email": owner.email}


@router.get("/organizations/{org_id}/users")
def list_org_users(
    org_id: str,
    admin: User = Depends(_require_admin),
    db: Session = Depends(get_db),
):
    org = db.query(Organization).filter(Organization.id == org_id).first()
    if not org:
        raise HTTPException(status_code=404, detail="Organization not found")

    users = db.query(User).filter(User.organization_id == org_id, User.role != "admin").all()
    return [
        {
            "id": u.id,
            "email": u.email,
            "first_name": u.first_name,
            "last_name": u.last_name,
            "full_name": u.full_name,
            "role": u.role,
            "is_active": u.is_active,
            "worker_type_id": u.worker_type_id,
            "worker_type_name": u.worker_type_rel.name if u.worker_type_rel else None,
            "hourly_rate": u.hourly_rate,
            "max_hours_per_week": u.max_hours_per_week,
            "created_at": u.created_at,
        }
        for u in users
    ]


@router.post("/organizations/{org_id}/users", status_code=status.HTTP_201_CREATED)
def add_user_to_org(
    org_id: str,
    payload: UserInOrg,
    admin: User = Depends(_require_admin),
    db: Session = Depends(get_db),
):
    org = db.query(Organization).filter(Organization.id == org_id).first()
    if not org:
        raise HTTPException(status_code=404, detail="Organization not found")
    if db.query(User).filter(User.email == payload.email).first():
        raise HTTPException(status_code=400, detail="Email already registered")
    if payload.role not in ("manager", "worker", "owner"):
        raise HTTPException(status_code=400, detail="Role must be 'manager', 'worker', or 'owner'")

    user = User(
        email=payload.email,
        password_hash=get_password_hash(payload.password),
        first_name=payload.first_name,
        last_name=payload.last_name,
        phone=payload.phone,
        role=payload.role,
        worker_type_id=payload.worker_type_id,
        hourly_rate=payload.hourly_rate,
        max_hours_per_week=payload.max_hours_per_week,
        organization_id=org_id,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return {"id": user.id, "email": user.email, "role": user.role}


@router.put("/organizations/{org_id}/toggle")
def toggle_organization(
    org_id: str,
    admin: User = Depends(_require_admin),
    db: Session = Depends(get_db),
):
    org = db.query(Organization).filter(Organization.id == org_id).first()
    if not org:
        raise HTTPException(status_code=404, detail="Organization not found")
    org.is_active = not org.is_active
    db.commit()
    return {"id": org.id, "is_active": org.is_active}


@router.delete("/users/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
def deactivate_any_user(
    user_id: str,
    admin: User = Depends(_require_admin),
    db: Session = Depends(get_db),
):
    user = db.query(User).filter(User.id == user_id, User.role != "admin").first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    user.is_active = not user.is_active
    db.commit()


@router.put("/users/{user_id}/password")
def reset_user_password(
    user_id: str,
    payload: AdminResetPassword,
    admin: User = Depends(_require_admin),
    db: Session = Depends(get_db),
):
    if len(payload.new_password) < 6:
        raise HTTPException(status_code=400, detail="Password must be at least 6 characters")
    user = db.query(User).filter(User.id == user_id, User.role != "admin").first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    user.password_hash = get_password_hash(payload.new_password)
    db.commit()
    return {"detail": "Password updated"}


@router.put("/users/{user_id}/role")
def update_user_role(
    user_id: str,
    payload: AdminRoleUpdate,
    admin: User = Depends(_require_admin),
    db: Session = Depends(get_db),
):
    """Allow admins to change a non-admin user's role.

    This supports manager <-> owner changes for organization hierarchy management.
    """
    allowed_roles = {"worker", "manager", "owner"}
    if payload.role not in allowed_roles:
        raise HTTPException(status_code=400, detail="Role must be 'worker', 'manager', or 'owner'")

    user = db.query(User).filter(User.id == user_id, User.role != "admin").first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    old_role = user.role
    user.role = payload.role
    db.commit()
    db.refresh(user)

    return {
        "id": user.id,
        "email": user.email,
        "old_role": old_role,
        "new_role": user.role,
    }


@router.put("/organizations/{org_id}/subscription")
def grant_subscription(
    org_id: str,
    payload: GrantSubscription,
    admin: User = Depends(_require_admin),
    db: Session = Depends(get_db),
):
    """Admin grants/overrides an org's subscription — no Stripe payment required."""
    org = db.query(Organization).filter(Organization.id == org_id).first()
    if not org:
        raise HTTPException(status_code=404, detail="Organization not found")

    plan_info = PLANS.get(payload.plan)
    if not plan_info:
        raise HTTPException(status_code=400, detail="Invalid plan")

    employee_limit = payload.employee_limit if payload.employee_limit else plan_info["employee_limit"]

    sub = db.query(Subscription).filter(Subscription.organization_id == org_id).first()
    if sub:
        sub.plan = payload.plan
        sub.status = "active"
        sub.employee_limit = employee_limit
    else:
        sub = Subscription(
            organization_id=org_id,
            plan=payload.plan,
            status="active",
            employee_limit=employee_limit,
        )
        db.add(sub)

    db.commit()
    db.refresh(sub)
    return {
        "id": sub.id,
        "plan": sub.plan,
        "status": sub.status,
        "employee_limit": sub.employee_limit,
    }


@router.delete("/organizations/{org_id}/subscription")
def revoke_subscription(
    org_id: str,
    admin: User = Depends(_require_admin),
    db: Session = Depends(get_db),
):
    """Admin revokes/cancels an org's subscription."""
    sub = db.query(Subscription).filter(Subscription.organization_id == org_id).first()
    if not sub:
        raise HTTPException(status_code=404, detail="No subscription found")
    sub.status = "canceled"
    sub.employee_limit = 0
    db.commit()
    return {"id": sub.id, "status": sub.status}


# ─── Admin Account Management ─────────────────────────────────────────────────


@router.get("/admins")
def list_admins(
    admin: User = Depends(_require_admin),
    db: Session = Depends(get_db),
):
    admins = db.query(User).filter(User.role == "admin").order_by(User.created_at.desc()).all()
    return [
        {
            "id": u.id,
            "email": u.email,
            "first_name": u.first_name,
            "last_name": u.last_name,
            "full_name": u.full_name,
            "is_active": u.is_active,
            "created_at": str(u.created_at),
        }
        for u in admins
    ]


@router.post("/admins", status_code=status.HTTP_201_CREATED)
def create_admin(
    payload: AdminCreate,
    admin: User = Depends(_require_admin),
    db: Session = Depends(get_db),
):
    if db.query(User).filter(User.email == payload.email).first():
        raise HTTPException(status_code=400, detail="Email already registered")

    # Ensure the System org exists
    sys_org = db.query(Organization).filter(Organization.id == SYSTEM_ORG_ID).first()
    if not sys_org:
        sys_org = Organization(id=SYSTEM_ORG_ID, name="System", slug="system")
        db.add(sys_org)
        db.flush()

    new_admin = User(
        email=payload.email,
        password_hash=get_password_hash(payload.password),
        first_name=payload.first_name,
        last_name=payload.last_name,
        role="admin",
        organization_id=SYSTEM_ORG_ID,
    )
    db.add(new_admin)
    db.commit()
    db.refresh(new_admin)
    return {"id": new_admin.id, "email": new_admin.email, "full_name": new_admin.full_name}


@router.put("/admins/{admin_id}/toggle")
def toggle_admin(
    admin_id: str,
    admin: User = Depends(_require_admin),
    db: Session = Depends(get_db),
):
    if admin_id == admin.id:
        raise HTTPException(status_code=400, detail="Cannot deactivate yourself")
    target = db.query(User).filter(User.id == admin_id, User.role == "admin").first()
    if not target:
        raise HTTPException(status_code=404, detail="Admin not found")
    target.is_active = not target.is_active
    db.commit()
    return {"id": target.id, "is_active": target.is_active}


# ─── System Audit Logs ────────────────────────────────────────────────────────

@router.get("/audit-logs")
def list_all_audit_logs(
    org_id: Optional[str] = None,
    entity_type: Optional[str] = None,
    action: Optional[str] = None,
    limit: int = 50,
    offset: int = 0,
    admin: User = Depends(_require_admin),
    db: Session = Depends(get_db),
):
    """Cross-organization audit log viewer for admins."""
    q = db.query(AuditLog)
    if org_id:
        q = q.filter(AuditLog.organization_id == org_id)
    if entity_type:
        q = q.filter(AuditLog.entity_type == entity_type)
    if action:
        q = q.filter(AuditLog.action == action)

    total = q.count()
    logs = q.order_by(AuditLog.created_at.desc()).offset(offset).limit(min(limit, 200)).all()

    # Build org name lookup
    org_ids = list({log.organization_id for log in logs})
    org_map: Dict[str, str] = {}
    if org_ids:
        for org in db.query(Organization).filter(Organization.id.in_(org_ids)).all():
            org_map[org.id] = org.name

    import json
    return {
        "total": total,
        "logs": [
            {
                "id": log.id,
                "organization_id": log.organization_id,
                "organization_name": org_map.get(log.organization_id, "Unknown"),
                "user_id": log.user_id,
                "user_name": log.user_name,
                "action": log.action,
                "entity_type": log.entity_type,
                "entity_id": log.entity_id,
                "description": log.description,
                "details": json.loads(log.details) if log.details else None,
                "created_at": str(log.created_at),
            }
            for log in logs
        ],
    }


@router.get("/audit-logs/filters")
def get_audit_filter_options(
    admin: User = Depends(_require_admin),
    db: Session = Depends(get_db),
):
    """Return distinct entity_types and actions for filter dropdowns."""
    entity_types = [r[0] for r in db.query(AuditLog.entity_type).distinct().all() if r[0]]
    actions = [r[0] for r in db.query(AuditLog.action).distinct().all() if r[0]]
    return {"entity_types": sorted(entity_types), "actions": sorted(actions)}


# ─── Cross-Org User Search ────────────────────────────────────────────────────

@router.get("/users/search")
def search_users(
    q: str = "",
    role: Optional[str] = None,
    is_active: Optional[bool] = None,
    org_id: Optional[str] = None,
    limit: int = 50,
    offset: int = 0,
    admin: User = Depends(_require_admin),
    db: Session = Depends(get_db),
):
    """Search users across all organizations."""
    query = db.query(User).filter(User.role != "admin")

    if q.strip():
        term = f"%{q.strip()}%"
        query = query.filter(
            or_(
                User.email.ilike(term),
                User.first_name.ilike(term),
                User.last_name.ilike(term),
            )
        )
    if role:
        query = query.filter(User.role == role)
    if is_active is not None:
        query = query.filter(User.is_active == is_active)
    if org_id:
        query = query.filter(User.organization_id == org_id)

    total = query.count()
    users = query.order_by(User.created_at.desc()).offset(offset).limit(min(limit, 200)).all()

    # Org name lookup
    org_ids = list({u.organization_id for u in users})
    org_map: Dict[str, str] = {}
    if org_ids:
        for org in db.query(Organization).filter(Organization.id.in_(org_ids)).all():
            org_map[org.id] = org.name

    return {
        "total": total,
        "users": [
            {
                "id": u.id,
                "email": u.email,
                "first_name": u.first_name,
                "last_name": u.last_name,
                "full_name": u.full_name,
                "role": u.role,
                "is_active": u.is_active,
                "organization_id": u.organization_id,
                "organization_name": org_map.get(u.organization_id, "Unknown"),
                "worker_type_name": u.worker_type_rel.name if u.worker_type_rel else None,
                "hourly_rate": u.hourly_rate,
                "created_at": str(u.created_at),
            }
            for u in users
        ],
    }


# ─── System Announcements ─────────────────────────────────────────────────────

class AnnouncementCreate(BaseModel):
    title: str
    body: str
    type: str = "info"
    expires_at: Optional[str] = None

class AnnouncementUpdate(BaseModel):
    title: Optional[str] = None
    body: Optional[str] = None
    type: Optional[str] = None
    is_active: Optional[bool] = None
    expires_at: Optional[str] = None


@router.get("/announcements")
def list_announcements(
    admin: User = Depends(_require_admin),
    db: Session = Depends(get_db),
):
    """List all system announcements (including inactive)."""
    anns = db.query(SystemAnnouncement).order_by(SystemAnnouncement.created_at.desc()).all()
    return [
        {
            "id": a.id,
            "title": a.title,
            "body": a.body,
            "type": a.type,
            "is_active": a.is_active,
            "expires_at": str(a.expires_at) if a.expires_at else None,
            "author_name": a.author.full_name if a.author else None,
            "created_at": str(a.created_at),
            "updated_at": str(a.updated_at),
        }
        for a in anns
    ]


@router.post("/announcements", status_code=status.HTTP_201_CREATED)
def create_announcement(
    payload: AnnouncementCreate,
    admin: User = Depends(_require_admin),
    db: Session = Depends(get_db),
):
    if payload.type not in ("info", "warning", "critical"):
        raise HTTPException(status_code=400, detail="Type must be info, warning, or critical")
    expires = None
    if payload.expires_at:
        try:
            expires = datetime.fromisoformat(payload.expires_at.replace("Z", "+00:00"))
        except ValueError:
            raise HTTPException(status_code=400, detail="Invalid expires_at format")
    ann = SystemAnnouncement(
        author_id=admin.id,
        title=payload.title,
        body=payload.body,
        type=payload.type,
        expires_at=expires,
    )
    db.add(ann)
    db.commit()
    db.refresh(ann)
    return {"id": ann.id, "title": ann.title}


@router.put("/announcements/{ann_id}")
def update_announcement(
    ann_id: str,
    payload: AnnouncementUpdate,
    admin: User = Depends(_require_admin),
    db: Session = Depends(get_db),
):
    ann = db.query(SystemAnnouncement).filter(SystemAnnouncement.id == ann_id).first()
    if not ann:
        raise HTTPException(status_code=404, detail="Announcement not found")
    if payload.title is not None:
        ann.title = payload.title
    if payload.body is not None:
        ann.body = payload.body
    if payload.type is not None:
        if payload.type not in ("info", "warning", "critical"):
            raise HTTPException(status_code=400, detail="Type must be info, warning, or critical")
        ann.type = payload.type
    if payload.is_active is not None:
        ann.is_active = payload.is_active
    if payload.expires_at is not None:
        try:
            ann.expires_at = datetime.fromisoformat(payload.expires_at.replace("Z", "+00:00")) if payload.expires_at else None
        except ValueError:
            raise HTTPException(status_code=400, detail="Invalid expires_at format")
    db.commit()
    db.refresh(ann)
    return {"id": ann.id, "title": ann.title, "is_active": ann.is_active}


@router.delete("/announcements/{ann_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_announcement(
    ann_id: str,
    admin: User = Depends(_require_admin),
    db: Session = Depends(get_db),
):
    ann = db.query(SystemAnnouncement).filter(SystemAnnouncement.id == ann_id).first()
    if not ann:
        raise HTTPException(status_code=404, detail="Announcement not found")
    db.delete(ann)
    db.commit()


# ─── Public: Active Announcements (any authenticated user) ────────────────────

@router.get("/announcements/active")
def get_active_announcements(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Return currently active, non-expired announcements for all users."""
    now = utcnow()
    anns = (
        db.query(SystemAnnouncement)
        .filter(
            SystemAnnouncement.is_active == True,
            or_(SystemAnnouncement.expires_at.is_(None), SystemAnnouncement.expires_at > now),
        )
        .all()
    )
    # Sort by severity (critical first), then newest
    severity = {"critical": 0, "warning": 1, "info": 2}
    anns.sort(key=lambda a: (severity.get(a.type, 9), a.created_at))
    return [
        {
            "id": a.id,
            "title": a.title,
            "body": a.body,
            "type": a.type,
            "created_at": str(a.created_at),
        }
        for a in anns
    ]
