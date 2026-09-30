from datetime import datetime
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.dependencies import get_current_user
from app.models.message import Conversation, ConversationParticipant, Message
from app.models.user import User
from app.schemas.message import (
    ConversationCreate,
    ConversationResponse,
    MessageCreate,
    MessageResponse,
    ParticipantSummary,
)
from app.services.push_service import send_push_to_user

router = APIRouter()


# ── Helpers ──────────────────────────────────────────────────────────────────

def _participant_summary(p: ConversationParticipant) -> dict:
    u = p.user
    return {
        "user_id": u.id,
        "full_name": u.full_name,
        "role": u.role,
        "worker_type_name": u.worker_type_rel.name if u.worker_type_rel else None,
    }


def _message_dict(m: Message) -> dict:
    return {
        "id": m.id,
        "conversation_id": m.conversation_id,
        "sender_id": m.sender_id,
        "sender_name": m.sender.full_name if m.sender else "Unknown",
        "body": m.body,
        "is_system": m.is_system,
        "delivered": False,
        "read": False,
        "delivered_at": None,
        "read_at": None,
        "created_at": m.created_at,
    }


def _parse_iso(ts: Optional[str]) -> Optional[datetime]:
    if not ts:
        return None
    try:
        return datetime.fromisoformat(ts)
    except Exception:
        return None


def _message_status_for_sender(m: Message, participants: List[ConversationParticipant]) -> dict:
    """Compute sender-facing message status.

    Delivered/read are considered complete when all non-sender participants reached
    that state for this message timestamp.
    """
    recipients = [p for p in participants if p.user_id != m.sender_id]
    if not recipients:
        return {
            "delivered": True,
            "read": True,
            "delivered_at": m.created_at,
            "read_at": m.created_at,
        }

    delivered_times: List[datetime] = []
    read_times: List[datetime] = []
    for p in recipients:
        delivered_at = _parse_iso(getattr(p, "last_delivered_at", None))
        if delivered_at and delivered_at >= m.created_at:
            delivered_times.append(delivered_at)

        read_at = _parse_iso(p.last_read_at)
        if read_at and read_at >= m.created_at:
            read_times.append(read_at)

    delivered = len(delivered_times) == len(recipients)
    read = len(read_times) == len(recipients)
    return {
        "delivered": delivered,
        "read": read,
        "delivered_at": max(delivered_times) if delivered_times else None,
        "read_at": max(read_times) if read_times else None,
    }


def _message_dict_with_status(m: Message, participants: List[ConversationParticipant]) -> dict:
    data = _message_dict(m)
    if not m.is_system:
        data.update(_message_status_for_sender(m, participants))
    return {
        "id": m.id,
        "conversation_id": m.conversation_id,
        "sender_id": m.sender_id,
        "sender_name": m.sender.full_name if m.sender else "Unknown",
        "body": m.body,
        "is_system": m.is_system,
        "delivered": data["delivered"],
        "read": data["read"],
        "delivered_at": data["delivered_at"],
        "read_at": data["read_at"],
        "created_at": m.created_at,
    }


def _conversation_dict(conv: Conversation, current_user_id: str, db: Session) -> dict:
    last_msg = (
        db.query(Message)
        .filter(Message.conversation_id == conv.id)
        .order_by(Message.created_at.desc())
        .first()
    )

    # Unread count: messages after user's last_read_at
    my_participant = next(
        (p for p in conv.participants if p.user_id == current_user_id), None
    )
    unread = 0
    if my_participant:
        q = db.query(func.count(Message.id)).filter(
            Message.conversation_id == conv.id,
            Message.sender_id != current_user_id,
        )
        if my_participant.last_read_at:
            q = q.filter(Message.created_at > my_participant.last_read_at)
        unread = q.scalar() or 0

    return {
        "id": conv.id,
        "title": conv.title,
        "is_group": conv.is_group,
        "is_team_chat": conv.is_team_chat,
        "participants": [_participant_summary(p) for p in conv.participants],
        "last_message": _message_dict_with_status(last_msg, conv.participants) if last_msg else None,
        "unread_count": unread,
        "created_at": conv.created_at,
    }


# ── Conversations ────────────────────────────────────────────────────────────

@router.get("/team-chat")
def get_or_create_team_chat(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Get or create the organization-wide team chat."""
    org_id = current_user.organization_id

    # Check for existing team chat
    team_conv = (
        db.query(Conversation)
        .filter(
            Conversation.organization_id == org_id,
            Conversation.is_team_chat == True,
        )
        .first()
    )

    if not team_conv:
        # Create team chat with all active org members
        team_conv = Conversation(
            organization_id=org_id,
            title="Team Chat",
            is_group=True,
            is_team_chat=True,
        )
        db.add(team_conv)
        db.flush()

        org_users = db.query(User).filter(
            User.organization_id == org_id,
            User.is_active == True,
        ).all()
        for u in org_users:
            db.add(ConversationParticipant(conversation_id=team_conv.id, user_id=u.id))

        # System message
        db.add(Message(
            conversation_id=team_conv.id,
            sender_id=current_user.id,
            body="Team chat created. Everyone in the organization is here!",
            is_system=True,
        ))
        db.commit()
        db.refresh(team_conv)
    else:
        # Auto-add current user if not already a participant (e.g. new employee)
        is_member = any(p.user_id == current_user.id for p in team_conv.participants)
        if not is_member:
            db.add(ConversationParticipant(conversation_id=team_conv.id, user_id=current_user.id))
            db.commit()
            db.refresh(team_conv)

    return _conversation_dict(team_conv, current_user.id, db)

@router.get("/conversations")
def list_conversations(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """List all conversations for current user."""
    conv_ids = (
        db.query(ConversationParticipant.conversation_id)
        .filter(ConversationParticipant.user_id == current_user.id)
        .subquery()
    )
    convos = (
        db.query(Conversation)
        .filter(Conversation.id.in_(conv_ids))
        .order_by(Conversation.updated_at.desc())
        .all()
    )
    # Mark that messages have been delivered to this user while listing conversations.
    db.query(ConversationParticipant).filter(
        ConversationParticipant.user_id == current_user.id
    ).update({"last_delivered_at": datetime.utcnow().isoformat()}, synchronize_session=False)
    db.commit()
    return [_conversation_dict(c, current_user.id, db) for c in convos]


@router.post("/conversations", status_code=status.HTTP_201_CREATED)
def create_conversation(
    payload: ConversationCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Create a new conversation. For 1-on-1, reuses existing conversation if one exists."""
    all_ids = list(set(payload.participant_ids + [current_user.id]))

    # Validate all participants are in same org
    users = db.query(User).filter(
        User.id.in_(all_ids),
        User.organization_id == current_user.organization_id,
        User.is_active == True,
    ).all()
    if len(users) != len(all_ids):
        raise HTTPException(status_code=400, detail="Invalid participant(s)")

    is_group = len(all_ids) > 2

    # Only managers/owners can create group chats
    if is_group and current_user.role not in ("manager", "owner", "admin"):
        raise HTTPException(status_code=403, detail="Only managers can create group chats")

    # For 1-on-1, check if conversation already exists
    if not is_group:
        other_id = [uid for uid in all_ids if uid != current_user.id][0]
        existing = (
            db.query(Conversation)
            .join(ConversationParticipant)
            .filter(
                Conversation.is_group == False,
                Conversation.organization_id == current_user.organization_id,
            )
            .all()
        )
        for conv in existing:
            pids = {p.user_id for p in conv.participants}
            if pids == set(all_ids):
                return _conversation_dict(conv, current_user.id, db)

    conv = Conversation(
        organization_id=current_user.organization_id,
        title=payload.title if is_group else None,
        is_group=is_group,
    )
    db.add(conv)
    db.flush()

    for uid in all_ids:
        db.add(ConversationParticipant(conversation_id=conv.id, user_id=uid))
    db.flush()

    # Send initial message if provided
    if payload.initial_message:
        msg = Message(
            conversation_id=conv.id,
            sender_id=current_user.id,
            body=payload.initial_message,
        )
        db.add(msg)

    db.commit()
    db.refresh(conv)
    return _conversation_dict(conv, current_user.id, db)


@router.get("/conversations/{conv_id}")
def get_conversation(
    conv_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    conv = db.query(Conversation).filter(Conversation.id == conv_id).first()
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found")
    if not any(p.user_id == current_user.id for p in conv.participants):
        raise HTTPException(status_code=403, detail="Not a participant")

    participant = next((p for p in conv.participants if p.user_id == current_user.id), None)
    if participant:
        participant.last_delivered_at = datetime.utcnow().isoformat()
        db.commit()
        db.refresh(conv)
    return _conversation_dict(conv, current_user.id, db)


# ── Messages ─────────────────────────────────────────────────────────────────

@router.get("/conversations/{conv_id}/messages")
def list_messages(
    conv_id: str,
    before: Optional[str] = Query(None),
    limit: int = Query(50, le=100),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Get messages in a conversation (newest first), with cursor pagination."""
    # Verify membership
    participant = (
        db.query(ConversationParticipant)
        .filter(
            ConversationParticipant.conversation_id == conv_id,
            ConversationParticipant.user_id == current_user.id,
        )
        .first()
    )
    if not participant:
        raise HTTPException(status_code=403, detail="Not a participant")

    q = db.query(Message).filter(Message.conversation_id == conv_id)
    if before:
        q = q.filter(Message.id < before)
    msgs = q.order_by(Message.created_at.desc()).limit(limit).all()

    # Mark delivered on chat fetch.
    participant.last_delivered_at = datetime.utcnow().isoformat()

    # Mark as read to preserve current UX behavior (opening chat marks seen).
    if msgs:
        participant.last_read_at = msgs[0].created_at.isoformat()
    db.commit()

    conv = db.query(Conversation).filter(Conversation.id == conv_id).first()
    participants = conv.participants if conv else []
    return [_message_dict_with_status(m, participants) for m in reversed(msgs)]


@router.post("/conversations/{conv_id}/messages", status_code=status.HTTP_201_CREATED)
def send_message(
    conv_id: str,
    payload: MessageCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Send a message in a conversation."""
    conv = db.query(Conversation).filter(Conversation.id == conv_id).first()
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found")
    if not any(p.user_id == current_user.id for p in conv.participants):
        raise HTTPException(status_code=403, detail="Not a participant")

    body = payload.body.strip()
    if not body:
        raise HTTPException(status_code=400, detail="Message body cannot be empty")

    msg = Message(
        conversation_id=conv_id,
        sender_id=current_user.id,
        body=body,
    )
    db.add(msg)
    db.flush()  # populate created_at

    # Update conversation updated_at to bump it in list ordering
    now = datetime.utcnow()
    conv.updated_at = now

    # Update sender's delivery/read markers for own outbound message stream.
    my_participant = next(
        (p for p in conv.participants if p.user_id == current_user.id), None
    )
    if my_participant:
        my_participant.last_delivered_at = now.isoformat()
        my_participant.last_read_at = now.isoformat()

    db.commit()
    db.refresh(msg)

    # Send push notifications to other participants
    for p in conv.participants:
        if p.user_id != current_user.id:
            # Determine display title for the conversation
            if conv.is_group and conv.title:
                push_title = conv.title
            else:
                push_title = current_user.full_name

            send_push_to_user(
                db,
                user_id=p.user_id,
                title=push_title,
                body=f"{current_user.first_name}: {body[:100]}",
                data={"type": "message", "conversation_id": conv_id},
            )

    return _message_dict_with_status(msg, conv.participants)


@router.post("/conversations/{conv_id}/read")
def mark_conversation_read(
    conv_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    participant = (
        db.query(ConversationParticipant)
        .filter(
            ConversationParticipant.conversation_id == conv_id,
            ConversationParticipant.user_id == current_user.id,
        )
        .first()
    )
    if not participant:
        raise HTTPException(status_code=403, detail="Not a participant")

    now = datetime.utcnow().isoformat()
    participant.last_delivered_at = now
    participant.last_read_at = now
    db.commit()
    return {"detail": "Marked as read"}


# ── Participant management ────────────────────────────────────────────────────

@router.post("/conversations/{conv_id}/participants")
def add_participants(
    conv_id: str,
    payload: dict,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Add participants to a group conversation. Manager-only."""
    if current_user.role not in ("manager", "owner", "admin"):
        raise HTTPException(status_code=403, detail="Only managers can add participants")

    conv = db.query(Conversation).filter(Conversation.id == conv_id).first()
    if not conv or not conv.is_group:
        raise HTTPException(status_code=404, detail="Group conversation not found")
    if not any(p.user_id == current_user.id for p in conv.participants):
        raise HTTPException(status_code=403, detail="Not a participant")

    user_ids = payload.get("user_ids", [])
    existing_ids = {p.user_id for p in conv.participants}
    added = []

    for uid in user_ids:
        if uid in existing_ids:
            continue
        u = db.query(User).filter(
            User.id == uid,
            User.organization_id == current_user.organization_id,
            User.is_active == True,
        ).first()
        if u:
            db.add(ConversationParticipant(conversation_id=conv_id, user_id=uid))
            added.append(u.full_name)

    if added:
        db.add(Message(
            conversation_id=conv_id,
            sender_id=current_user.id,
            body=f"{current_user.first_name} added {', '.join(added)} to the conversation",
            is_system=True,
        ))
        db.commit()
        db.refresh(conv)

    return _conversation_dict(conv, current_user.id, db)


@router.delete("/conversations/{conv_id}/participants/{user_id}")
def remove_participant(
    conv_id: str,
    user_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Remove a participant from a group conversation. Manager-only (or self-leave)."""
    conv = db.query(Conversation).filter(Conversation.id == conv_id).first()
    if not conv or not conv.is_group:
        raise HTTPException(status_code=404, detail="Group conversation not found")
    if not any(p.user_id == current_user.id for p in conv.participants):
        raise HTTPException(status_code=403, detail="Not a participant")

    # Only managers can remove others; anyone can leave themselves
    if user_id != current_user.id and current_user.role not in ("manager", "owner", "admin"):
        raise HTTPException(status_code=403, detail="Only managers can remove participants")

    participant = (
        db.query(ConversationParticipant)
        .filter(
            ConversationParticipant.conversation_id == conv_id,
            ConversationParticipant.user_id == user_id,
        )
        .first()
    )
    if not participant:
        raise HTTPException(status_code=404, detail="User is not a participant")

    removed_user = db.query(User).filter(User.id == user_id).first()
    db.delete(participant)

    if removed_user:
        action = "left" if user_id == current_user.id else f"was removed by {current_user.first_name}"
        db.add(Message(
            conversation_id=conv_id,
            sender_id=current_user.id,
            body=f"{removed_user.full_name} {action}",
            is_system=True,
        ))

    db.commit()
    db.refresh(conv)
    return _conversation_dict(conv, current_user.id, db)


@router.put("/conversations/{conv_id}")
def update_conversation(
    conv_id: str,
    payload: dict,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Update conversation title. Manager-only for group chats."""
    conv = db.query(Conversation).filter(Conversation.id == conv_id).first()
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found")
    if not any(p.user_id == current_user.id for p in conv.participants):
        raise HTTPException(status_code=403, detail="Not a participant")
    if conv.is_group and current_user.role not in ("manager", "owner", "admin"):
        raise HTTPException(status_code=403, detail="Only managers can rename group chats")

    new_title = payload.get("title")
    if new_title is not None:
        conv.title = new_title
        db.commit()
        db.refresh(conv)

    return _conversation_dict(conv, current_user.id, db)


# ── Unread total ─────────────────────────────────────────────────────────────

@router.get("/unread-count")
def total_unread_count(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Total unread message count across all conversations."""
    participants = (
        db.query(ConversationParticipant)
        .filter(ConversationParticipant.user_id == current_user.id)
        .all()
    )
    total = 0
    for p in participants:
        q = db.query(func.count(Message.id)).filter(
            Message.conversation_id == p.conversation_id,
            Message.sender_id != current_user.id,
        )
        if p.last_read_at:
            q = q.filter(Message.created_at > p.last_read_at)
        total += q.scalar() or 0
    return {"count": total}
