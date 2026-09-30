from sqlalchemy import Boolean, Column, Enum, ForeignKey, JSON, String, Text
from sqlalchemy.orm import relationship

from app.models._base import DBModel


class Notification(DBModel):
    __tablename__ = "notifications"

    user_id = Column(String(36), ForeignKey("users.id"), nullable=False)
    title = Column(String(255), nullable=False)
    message = Column(Text, nullable=False)
    type = Column(
        Enum(
            "shift_assigned",
            "shift_available",
            "shift_open_for_pickup",
            "swap_request",
            "swap_pending_approval",
            "swap_approved",
            "swap_denied",
            "time_off_approved",
            "time_off_denied",
            "schedule_published",
            "general",
        ),
        default="general",
        nullable=False,
    )
    is_read = Column(Boolean, default=False)
    # Deep-link metadata: {"shift_id": "...", "schedule_id": "..."}
    meta = Column(JSON, default=dict)

    user = relationship("User", back_populates="notifications")
