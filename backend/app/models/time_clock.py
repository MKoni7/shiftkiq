from sqlalchemy import Column, DateTime, ForeignKey, Numeric, String, Text
from sqlalchemy.orm import relationship

from app.models._base import DBModel


class TimeClock(DBModel):
    __tablename__ = "time_clocks"

    organization_id = Column(String(36), ForeignKey("organizations.id"), nullable=False)
    user_id = Column(String(36), ForeignKey("users.id"), nullable=False)
    shift_id = Column(String(36), ForeignKey("shifts.id"), nullable=True)

    clock_in = Column(DateTime, nullable=False)
    clock_out = Column(DateTime, nullable=True)
    total_hours = Column(Numeric(6, 2), nullable=True)  # computed on clock-out

    notes = Column(Text, nullable=True)
    manager_notes = Column(Text, nullable=True)
    status = Column(String(20), default="clocked_in", nullable=False)
    # statuses: clocked_in, clocked_out, approved, flagged

    # Relationships
    user = relationship("User", backref="time_clocks", foreign_keys=[user_id])
    shift = relationship("Shift", backref="time_clocks", foreign_keys=[shift_id])
