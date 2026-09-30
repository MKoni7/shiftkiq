from sqlalchemy import Column, Enum, ForeignKey, Integer, String, Text
from sqlalchemy.orm import relationship

from app.models._base import DBModel


class ShiftBid(DBModel):
    """Worker expresses interest in picking up an open shift."""

    __tablename__ = "shift_bids"

    shift_id = Column(String(36), ForeignKey("shifts.id"), nullable=False)
    worker_id = Column(String(36), ForeignKey("users.id"), nullable=False)
    # Worker-ranked priority when bidding on multiple open shifts simultaneously
    priority = Column(Integer, default=1)
    message = Column(Text, nullable=True)
    status = Column(
        Enum("pending", "accepted", "rejected"), default="pending", nullable=False
    )

    shift = relationship("Shift", back_populates="bids")
    worker = relationship("User", back_populates="shift_bids")
