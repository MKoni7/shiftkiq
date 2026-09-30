from sqlalchemy import Column, Date, DateTime, Enum, ForeignKey, String, Text
from sqlalchemy.orm import relationship

from app.models._base import DBModel


class TimeOffRequest(DBModel):
    __tablename__ = "time_off_requests"

    worker_id = Column(String(36), ForeignKey("users.id"), nullable=False)
    start_date = Column(Date, nullable=False)
    end_date = Column(Date, nullable=False)
    reason = Column(Text, nullable=True)
    status = Column(
        Enum("pending", "approved", "denied"), default="pending", nullable=False
    )
    reviewed_by = Column(String(36), ForeignKey("users.id"), nullable=True)
    reviewed_at = Column(DateTime, nullable=True)
    manager_notes = Column(Text, nullable=True)

    worker = relationship(
        "User", back_populates="time_off_requests", foreign_keys=[worker_id]
    )
    reviewer = relationship("User", foreign_keys=[reviewed_by])
