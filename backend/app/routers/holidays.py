"""Holiday CRUD + detection endpoint."""

from datetime import date, timedelta
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import extract
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.dependencies import get_current_user, require_manager
from app.models.holiday import Holiday
from app.models.user import User
from app.schemas.holiday import HolidayCreate, HolidayOut, HolidayUpdate
from app.services.country_holidays import get_country_list, get_holidays_for_country

router = APIRouter()


def _holidays_in_range(
    db: Session, org_id: str, start: date, end: date
) -> List[Holiday]:
    """Return all holidays (including recurring matches) within a date range."""
    # Exact-date holidays
    exact = (
        db.query(Holiday)
        .filter(
            Holiday.organization_id == org_id,
            Holiday.date >= start,
            Holiday.date <= end,
            Holiday.recurring == False,  # noqa: E712
        )
        .all()
    )

    # Recurring holidays: match month+day regardless of year
    recurring = (
        db.query(Holiday)
        .filter(
            Holiday.organization_id == org_id,
            Holiday.recurring == True,  # noqa: E712
        )
        .all()
    )

    matched_recurring = []
    d = start
    while d <= end:
        for h in recurring:
            if h.date.month == d.month and h.date.day == d.day:
                # Shallow copy with adjusted year
                matched_recurring.append(h)
        d += timedelta(days=1)

    return exact + matched_recurring


# ─── List / search ───────────────────────────────────────────────────────────

@router.get("/", response_model=List[HolidayOut])
def list_holidays(
    year: Optional[int] = Query(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    q = db.query(Holiday).filter(Holiday.organization_id == current_user.organization_id)
    if year:
        q = q.filter(extract("year", Holiday.date) == year)
    return q.order_by(Holiday.date).all()


@router.get("/check")
def check_holidays_in_range(
    start: date = Query(...),
    end: date = Query(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Return holidays that fall within a given date range (used by schedule builder)."""
    holidays = _holidays_in_range(db, current_user.organization_id, start, end)
    return [
        {
            "id": h.id,
            "name": h.name,
            "date": str(h.date),
            "is_closed": h.is_closed,
            "custom_open_time": h.custom_open_time,
            "custom_close_time": h.custom_close_time,
            "notes": h.notes,
            "recurring": h.recurring,
        }
        for h in holidays
    ]


# ─── CRUD ────────────────────────────────────────────────────────────────────

@router.post("/", response_model=HolidayOut, status_code=status.HTTP_201_CREATED)
def create_holiday(
    payload: HolidayCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_manager),
):
    holiday = Holiday(
        organization_id=current_user.organization_id,
        **payload.dict(),
    )
    db.add(holiday)
    db.commit()
    db.refresh(holiday)
    return holiday


@router.put("/{holiday_id}", response_model=HolidayOut)
def update_holiday(
    holiday_id: str,
    payload: HolidayUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_manager),
):
    holiday = (
        db.query(Holiday)
        .filter(Holiday.id == holiday_id, Holiday.organization_id == current_user.organization_id)
        .first()
    )
    if not holiday:
        raise HTTPException(status_code=404, detail="Holiday not found")
    for k, v in payload.dict(exclude_unset=True).items():
        setattr(holiday, k, v)
    db.commit()
    db.refresh(holiday)
    return holiday


@router.delete("/{holiday_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_holiday(
    holiday_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_manager),
):
    holiday = (
        db.query(Holiday)
        .filter(Holiday.id == holiday_id, Holiday.organization_id == current_user.organization_id)
        .first()
    )
    if not holiday:
        raise HTTPException(status_code=404, detail="Holiday not found")
    db.delete(holiday)
    db.commit()


# ─── Country-based import ────────────────────────────────────────────────────


@router.get("/countries")
def list_countries(current_user: User = Depends(require_manager)):
    """Return supported countries with holiday counts."""
    return get_country_list()


@router.get("/countries/{country_code}")
def preview_country_holidays(
    country_code: str,
    year: int = Query(...),
    current_user: User = Depends(require_manager),
):
    """Preview the holidays for a country + year before importing."""
    holidays = get_holidays_for_country(country_code, year)
    if not holidays:
        raise HTTPException(status_code=404, detail="Country not found")
    return holidays


@router.post("/countries/{country_code}/import", response_model=List[HolidayOut])
def import_country_holidays(
    country_code: str,
    year: int = Query(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_manager),
):
    """Import all holidays for a country + year into the org. Skips duplicates."""
    templates = get_holidays_for_country(country_code, year)
    if not templates:
        raise HTTPException(status_code=404, detail="Country not found")

    # Find existing holidays for this org+year to avoid duplicates
    existing = {
        (str(h.date), h.name)
        for h in db.query(Holiday).filter(
            Holiday.organization_id == current_user.organization_id,
            extract("year", Holiday.date) == year,
        ).all()
    }

    created = []
    for t in templates:
        key = (t["date"], t["name"])
        if key in existing:
            continue
        h = Holiday(
            organization_id=current_user.organization_id,
            name=t["name"],
            date=date.fromisoformat(t["date"]),
            recurring=t["recurring"],
            is_closed=True,
        )
        db.add(h)
        created.append(h)

    db.commit()
    for h in created:
        db.refresh(h)
    return created
