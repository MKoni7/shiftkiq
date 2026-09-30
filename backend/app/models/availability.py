from sqlalchemy import Column, Date, ForeignKey, Integer, String, Text, Time
from sqlalchemy.orm import relationship

from app.models._base import DBModel


class Availability(DBModel):
    """Weekly availability submitted by a worker for a specific week."""

    __tablename__ = "availabilities"

    worker_id = Column(String(36), ForeignKey("users.id"), nullable=False)
    week_start = Column(Date, nullable=False)   # Monday of the target week
    day_of_week = Column(Integer, nullable=False)  # 0=Mon … 6=Sun
    start_time = Column(Time, nullable=False)
    end_time = Column(Time, nullable=False)
    notes = Column(Text, nullable=True)

    worker = relationship("User", back_populates="availability")


class AvailabilityTemplate(DBModel):
    """Standing / default weekly availability for a worker."""

    __tablename__ = "availability_templates"

    worker_id = Column(String(36), ForeignKey("users.id"), nullable=False)
    day_of_week = Column(Integer, nullable=False)
    start_time = Column(Time, nullable=False)
    end_time = Column(Time, nullable=False)
    is_available = Column(Integer, default=1)  # 1=available, 0=unavailable

    worker = relationship("User", back_populates="availability_templates")
