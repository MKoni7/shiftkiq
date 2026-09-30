from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.dependencies import get_current_user
from app.models.push_device import PushDevice
from app.models.user import User
from app.schemas.message import PushDeviceRegister

router = APIRouter()


@router.post("/register")
def register_device(
    payload: PushDeviceRegister,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Register or update a push notification device token."""
    if payload.platform not in ("ios", "web"):
        raise HTTPException(status_code=400, detail="Platform must be 'ios' or 'web'")

    # Upsert: if token already exists, update the user_id / platform
    existing = db.query(PushDevice).filter(PushDevice.token == payload.token).first()
    if existing:
        existing.user_id = current_user.id
        existing.platform = payload.platform
    else:
        db.add(PushDevice(
            user_id=current_user.id,
            token=payload.token,
            platform=payload.platform,
        ))
    db.commit()
    return {"detail": "Device registered"}


@router.delete("/unregister")
def unregister_device(
    payload: PushDeviceRegister,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Remove a push notification device token."""
    device = db.query(PushDevice).filter(
        PushDevice.token == payload.token,
        PushDevice.user_id == current_user.id,
    ).first()
    if device:
        db.delete(device)
        db.commit()
    return {"detail": "Device unregistered"}
