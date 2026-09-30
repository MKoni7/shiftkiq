from sqlalchemy import Boolean, Column, ForeignKey, JSON, String, Text
from sqlalchemy.orm import relationship

from app.models._base import DBModel


class Notification(DBModel):
    __tablename__ = "notifications"

    user_id = Column(String(36), ForeignKey("users.id"), nullable=False)
    title = Column(String(255), nullable=False)
    message = Column(Text, nullable=False)
    # Plain string (was an Enum that didn't include types the code actually
    # sends, e.g. "shift_open", which made the notifications list crash).
    type = Column(String(50), default="general", nullable=False)
    is_read = Column(Boolean, default=False)
    # Deep-link metadata: {"shift_id": "...", "schedule_id": "..."}
    meta = Column(JSON, default=dict)

    user = relationship("User", back_populates="notifications")
