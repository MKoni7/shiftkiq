from datetime import datetime
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.dependencies import get_current_user, require_manager
from app.models.time_off import TimeOffRequest
from app.models.user import User
from app.schemas.time_off import TimeOffCreate, TimeOffReview
from app.services.audit_service import log_action
from app.core.time import utcnow

router = APIRouter()


def _serialize(req: TimeOffRequest) -> dict:
    return {
        "id": req.id,
        "worker_id": req.worker_id,
        "worker_name": req.worker.full_name if req.worker else None,
        "start_date": req.start_date,
        "end_date": req.end_date,
        "reason": req.reason,
        "status": req.status,
        "manager_notes": req.manager_notes,
        "reviewed_by": req.reviewed_by,
        "reviewed_at": req.reviewed_at,
        "created_at": req.created_at,
    }


@router.get("/")
def list_my_requests(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    reqs = (
        db.query(TimeOffRequest)
        .filter(TimeOffRequest.worker_id == current_user.id)
        .order_by(TimeOffRequest.created_at.desc())
        .all()
    )
    return [_serialize(r) for r in reqs]


@router.post("/", status_code=status.HTTP_201_CREATED)
def create_request(
    payload: TimeOffCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    req = TimeOffRequest(
        worker_id=current_user.id,
        start_date=payload.start_date,
        end_date=payload.end_date,
        reason=payload.reason,
    )
    db.add(req)
    log_action(
        db, org_id=current_user.organization_id, user=current_user,
        action="create", entity_type="time_off", entity_id=req.id,
        description=f"{current_user.full_name} requested time off {payload.start_date} – {payload.end_date}",
        details={"start_date": str(payload.start_date), "end_date": str(payload.end_date), "reason": payload.reason},
    )
    db.commit()
    db.refresh(req)
    return _serialize(req)


@router.get("/all")
def list_all_requests(
    status_filter: Optional[str] = Query(None, alias="status"),
    current_user: User = Depends(require_manager),
    db: Session = Depends(get_db),
):
    q = (
        db.query(TimeOffRequest)
        .join(User, User.id == TimeOffRequest.worker_id)
        .filter(User.organization_id == current_user.organization_id)
    )
    if status_filter:
        q = q.filter(TimeOffRequest.status == status_filter)
    reqs = q.order_by(TimeOffRequest.created_at.desc()).all()
    return [_serialize(r) for r in reqs]


@router.put("/{req_id}/review")
def review_request(
    req_id: str,
    payload: TimeOffReview,
    current_user: User = Depends(require_manager),
    db: Session = Depends(get_db),
):
    req = (
        db.query(TimeOffRequest)
        .join(User, User.id == TimeOffRequest.worker_id)
        .filter(
            TimeOffRequest.id == req_id,
            User.organization_id == current_user.organization_id,
        )
        .first()
    )
    if not req:
        raise HTTPException(status_code=404, detail="Request not found")
    if req.status != "pending":
        raise HTTPException(status_code=400, detail="Request already reviewed")

    req.status = payload.status
    req.manager_notes = payload.manager_notes
    req.reviewed_by = current_user.id
    req.reviewed_at = utcnow()
    worker_name = req.worker.full_name if req.worker else "Unknown"
    log_action(
        db, org_id=current_user.organization_id, user=current_user,
        action=payload.status, entity_type="time_off", entity_id=req_id,
        description=f"{current_user.full_name} {payload.status} time-off request from {worker_name}",
    )
    db.commit()
    return _serialize(req)
