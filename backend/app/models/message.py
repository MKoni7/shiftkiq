from sqlalchemy import Boolean, Column, ForeignKey, String, Text
from sqlalchemy.orm import relationship

from app.models._base import DBModel


class Conversation(DBModel):
    __tablename__ = "conversations"

    organization_id = Column(String(36), ForeignKey("organizations.id"), nullable=False)
    # Nullable title — NULL means direct 1-on-1 conversation
    title = Column(String(255), nullable=True)
    is_group = Column(Boolean, default=False)
    is_team_chat = Column(Boolean, default=False)

    organization = relationship("Organization")
    participants = relationship("ConversationParticipant", back_populates="conversation", cascade="all, delete-orphan")
    messages = relationship("Message", back_populates="conversation", cascade="all, delete-orphan")


class ConversationParticipant(DBModel):
    __tablename__ = "conversation_participants"

    conversation_id = Column(String(36), ForeignKey("conversations.id"), nullable=False)
    user_id = Column(String(36), ForeignKey("users.id"), nullable=False)
    # Last time messages were delivered to this participant (conversation list/chat fetch)
    last_delivered_at = Column(String(30), nullable=True)
    last_read_at = Column(String(30), nullable=True)

    conversation = relationship("Conversation", back_populates="participants")
    user = relationship("User")


class Message(DBModel):
    __tablename__ = "messages"

    conversation_id = Column(String(36), ForeignKey("conversations.id"), nullable=False)
    sender_id = Column(String(36), ForeignKey("users.id"), nullable=False)
    body = Column(Text, nullable=False)
    is_system = Column(Boolean, default=False)

    conversation = relationship("Conversation", back_populates="messages")
    sender = relationship("User")
