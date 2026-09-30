from sqlalchemy import Column, DateTime, Enum, ForeignKey, String, Text
from sqlalchemy.orm import relationship

from app.models._base import DBModel


class ShiftSwapRequest(DBModel):
    """Request to give away or swap a shift with another worker."""

    __tablename__ = "shift_swap_requests"

    shift_id = Column(String(36), ForeignKey("shifts.id"), nullable=False)
    requester_id = Column(String(36), ForeignKey("users.id"), nullable=False)
    # If None the shift is posted as open for anyone to take
    target_worker_id = Column(String(36), ForeignKey("users.id"), nullable=True)
    # Worker who claimed / responded to the open swap
    responder_id = Column(String(36), ForeignKey("users.id"), nullable=True)
    status = Column(
        Enum("pending", "pending_approval", "approved", "denied", "cancelled"),
        default="pending",
        nullable=False,
    )
    reason = Column(Text, nullable=True)
    manager_notes = Column(Text, nullable=True)
    reviewed_by = Column(String(36), ForeignKey("users.id"), nullable=True)
    reviewed_at = Column(DateTime, nullable=True)

    shift = relationship("Shift", back_populates="swap_requests")
    requester = relationship(
        "User", back_populates="swap_requests_sent", foreign_keys=[requester_id]
    )
    target_worker = relationship("User", foreign_keys=[target_worker_id])
    responder = relationship("User", foreign_keys=[responder_id])
    reviewer = relationship("User", foreign_keys=[reviewed_by])
