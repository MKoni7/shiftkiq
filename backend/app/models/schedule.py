from sqlalchemy import Column, Date, DateTime, Enum, Float, ForeignKey, JSON, String
from sqlalchemy.orm import relationship

from app.models._base import DBModel


class ScheduleDraft(DBModel):
    """A manager-created schedule for a given week."""

    __tablename__ = "schedule_drafts"

    organization_id = Column(String(36), ForeignKey("organizations.id"), nullable=False)
    week_start = Column(Date, nullable=False, index=True)
    status = Column(
        Enum("draft", "published", "archived"), default="draft", nullable=False
    )
    algorithm_used = Column(String(50), nullable=True)
    algorithm_params = Column(JSON, default=dict)
    generated_by = Column(String(36), ForeignKey("users.id"), nullable=True)
    published_at = Column(DateTime, nullable=True)

    # Snapshot stats stored when schedule is generated / published
    coverage_pct = Column(Float, nullable=True)
    estimated_cost = Column(Float, nullable=True)

    # Relationships
    organization = relationship("Organization", back_populates="schedules")
    generated_by_user = relationship("User", foreign_keys=[generated_by])
    shifts = relationship("Shift", back_populates="schedule")
