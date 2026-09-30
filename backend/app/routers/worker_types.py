from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.dependencies import get_current_user, require_manager
from app.models.user import User
from app.models.worker_type import WorkerType
from app.models.user_worker_type import UserWorkerType
from app.schemas.worker_type import WorkerTypeCreate, WorkerTypeResponse, WorkerTypeUpdate

router = APIRouter()


def _enrich(wt: WorkerType, db: Session) -> dict:
    # Count users who have this type via join table OR legacy column
    join_count = db.query(UserWorkerType).join(User).filter(
        UserWorkerType.worker_type_id == wt.id,
        User.is_active == True,
    ).count()
    legacy_count = db.query(User).filter(
        User.worker_type_id == wt.id,
        User.is_active == True,
        ~User.id.in_(
            db.query(UserWorkerType.user_id).filter(UserWorkerType.worker_type_id == wt.id)
        ),
    ).count()
    count = join_count + legacy_count
    return {
        "id": wt.id,
        "organization_id": wt.organization_id,
        "name": wt.name,
        "color": wt.color,
        "description": wt.description,
        "required_skills": wt.required_skills or [],
        "worker_count": count,
        "created_at": wt.created_at,
    }


@router.get("/", response_model=List[dict])
def list_worker_types(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    wts = db.query(WorkerType).filter(
        WorkerType.organization_id == current_user.organization_id
    ).all()
    return [_enrich(wt, db) for wt in wts]


@router.post("/", status_code=status.HTTP_201_CREATED)
def create_worker_type(
    payload: WorkerTypeCreate,
    current_user: User = Depends(require_manager),
    db: Session = Depends(get_db),
):
    wt = WorkerType(
        organization_id=current_user.organization_id,
        **payload.model_dump(),
    )
    db.add(wt)
    db.commit()
    db.refresh(wt)
    return _enrich(wt, db)


@router.put("/{wt_id}")
def update_worker_type(
    wt_id: str,
    payload: WorkerTypeUpdate,
    current_user: User = Depends(require_manager),
    db: Session = Depends(get_db),
):
    wt = db.query(WorkerType).filter(
        WorkerType.id == wt_id,
        WorkerType.organization_id == current_user.organization_id,
    ).first()
    if not wt:
        raise HTTPException(status_code=404, detail="Worker type not found")
    for field, value in payload.model_dump(exclude_none=True).items():
        setattr(wt, field, value)
    db.commit()
    db.refresh(wt)
    return _enrich(wt, db)


@router.delete("/{wt_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_worker_type(
    wt_id: str,
    current_user: User = Depends(require_manager),
    db: Session = Depends(get_db),
):
    wt = db.query(WorkerType).filter(
        WorkerType.id == wt_id,
        WorkerType.organization_id == current_user.organization_id,
    ).first()
    if not wt:
        raise HTTPException(status_code=404, detail="Worker type not found")
    db.delete(wt)
    db.commit()
