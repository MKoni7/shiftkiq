from datetime import datetime
from typing import List, Optional

from pydantic import BaseModel


# ── Conversations ────────────────────────────────────────────────────────────

class ConversationCreate(BaseModel):
    participant_ids: List[str]
    title: Optional[str] = None
    initial_message: Optional[str] = None


class ParticipantSummary(BaseModel):
    user_id: str
    full_name: str
    role: str
    worker_type_name: Optional[str] = None


class ConversationResponse(BaseModel):
    id: str
    title: Optional[str]
    is_group: bool
    is_team_chat: bool
    participants: List[ParticipantSummary]
    last_message: Optional["MessageResponse"] = None
    unread_count: int = 0
    created_at: datetime

    model_config = {"from_attributes": True}


# ── Messages ─────────────────────────────────────────────────────────────────

class MessageCreate(BaseModel):
    body: str


class MessageResponse(BaseModel):
    id: str
    conversation_id: str
    sender_id: str
    sender_name: str
    body: str
    is_system: bool
    delivered: bool = False
    read: bool = False
    delivered_at: Optional[datetime] = None
    read_at: Optional[datetime] = None
    created_at: datetime

    model_config = {"from_attributes": True}


# ── Push devices ─────────────────────────────────────────────────────────────

class PushDeviceRegister(BaseModel):
    token: str
    platform: str  # "ios" | "web"
