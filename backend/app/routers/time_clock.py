import math
from datetime import date, datetime, timedelta
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.dependencies import get_current_user, require_manager
from app.models.organization import Organization
from app.models.shift import Shift
from app.models.time_clock import TimeClock
from app.models.user import User
from app.services.audit_service import log_action
from app.core.time import utcnow

router = APIRouter()

_EARTH_RADIUS_M = 6_371_000  # metres


def _haversine_distance(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """Return the great-circle distance in metres between two GPS coordinates."""
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    d_phi = math.radians(lat2 - lat1)
    d_lam = math.radians(lng2 - lng1)
    a = math.sin(d_phi / 2) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(d_lam / 2) ** 2
    return _EARTH_RADIUS_M * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def _enrich(tc: TimeClock) -> dict:
    return {
        "id": tc.id,
        "organization_id": tc.organization_id,
        "user_id": tc.user_id,
        "user_name": tc.user.full_name if tc.user else None,
        "shift_id": tc.shift_id,
        "shift_title": tc.shift.title if tc.shift else None,
        "shift_date": str(tc.shift.date) if tc.shift else None,
        "clock_in": tc.clock_in.isoformat() if tc.clock_in else None,
        "clock_out": tc.clock_out.isoformat() if tc.clock_out else None,
        "total_hours": float(tc.total_hours) if tc.total_hours else None,
        "notes": tc.notes,
        "manager_notes": tc.manager_notes,
        "status": tc.status,
        "created_at": tc.created_at.isoformat() if tc.created_at else None,
    }


# ── Worker endpoints ────────────────────────────────────────────────────────


@router.get("/me")
def my_entries(
    start: Optional[date] = None,
    end: Optional[date] = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """List the current user's time clock entries."""
    q = db.query(TimeClock).filter(
        TimeClock.user_id == current_user.id,
    ).order_by(TimeClock.clock_in.desc())
    if start:
        q = q.filter(TimeClock.clock_in >= datetime.combine(start, datetime.min.time()))
    if end:
        q = q.filter(TimeClock.clock_in <= datetime.combine(end, datetime.max.time()))
    return [_enrich(tc) for tc in q.limit(200).all()]


@router.get("/me/active")
def get_active_clock(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Get the user's currently active clock-in (if any)."""
    tc = db.query(TimeClock).filter(
        TimeClock.user_id == current_user.id,
        TimeClock.status == "clocked_in",
    ).first()
    return _enrich(tc) if tc else None


@router.post("/clock-in")
def clock_in(
    shift_id: Optional[str] = None,
    notes: Optional[str] = None,
    latitude: Optional[float] = None,
    longitude: Optional[float] = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Clock in — optionally linked to a specific shift."""
    # Check not already clocked in
    existing = db.query(TimeClock).filter(
        TimeClock.user_id == current_user.id,
        TimeClock.status == "clocked_in",
    ).first()
    if existing:
        raise HTTPException(status_code=400, detail="Already clocked in")

    # ── Geofence check ──────────────────────────────────────────────────────
    org = db.query(Organization).filter(
        Organization.id == current_user.organization_id
    ).first()
    if org:
        settings = org.settings or {}
        geo_lat = settings.get("geofence_lat")
        geo_lng = settings.get("geofence_lng")
        geo_radius = settings.get("geofence_radius_meters")
        if geo_lat is not None and geo_lng is not None and geo_radius:
            if latitude is None or longitude is None:
                raise HTTPException(
                    status_code=400,
                    detail="Location is required to clock in. Please enable location access.",
                )
            distance = _haversine_distance(latitude, longitude, geo_lat, geo_lng)
            if distance > geo_radius:
                raise HTTPException(
                    status_code=403,
                    detail=f"You must be at the store to clock in (you are {round(distance)}m away, limit is {round(geo_radius)}m).",
                )

    # Validate shift if provided
    shift = None
    if shift_id:
        shift = db.query(Shift).filter(
            Shift.id == shift_id,
            Shift.organization_id == current_user.organization_id,
            Shift.assigned_to == current_user.id,
        ).first()
        if not shift:
            raise HTTPException(status_code=404, detail="Shift not found or not assigned to you")

    tc = TimeClock(
        organization_id=current_user.organization_id,
        user_id=current_user.id,
        shift_id=shift_id,
        clock_in=utcnow(),
        notes=notes,
        status="clocked_in",
    )
    db.add(tc)
    log_action(
        db, org_id=current_user.organization_id, user=current_user,
        action="clock_in", entity_type="time_clock", entity_id=tc.id,
        description=f"{current_user.full_name} clocked in" + (f" for '{shift.title}'" if shift else ""),
    )
    db.commit()
    db.refresh(tc)
    return _enrich(tc)


@router.post("/clock-out")
def clock_out(
    notes: Optional[str] = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Clock out of the currently active session."""
    tc = db.query(TimeClock).filter(
        TimeClock.user_id == current_user.id,
        TimeClock.status == "clocked_in",
    ).first()
    if not tc:
        raise HTTPException(status_code=400, detail="Not clocked in")

    now = utcnow()
    tc.clock_out = now
    tc.total_hours = round((now - tc.clock_in).total_seconds() / 3600, 2)
    tc.status = "clocked_out"
    if notes:
        tc.notes = (tc.notes or "") + ("\n" + notes if tc.notes else notes)

    log_action(
        db, org_id=current_user.organization_id, user=current_user,
        action="clock_out", entity_type="time_clock", entity_id=tc.id,
        description=f"{current_user.full_name} clocked out — {tc.total_hours}h",
    )
    db.commit()
    db.refresh(tc)
    return _enrich(tc)


# ── Manager endpoints ───────────────────────────────────────────────────────


@router.get("/team")
def team_entries(
    start: Optional[date] = None,
    end: Optional[date] = None,
    user_id: Optional[str] = None,
    status: Optional[str] = None,
    current_user: User = Depends(require_manager),
    db: Session = Depends(get_db),
):
    """List time clock entries for the manager's org."""
    q = db.query(TimeClock).filter(
        TimeClock.organization_id == current_user.organization_id,
    ).order_by(TimeClock.clock_in.desc())
    if start:
        q = q.filter(TimeClock.clock_in >= datetime.combine(start, datetime.min.time()))
    if end:
        q = q.filter(TimeClock.clock_in <= datetime.combine(end, datetime.max.time()))
    if user_id:
        q = q.filter(TimeClock.user_id == user_id)
    if status:
        q = q.filter(TimeClock.status == status)
    return [_enrich(tc) for tc in q.limit(500).all()]


@router.get("/team/active")
def team_active(
    current_user: User = Depends(require_manager),
    db: Session = Depends(get_db),
):
    """List who is currently clocked in."""
    entries = db.query(TimeClock).filter(
        TimeClock.organization_id == current_user.organization_id,
        TimeClock.status == "clocked_in",
    ).all()
    return [_enrich(tc) for tc in entries]


@router.get("/team/summary")
def team_summary(
    week_start: date = Query(...),
    current_user: User = Depends(require_manager),
    db: Session = Depends(get_db),
):
    """Weekly summary: per-worker total hours, scheduled vs actual."""
    week_end = week_start + timedelta(days=6)
    start_dt = datetime.combine(week_start, datetime.min.time())
    end_dt = datetime.combine(week_end, datetime.max.time())

    entries = db.query(TimeClock).filter(
        TimeClock.organization_id == current_user.organization_id,
        TimeClock.clock_in >= start_dt,
        TimeClock.clock_in <= end_dt,
        TimeClock.status.in_(["clocked_out", "approved"]),
    ).all()

    shifts = db.query(Shift).filter(
        Shift.organization_id == current_user.organization_id,
        Shift.date >= week_start,
        Shift.date <= week_end,
        Shift.assigned_to != None,
    ).all()

    # Build per-worker summary
    workers = db.query(User).filter(
        User.organization_id == current_user.organization_id,
        User.role == "worker",
        User.is_active == True,
    ).all()

    from app.routers.shifts import _shift_hours

    summary = []
    for w in workers:
        actual = sum(float(e.total_hours or 0) for e in entries if e.user_id == w.id)
        scheduled = sum(_shift_hours(s) for s in shifts if s.assigned_to == w.id)
        entries_count = len([e for e in entries if e.user_id == w.id])
        summary.append({
            "user_id": w.id,
            "user_name": w.full_name,
            "scheduled_hours": round(scheduled, 2),
            "actual_hours": round(actual, 2),
            "variance": round(actual - scheduled, 2),
            "entries": entries_count,
        })
    summary.sort(key=lambda x: x["user_name"])
    return summary


@router.put("/{entry_id}/approve")
def approve_entry(
    entry_id: str,
    current_user: User = Depends(require_manager),
    db: Session = Depends(get_db),
):
    tc = db.query(TimeClock).filter(
        TimeClock.id == entry_id,
        TimeClock.organization_id == current_user.organization_id,
    ).first()
    if not tc:
        raise HTTPException(status_code=404, detail="Entry not found")
    tc.status = "approved"
    db.commit()
    db.refresh(tc)
    return _enrich(tc)


@router.put("/{entry_id}/flag")
def flag_entry(
    entry_id: str,
    manager_notes: str = "",
    current_user: User = Depends(require_manager),
    db: Session = Depends(get_db),
):
    tc = db.query(TimeClock).filter(
        TimeClock.id == entry_id,
        TimeClock.organization_id == current_user.organization_id,
    ).first()
    if not tc:
        raise HTTPException(status_code=404, detail="Entry not found")
    tc.status = "flagged"
    if manager_notes:
        tc.manager_notes = manager_notes
    db.commit()
    db.refresh(tc)
    return _enrich(tc)


@router.put("/{entry_id}")
def edit_entry(
    entry_id: str,
    clock_in: Optional[str] = None,
    clock_out: Optional[str] = None,
    manager_notes: Optional[str] = None,
    current_user: User = Depends(require_manager),
    db: Session = Depends(get_db),
):
    """Manager can adjust clock-in/out times."""
    tc = db.query(TimeClock).filter(
        TimeClock.id == entry_id,
        TimeClock.organization_id == current_user.organization_id,
    ).first()
    if not tc:
        raise HTTPException(status_code=404, detail="Entry not found")
    if clock_in:
        tc.clock_in = datetime.fromisoformat(clock_in)
    if clock_out:
        tc.clock_out = datetime.fromisoformat(clock_out)
    if tc.clock_in and tc.clock_out:
        tc.total_hours = round((tc.clock_out - tc.clock_in).total_seconds() / 3600, 2)
    if manager_notes is not None:
        tc.manager_notes = manager_notes
    log_action(
        db, org_id=current_user.organization_id, user=current_user,
        action="edit", entity_type="time_clock", entity_id=entry_id,
        description=f"Manager {current_user.full_name} edited time entry for {tc.user.full_name if tc.user else 'worker'}",
    )
    db.commit()
    db.refresh(tc)
    return _enrich(tc)


# ── Geofence endpoints ──────────────────────────────────────────────────────


@router.get("/geofence")
def get_geofence(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Return the geofence settings for the org (workers need this to know if enabled)."""
    org = db.query(Organization).filter(
        Organization.id == current_user.organization_id
    ).first()
    settings = (org.settings or {}) if org else {}
    return {
        "enabled": bool(settings.get("geofence_lat") and settings.get("geofence_lng") and settings.get("geofence_radius_meters")),
        "latitude": settings.get("geofence_lat"),
        "longitude": settings.get("geofence_lng"),
        "radius_meters": settings.get("geofence_radius_meters"),
    }


@router.put("/geofence")
def set_geofence(
    latitude: Optional[float] = None,
    longitude: Optional[float] = None,
    radius_meters: Optional[float] = None,
    enabled: bool = True,
    current_user: User = Depends(require_manager),
    db: Session = Depends(get_db),
):
    """Manager sets or clears the store geofence for clock-in enforcement."""
    org = db.query(Organization).filter(
        Organization.id == current_user.organization_id
    ).first()
    if not org:
        raise HTTPException(status_code=404, detail="Organization not found")

    settings = dict(org.settings or {})

    if not enabled:
        settings.pop("geofence_lat", None)
        settings.pop("geofence_lng", None)
        settings.pop("geofence_radius_meters", None)
    else:
        if latitude is None or longitude is None or radius_meters is None:
            raise HTTPException(
                status_code=400,
                detail="latitude, longitude, and radius_meters are required when enabling geofence.",
            )
        if not (-90 <= latitude <= 90) or not (-180 <= longitude <= 180):
            raise HTTPException(status_code=400, detail="Invalid coordinates.")
        if radius_meters <= 0 or radius_meters > 50_000:
            raise HTTPException(status_code=400, detail="radius_meters must be between 1 and 50000.")
        settings["geofence_lat"] = latitude
        settings["geofence_lng"] = longitude
        settings["geofence_radius_meters"] = radius_meters

    org.settings = settings
    log_action(
        db, org_id=current_user.organization_id, user=current_user,
        action="update_geofence", entity_type="organization", entity_id=org.id,
        description=f"Manager {current_user.full_name} {'enabled' if enabled else 'disabled'} clock-in geofence",
    )
    db.commit()
    return {
        "enabled": bool(settings.get("geofence_lat") and settings.get("geofence_lng") and settings.get("geofence_radius_meters")),
        "latitude": settings.get("geofence_lat"),
        "longitude": settings.get("geofence_lng"),
        "radius_meters": settings.get("geofence_radius_meters"),
    }

