from sqlalchemy import Boolean, Column, DateTime, Enum, ForeignKey, String, Text
from sqlalchemy.orm import relationship

from app.models._base import DBModel


class SystemAnnouncement(DBModel):
    __tablename__ = "system_announcements"

    author_id = Column(String(36), ForeignKey("users.id"), nullable=False)
    title = Column(String(255), nullable=False)
    body = Column(Text, nullable=False)
    type = Column(
        Enum("info", "warning", "critical"),
        default="info",
        nullable=False,
    )
    is_active = Column(Boolean, default=True, nullable=False)
    expires_at = Column(DateTime, nullable=True)

    author = relationship("User", foreign_keys=[author_id])
