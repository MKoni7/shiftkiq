from sqlalchemy import Boolean, Column, ForeignKey, Integer, String, Text, Time
from sqlalchemy.orm import relationship

from app.models._base import DBModel


class ShiftTemplate(DBModel):
    """Reusable shift pattern — generates Shift objects when a schedule is built."""

    __tablename__ = "shift_templates"

    organization_id = Column(String(36), ForeignKey("organizations.id"), nullable=False)
    worker_type_id = Column(String(36), ForeignKey("worker_types.id"), nullable=True)

    name = Column(String(200), nullable=False)
    day_of_week = Column(Integer, nullable=False)  # 0=Mon … 6=Sun
    start_time = Column(Time, nullable=False)
    end_time = Column(Time, nullable=False)
    required_count = Column(Integer, nullable=False, default=1)
    min_supervisors = Column(Integer, nullable=False, default=0)
    location = Column(String(200), nullable=True)
    notes = Column(Text, nullable=True)
    flexible_roles = Column(Boolean, nullable=False, default=False)

    # Relationships
    organization = relationship("Organization", back_populates="shift_templates")
    worker_type_rel = relationship("WorkerType", back_populates="shift_templates")
    generated_shifts = relationship("Shift", back_populates="template")
    slots = relationship("TemplateSlot", back_populates="template", cascade="all, delete-orphan", lazy="joined")
    role_requirements = relationship("TemplateRoleRequirement", back_populates="template", cascade="all, delete-orphan", lazy="joined")
