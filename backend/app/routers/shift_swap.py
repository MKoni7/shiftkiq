from datetime import datetime
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel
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
from app.services.swap_eligibility import auto_approve_blocker, eligible_takers, why_not
from app.routers.scheduling_settings import get_swap_rules
from app.models.organization import Organization
from app.core.time import utcnow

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


def _org_settings(db: Session, org_id: str) -> dict:
    org = db.query(Organization).filter(Organization.id == org_id).first()
    return (org.settings or {}) if org else {}


def _notify_takers(db: Session, shift: Shift, requester: User, swap_id: str, rules: dict) -> int:
    """Tell the right people a shift is up for grabs. Returns how many were notified."""
    if rules.get("notify_only_eligible", True):
        takers = eligible_takers(db, shift)
    else:
        takers = db.query(User).filter(
            User.organization_id == shift.organization_id, User.is_active == True,  # noqa: E712
            User.role == "worker", User.id != requester.id,
        ).all()
    when = f"{shift.date.strftime('%a %b')} {shift.date.day}, {shift.start_time.strftime('%H:%M')}–{shift.end_time.strftime('%H:%M')}"
    for w in takers:
        create_notification(
            db, user_id=w.id,
            title="Shift up for grabs",
            message=f"{requester.full_name} is giving away \"{shift.title}\" on {when}. You're free and qualified — tap to pick it up.",
            notif_type="shift_open",
            meta={"shift_id": shift.id, "swap_id": swap_id},
        )
        send_push_to_user(
            db, user_id=w.id, title="Shift up for grabs",
            body=f"{shift.title} · {when}", data={"type": "shift_open", "shift_id": shift.id},
        )
    return len(takers)


@router.get("/swap/eligible/{shift_id}")
def who_can_cover(
    shift_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """People who could take this shift (for picking a named swap partner)."""
    shift = db.query(Shift).filter(
        Shift.id == shift_id, Shift.organization_id == current_user.organization_id
    ).first()
    if not shift:
        raise HTTPException(status_code=404, detail="Shift not found")
    if current_user.role == "worker" and current_user.id not in (shift.assigned_to, shift.original_worker_id):
        raise HTTPException(status_code=403, detail="Not your shift")
    return [{"id": w.id, "name": w.full_name} for w in eligible_takers(db, shift)]


@router.post("/swap", status_code=status.HTTP_201_CREATED)
def request_swap(
    payload: SwapRequestCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    shift = db.query(Shift).filter(
        Shift.id == payload.shift_id,
        Shift.assigned_to == current_user.id,
        Shift.organization_id == current_user.organization_id,
    ).first()
    if not shift:
        raise HTTPException(status_code=404, detail="Shift not found or not assigned to you")
    if db.query(ShiftSwapRequest).filter(
        ShiftSwapRequest.shift_id == shift.id,
        ShiftSwapRequest.status.in_(["pending", "pending_approval"]),
    ).first():
        raise HTTPException(status_code=400, detail="There's already an open swap request for this shift")

    target = None
    if payload.target_worker_id:
        target = db.query(User).filter(
            User.id == payload.target_worker_id,
            User.organization_id == current_user.organization_id,
            User.is_active == True,  # noqa: E712
        ).first()
        if not target:
            raise HTTPException(status_code=404, detail="Teammate not found")
        reason = why_not(db, shift, target, voluntary=True)
        if reason:
            raise HTTPException(status_code=400, detail=f"{target.first_name} can't take this shift: {reason}")

    req = ShiftSwapRequest(
        shift_id=payload.shift_id,
        requester_id=current_user.id,
        target_worker_id=payload.target_worker_id,
        reason=payload.reason,
        status="pending",
    )
    db.add(req)
    db.flush()

    rules = get_swap_rules(_org_settings(db, current_user.organization_id))
    notified = 0
    if target:
        # Named swap: ask the teammate; managers approve once they've agreed
        create_notification(
            db, user_id=target.id, title="Can you cover a shift?",
            message=f"{current_user.full_name} asked you to take \"{shift.title}\" on {shift.date}.",
            notif_type="swap_request", meta={"shift_id": shift.id, "swap_id": req.id},
        )
        send_push_to_user(db, user_id=target.id, title="Can you cover a shift?",
                          body=f"{current_user.full_name}: {shift.title} on {shift.date}",
                          data={"type": "swap_request", "swap_id": req.id})
        notified = 1
    else:
        # Open swap: release the shift and notify only people who can take it
        shift.original_worker_id = current_user.id
        shift.assigned_to = None
        shift.status = "open"
        shift.is_open_for_pickup = True
        db.flush()
        notified = _notify_takers(db, shift, current_user, req.id, rules)

    log_action(
        db, org_id=current_user.organization_id, user=current_user,
        action="create", entity_type="shift_swap", entity_id=req.id,
        description=f"{current_user.full_name} requested swap for shift '{shift.title}' ({notified} teammate(s) notified)",
    )
    db.commit()
    db.refresh(req)
    return {**_serialize_swap(req), "notified_count": notified}


class SwapResponse(BaseModel):
    accept: bool


@router.post("/swap/{req_id}/respond")
def respond_to_named_swap(
    req_id: str,
    payload: SwapResponse,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """The named teammate accepts or declines covering a shift."""
    req = db.query(ShiftSwapRequest).filter(
        ShiftSwapRequest.id == req_id,
        ShiftSwapRequest.target_worker_id == current_user.id,
        ShiftSwapRequest.status == "pending",
    ).first()
    if not req:
        raise HTTPException(status_code=404, detail="Request not found")
    shift = req.shift
    if not payload.accept:
        req.status = "denied"
        req.manager_notes = f"Declined by {current_user.full_name}"
        create_notification(
            db, user_id=req.requester_id, title="Swap declined",
            message=f"{current_user.full_name} can't take \"{shift.title}\" on {shift.date}.",
            notif_type="swap_denied", meta={"swap_id": req.id, "shift_id": shift.id},
        )
        db.commit()
        return _serialize_swap(req)

    reason = why_not(db, shift, current_user, voluntary=True)
    if reason:
        raise HTTPException(status_code=400, detail=f"You can't take this shift: {reason}")
    rules = get_swap_rules(_org_settings(db, current_user.organization_id))
    blocker = auto_approve_blocker(db, shift, current_user, rules)
    if blocker is None:
        _finalize_swap(db, req, shift, current_user, None, "Auto-approved: every rule checked")
    else:
        req.responder_id = current_user.id
        req.status = "pending_approval"
        for mgr in db.query(User).filter(
            User.organization_id == current_user.organization_id,
            User.role.in_(["manager", "owner"]), User.is_active == True,  # noqa: E712
        ):
            create_notification(
                db, user_id=mgr.id, title="Shift swap needs approval",
                message=f"{current_user.full_name} agreed to cover {req.requester.full_name}'s \"{shift.title}\" on {shift.date}. Needs a look because it {blocker}.",
                notif_type="swap_pending_approval", meta={"swap_id": req.id, "shift_id": shift.id},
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


@router.get("/swap/incoming")
def incoming_swap_requests(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Requests where a teammate asked *me* to cover their shift."""
    reqs = (
        db.query(ShiftSwapRequest)
        .filter(ShiftSwapRequest.target_worker_id == current_user.id, ShiftSwapRequest.status == "pending")
        .order_by(ShiftSwapRequest.created_at.desc())
        .all()
    )
    out = []
    for r in reqs:
        d = _serialize_swap(r)
        if r.shift:
            d["shift_time"] = f"{r.shift.start_time.strftime('%H:%M')}–{r.shift.end_time.strftime('%H:%M')}"
        out.append(d)
    return out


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
    req.reviewed_at = utcnow()

    shift = req.shift

    if req.status == "approved":
        taker_id = req.responder_id or req.target_worker_id
        if taker_id:
            taker = db.query(User).filter(User.id == taker_id).first()
            why = why_not(db, shift, taker, voluntary=True) if taker else "not found"
            if why and why != "it's your own shift":
                raise HTTPException(status_code=400, detail=f"Can't approve: {taker.full_name if taker else 'taker'} {why}")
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


def _finalize_swap(db: Session, swap_req: Optional[ShiftSwapRequest], shift: Shift, taker: User,
                   reviewer: Optional[User], note: Optional[str]) -> None:
    """Give *shift* to *taker*, close the swap and bids, and tell everyone."""
    shift.assigned_to = taker.id
    shift.status = "assigned"
    shift.is_open_for_pickup = False
    shift.is_urgent = False
    db.query(ShiftBid).filter(
        ShiftBid.shift_id == shift.id, ShiftBid.worker_id != taker.id, ShiftBid.status == "pending",
    ).update({"status": "rejected"}, synchronize_session=False)
    db.query(ShiftBid).filter(
        ShiftBid.shift_id == shift.id, ShiftBid.worker_id == taker.id,
    ).update({"status": "accepted"}, synchronize_session=False)
    if swap_req:
        swap_req.status = "approved"
        swap_req.responder_id = taker.id
        swap_req.reviewed_by = reviewer.id if reviewer else None
        swap_req.reviewed_at = utcnow()
        swap_req.manager_notes = note
        create_notification(
            db, user_id=swap_req.requester_id, title="Your shift is covered",
            message=f"{taker.full_name} is taking \"{shift.title}\" on {shift.date}.",
            notif_type="swap_approved", meta={"swap_id": swap_req.id, "shift_id": shift.id},
        )
    create_notification(
        db, user_id=taker.id, title="Shift confirmed",
        message=f"You're on \"{shift.title}\" on {shift.date} {shift.start_time.strftime('%H:%M')}–{shift.end_time.strftime('%H:%M')}.",
        notif_type="swap_approved", meta={"shift_id": shift.id},
    )


@router.post("/bid", status_code=status.HTTP_201_CREATED)
def place_bid(
    payload: ShiftBidCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Worker offers to take an open shift. Auto-approved when the org allows it
    and every check passes; otherwise managers get one approval request."""
    shift = db.query(Shift).filter(
        Shift.id == payload.shift_id,
        Shift.organization_id == current_user.organization_id,
        Shift.is_open_for_pickup == True,  # noqa: E712
    ).first()
    if not shift:
        raise HTTPException(status_code=404, detail="Open shift not found")

    reason = why_not(db, shift, current_user, voluntary=True)
    if reason:
        raise HTTPException(status_code=400, detail=f"You can't take this shift: {reason}")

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

    swap_req = (
        db.query(ShiftSwapRequest)
        .filter(ShiftSwapRequest.shift_id == payload.shift_id, ShiftSwapRequest.status == "pending")
        .first()
    )
    rules = get_swap_rules(_org_settings(db, current_user.organization_id))
    blocker = auto_approve_blocker(db, shift, current_user, rules)
    requester_name = swap_req.requester.full_name if swap_req and swap_req.requester else "A teammate"
    managers = db.query(User).filter(
        User.organization_id == current_user.organization_id,
        User.role.in_(["manager", "owner"]),
        User.is_active == True,  # noqa: E712
    ).all()

    if blocker is None:
        _finalize_swap(db, swap_req, shift, current_user, None, "Auto-approved: every rule checked")
        for mgr in managers:
            create_notification(
                db, user_id=mgr.id, title="Shift swap auto-approved",
                message=f"{current_user.full_name} is covering {requester_name}'s \"{shift.title}\" on {shift.date}. All rules checked — nothing to do.",
                notif_type="swap_approved", meta={"shift_id": shift.id},
            )
        outcome = "approved"
    else:
        # First taker becomes the proposed responder; later bids queue up for the manager
        if swap_req and not swap_req.responder_id:
            swap_req.responder_id = current_user.id
            swap_req.status = "pending_approval"
        for mgr in managers:
            create_notification(
                db, user_id=mgr.id, title="Shift swap needs approval",
                message=f"{current_user.full_name} wants to pick up {requester_name}'s \"{shift.title}\" on {shift.date}. Needs a look because it {blocker}.",
                notif_type="swap_pending_approval",
                meta={"swap_id": swap_req.id if swap_req else None, "shift_id": shift.id, "bid_id": bid.id},
            )
            send_push_to_user(
                db, user_id=mgr.id, title="Shift swap needs approval",
                body=f"{current_user.full_name} wants to take {requester_name}'s \"{shift.title}\"",
                data={"type": "swap_pending_approval", "swap_id": swap_req.id if swap_req else None},
            )
        outcome = "pending_approval"

    log_action(
        db, org_id=current_user.organization_id, user=current_user,
        action="create", entity_type="shift_bid", entity_id=bid.id,
        description=f"{current_user.full_name} offered to take shift '{shift.title}' ({outcome})",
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
        "outcome": outcome,
        "needs_approval_because": blocker if outcome != "approved" else None,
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

    reason = why_not(db, shift, bid.worker, voluntary=True)
    if reason:
        raise HTTPException(status_code=400, detail=f"{bid.worker.full_name} can't take this shift anymore: {reason}")
    swap_req = db.query(ShiftSwapRequest).filter(
        ShiftSwapRequest.shift_id == shift.id,
        ShiftSwapRequest.status.in_(["pending", "pending_approval"]),
    ).first()
    _finalize_swap(db, swap_req, shift, bid.worker, current_user, None)

    worker_name = bid.worker.full_name if bid.worker else "Unknown"
    log_action(
        db, org_id=current_user.organization_id, user=current_user,
        action="accept", entity_type="shift_bid", entity_id=bid_id,
        description=f"{current_user.full_name} accepted bid from {worker_name} for shift '{shift.title}'",
    )
    db.commit()
    return {"detail": "Bid accepted", "worker_assigned": bid.worker.full_name}
