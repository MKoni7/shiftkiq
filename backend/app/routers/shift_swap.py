from datetime import datetime
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.dependencies import get_current_user, require_manager
from app.models.shift import Shift
from app.models.shift_swap import ShiftSwapRequest
from app.models.shift_bid import ShiftBid
from app.models.user import User
from app.schemas.shift_swap import ShiftBidCreate, SwapRequestCreate, SwapRequestReview
from app.services.audit_service import log_action
from app.services.notification_service import create_notification, notify_org
from app.services.push_service import send_push_to_user, send_push_to_org

router = APIRouter()


def _serialize_swap(req: ShiftSwapRequest) -> dict:
    return {
        "id": req.id,
        "shift_id": req.shift_id,
        "shift_title": req.shift.title if req.shift else None,
        "shift_date": str(req.shift.date) if req.shift else None,
        "requester_id": req.requester_id,
        "requester_name": req.requester.full_name if req.requester else None,
        "target_worker_id": req.target_worker_id,
        "target_worker_name": req.target_worker.full_name if req.target_worker else None,
        "responder_id": req.responder_id,
        "responder_name": req.responder.full_name if req.responder else None,
        "status": req.status,
        "reason": req.reason,
        "manager_notes": req.manager_notes,
        "created_at": req.created_at,
    }


# ── Swap Requests ──────────────────────────────────────────────────────────


@router.post("/swap", status_code=status.HTTP_201_CREATED)
def request_swap(
    payload: SwapRequestCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    shift = db.query(Shift).filter(
        Shift.id == payload.shift_id,
        Shift.assigned_to == current_user.id,
    ).first()
    if not shift:
        raise HTTPException(status_code=404, detail="Shift not found or not assigned to you")

    req = ShiftSwapRequest(
        shift_id=payload.shift_id,
        requester_id=current_user.id,
        target_worker_id=payload.target_worker_id,
        reason=payload.reason,
        status="pending",
    )
    db.add(req)
    db.flush()

    # Auto-open the shift for pickup so other workers can bid immediately
    if not payload.target_worker_id:
        shift.original_worker_id = current_user.id
        shift.assigned_to = None
        shift.status = "open"
        shift.is_open_for_pickup = True

        # Notify all org workers about the open shift
        notify_org(
            db,
            org_id=current_user.organization_id,
            title="Shift Available for Pickup",
            message=f"{current_user.full_name} released \"{shift.title}\" on {shift.date}. Bid now!",
            notif_type="shift_open",
            roles=["worker"],
            meta={"shift_id": shift.id, "swap_id": req.id},
        )
        send_push_to_org(
            db,
            org_id=current_user.organization_id,
            title="Shift Available for Pickup",
            body=f"{shift.title} on {shift.date} is now available",
            data={"type": "shift_open", "shift_id": shift.id},
            exclude_user_id=current_user.id,
        )

    log_action(
        db, org_id=current_user.organization_id, user=current_user,
        action="create", entity_type="shift_swap", entity_id=req.id,
        description=f"{current_user.full_name} requested swap for shift '{shift.title}'",
    )
    db.commit()
    db.refresh(req)
    return _serialize_swap(req)


@router.get("/swap/my")
def my_swap_requests(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    reqs = (
        db.query(ShiftSwapRequest)
        .filter(ShiftSwapRequest.requester_id == current_user.id)
        .order_by(ShiftSwapRequest.created_at.desc())
        .all()
    )
    return [_serialize_swap(r) for r in reqs]


@router.get("/swap/all")
def all_swap_requests(
    current_user: User = Depends(require_manager),
    db: Session = Depends(get_db),
):
    reqs = (
        db.query(ShiftSwapRequest)
        .join(User, User.id == ShiftSwapRequest.requester_id)
        .filter(User.organization_id == current_user.organization_id)
        .order_by(ShiftSwapRequest.created_at.desc())
        .all()
    )
    return [_serialize_swap(r) for r in reqs]


@router.put("/swap/{req_id}/review")
def review_swap(
    req_id: str,
    payload: SwapRequestReview,
    current_user: User = Depends(require_manager),
    db: Session = Depends(get_db),
):
    req = (
        db.query(ShiftSwapRequest)
        .join(User, User.id == ShiftSwapRequest.requester_id)
        .filter(
            ShiftSwapRequest.id == req_id,
            User.organization_id == current_user.organization_id,
        )
        .first()
    )
    if not req:
        raise HTTPException(status_code=404, detail="Request not found")
    if req.status not in ("pending", "pending_approval"):
        raise HTTPException(status_code=400, detail="Already reviewed")

    req.status = payload.status
    req.manager_notes = payload.manager_notes
    req.reviewed_by = current_user.id
    req.reviewed_at = datetime.utcnow()

    shift = req.shift

    if req.status == "approved":
        if req.responder_id:
            # Finalize the swap: assign shift to the responder
            shift.assigned_to = req.responder_id
            shift.status = "assigned"
            shift.is_open_for_pickup = False

            # Reject any remaining bids for this shift
            db.query(ShiftBid).filter(
                ShiftBid.shift_id == shift.id,
                ShiftBid.status == "pending",
            ).update({"status": "rejected"}, synchronize_session=False)

            # Notify both workers
            create_notification(
                db, user_id=req.requester_id,
                title="Swap Approved",
                message=f"Your swap for \"{shift.title}\" was approved. {req.responder.full_name if req.responder else 'Someone'} will cover it.",
                notif_type="swap_approved",
                meta={"swap_id": req.id, "shift_id": shift.id},
            )
            create_notification(
                db, user_id=req.responder_id,
                title="Swap Approved",
                message=f"You've been approved to take over \"{shift.title}\" on {shift.date}.",
                notif_type="swap_approved",
                meta={"swap_id": req.id, "shift_id": shift.id},
            )
        elif req.target_worker_id:
            # Direct swap with named target
            shift.assigned_to = req.target_worker_id
            create_notification(
                db, user_id=req.requester_id,
                title="Swap Approved",
                message=f"Your swap for \"{shift.title}\" was approved.",
                notif_type="swap_approved",
                meta={"swap_id": req.id, "shift_id": shift.id},
            )
        else:
            # No one has claimed it yet — keep it open
            pass

    elif req.status == "denied":
        # If the shift was opened and someone was pending, revert
        if req.responder_id:
            # Reopen the shift since the swap was denied
            shift.assigned_to = None
            shift.status = "open"
            shift.is_open_for_pickup = True
            req.responder_id = None

            create_notification(
                db, user_id=req.requester_id,
                title="Swap Denied",
                message=f"Your swap for \"{shift.title}\" was denied by management.",
                notif_type="swap_denied",
                meta={"swap_id": req.id, "shift_id": shift.id},
            )
        elif shift.is_open_for_pickup:
            # No responder yet — give shift back to original worker
            shift.assigned_to = req.requester_id
            shift.status = "assigned"
            shift.is_open_for_pickup = False
            shift.original_worker_id = None

            create_notification(
                db, user_id=req.requester_id,
                title="Swap Denied",
                message=f"Your swap for \"{shift.title}\" was denied. The shift has been reassigned to you.",
                notif_type="swap_denied",
                meta={"swap_id": req.id, "shift_id": shift.id},
            )

    requester_name = req.requester.full_name if req.requester else "Unknown"
    log_action(
        db, org_id=current_user.organization_id, user=current_user,
        action=payload.status, entity_type="shift_swap", entity_id=req_id,
        description=f"{current_user.full_name} {payload.status} swap request from {requester_name}",
    )
    db.commit()
    return _serialize_swap(req)


# ── Shift Bidding ──────────────────────────────────────────────────────────


@router.post("/bid", status_code=status.HTTP_201_CREATED)
def place_bid(
    payload: ShiftBidCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Worker bids on an open shift."""
    shift = db.query(Shift).filter(
        Shift.id == payload.shift_id,
        Shift.organization_id == current_user.organization_id,
        Shift.is_open_for_pickup == True,
    ).first()
    if not shift:
        raise HTTPException(status_code=404, detail="Open shift not found")

    existing = db.query(ShiftBid).filter(
        ShiftBid.shift_id == payload.shift_id,
        ShiftBid.worker_id == current_user.id,
    ).first()
    if existing:
        raise HTTPException(status_code=400, detail="Already bid on this shift")

    bid = ShiftBid(
        shift_id=payload.shift_id,
        worker_id=current_user.id,
        priority=payload.priority,
        message=payload.message,
    )
    db.add(bid)
    db.flush()

    # Link bid to any pending swap request for this shift and mark as pending_approval
    swap_req = (
        db.query(ShiftSwapRequest)
        .filter(
            ShiftSwapRequest.shift_id == payload.shift_id,
            ShiftSwapRequest.status == "pending",
        )
        .first()
    )
    if swap_req:
        swap_req.responder_id = current_user.id
        swap_req.status = "pending_approval"

    # Notify all managers in the org about the bid needing approval
    requester_name = swap_req.requester.full_name if swap_req and swap_req.requester else "A worker"
    notify_org(
        db,
        org_id=current_user.organization_id,
        title="Shift Swap Needs Approval",
        message=f"{current_user.full_name} wants to pick up {requester_name}'s shift \"{shift.title}\" on {shift.date}. Please review.",
        notif_type="swap_pending_approval",
        roles=["manager", "owner"],
        meta={"swap_id": swap_req.id if swap_req else None, "shift_id": shift.id, "bid_id": bid.id},
    )

    # Push notification to managers
    managers = (
        db.query(User)
        .filter(
            User.organization_id == current_user.organization_id,
            User.role.in_(["manager", "owner"]),
            User.is_active == True,
        )
        .all()
    )
    for mgr in managers:
        send_push_to_user(
            db,
            user_id=mgr.id,
            title="Shift Swap Needs Approval",
            body=f"{current_user.full_name} wants to take {requester_name}'s shift \"{shift.title}\"",
            data={"type": "swap_pending_approval", "swap_id": swap_req.id if swap_req else None},
        )

    log_action(
        db, org_id=current_user.organization_id, user=current_user,
        action="create", entity_type="shift_bid", entity_id=bid.id,
        description=f"{current_user.full_name} bid on shift '{shift.title}'",
    )
    db.commit()
    db.refresh(bid)
    return {
        "id": bid.id,
        "shift_id": bid.shift_id,
        "worker_id": bid.worker_id,
        "worker_name": current_user.full_name,
        "priority": bid.priority,
        "message": bid.message,
        "status": bid.status,
        "created_at": bid.created_at,
    }


@router.get("/bid/shift/{shift_id}")
def get_shift_bids(
    shift_id: str,
    current_user: User = Depends(require_manager),
    db: Session = Depends(get_db),
):
    bids = (
        db.query(ShiftBid)
        .join(Shift, Shift.id == ShiftBid.shift_id)
        .filter(ShiftBid.shift_id == shift_id, Shift.organization_id == current_user.organization_id)
        .order_by(ShiftBid.priority, ShiftBid.created_at)
        .all()
    )
    return [
        {
            "id": b.id,
            "shift_id": b.shift_id,
            "worker_id": b.worker_id,
            "worker_name": b.worker.full_name if b.worker else None,
            "worker_type_id": b.worker.worker_type_id if b.worker else None,
            "priority": b.priority,
            "message": b.message,
            "status": b.status,
            "created_at": b.created_at,
        }
        for b in bids
    ]


@router.post("/bid/{bid_id}/accept")
def accept_bid(
    bid_id: str,
    current_user: User = Depends(require_manager),
    db: Session = Depends(get_db),
):
    bid = db.query(ShiftBid).filter(ShiftBid.id == bid_id).first()
    if not bid:
        raise HTTPException(status_code=404, detail="Bid not found")

    shift = bid.shift
    if shift.organization_id != current_user.organization_id:
        raise HTTPException(status_code=403, detail="Forbidden")

    bid.status = "accepted"
    shift.assigned_to = bid.worker_id
    shift.status = "assigned"
    shift.is_open_for_pickup = False

    # Reject all other bids for this shift
    db.query(ShiftBid).filter(
        ShiftBid.shift_id == shift.id, ShiftBid.id != bid_id
    ).update({"status": "rejected"})

    worker_name = bid.worker.full_name if bid.worker else "Unknown"
    log_action(
        db, org_id=current_user.organization_id, user=current_user,
        action="accept", entity_type="shift_bid", entity_id=bid_id,
        description=f"{current_user.full_name} accepted bid from {worker_name} for shift '{shift.title}'",
    )
    db.commit()
    return {"detail": "Bid accepted", "worker_assigned": bid.worker.full_name}
