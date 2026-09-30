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


class AvailabilityPeriod(DBModel):
    """A worker's recurring weekly availability for a date range (e.g. "Fall term").

    Days of the week with no slot inside a period mean "unavailable that day",
    so an explicit period can never be mistaken for "hasn't filled it in".
    """

    __tablename__ = "availability_periods"

    worker_id = Column(String(36), ForeignKey("users.id"), nullable=False, index=True)
    name = Column(String(100), nullable=False, default="My availability")
    start_date = Column(Date, nullable=False)
    end_date = Column(Date, nullable=True)  # None = ongoing
    notes = Column(Text, nullable=True)
    # Last time a "your availability is ending" reminder was sent for this period
    reminder_sent_at = Column(Date, nullable=True)

    worker = relationship("User")
    slots = relationship(
        "AvailabilityPeriodSlot", back_populates="period", cascade="all, delete-orphan"
    )


class AvailabilityPeriodSlot(DBModel):
    __tablename__ = "availability_period_slots"

    period_id = Column(String(36), ForeignKey("availability_periods.id"), nullable=False, index=True)
    day_of_week = Column(Integer, nullable=False)  # 0=Mon … 6=Sun
    start_time = Column(Time, nullable=False)
    end_time = Column(Time, nullable=False)

    period = relationship("AvailabilityPeriod", back_populates="slots")


class AvailabilityException(DBModel):
    """One-off dates a worker can't work (exam week, a trip) — no manager approval needed
    as long as it's outside the lock window."""

    __tablename__ = "availability_exceptions"

    worker_id = Column(String(36), ForeignKey("users.id"), nullable=False, index=True)
    start_date = Column(Date, nullable=False)
    end_date = Column(Date, nullable=False)
    reason = Column(String(200), nullable=True)

    worker = relationship("User")
