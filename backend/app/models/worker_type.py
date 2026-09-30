from sqlalchemy import Column, ForeignKey, JSON, String, Text
from sqlalchemy.orm import relationship

from app.models._base import DBModel


class WorkerType(DBModel):
    __tablename__ = "worker_types"

    organization_id = Column(String(36), ForeignKey("organizations.id"), nullable=False)
    name = Column(String(100), nullable=False)
    color = Column(String(7), default="#6366f1")  # hex colour for UI badges
    description = Column(Text, nullable=True)
    # List of required skill/certification strings
    required_skills = Column(JSON, default=list)

    # Relationships
    organization = relationship("Organization", back_populates="worker_types")
    workers = relationship("User", back_populates="worker_type_rel")
    user_associations = relationship("UserWorkerType", back_populates="worker_type", cascade="all, delete-orphan")
    shifts = relationship("Shift", back_populates="worker_type_rel")
    shift_templates = relationship("ShiftTemplate", back_populates="worker_type_rel")
