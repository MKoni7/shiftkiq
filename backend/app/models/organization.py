import secrets

from sqlalchemy import Boolean, Column, JSON, String
from sqlalchemy.orm import relationship

from app.models._base import DBModel


class Organization(DBModel):
    __tablename__ = "organizations"

    name = Column(String(255), nullable=False)
    slug = Column(String(100), unique=True, nullable=False)
    timezone = Column(String(50), default="America/New_York")
    # Scheduling rules: min_hours_between_shifts, allow_overtime, etc.
    settings = Column(JSON, default=dict)
    invite_code = Column(
        String(16),
        unique=True,
        nullable=False,
        default=lambda: secrets.token_urlsafe(10),
    )
    is_active = Column(Boolean, default=True)

    # Relationships
    users = relationship("User", back_populates="organization")
    worker_types = relationship("WorkerType", back_populates="organization")
    shifts = relationship("Shift", back_populates="organization")
    shift_templates = relationship("ShiftTemplate", back_populates="organization")
    schedules = relationship("ScheduleDraft", back_populates="organization")
    subscription = relationship("Subscription", back_populates="organization", uselist=False)
