from sqlalchemy import Column, ForeignKey, Integer, String
from sqlalchemy.orm import relationship

from app.models._base import DBModel


class TemplateSlot(DBModel):
    """A worker-type requirement within a shift template (e.g. 2× Barista)."""

    __tablename__ = "template_slots"

    template_id = Column(String(36), ForeignKey("shift_templates.id", ondelete="CASCADE"), nullable=False)
    worker_type_id = Column(String(36), ForeignKey("worker_types.id"), nullable=False)
    required_count = Column(Integer, nullable=False, default=1)

    # Relationships
    template = relationship("ShiftTemplate", back_populates="slots")
    worker_type_rel = relationship("WorkerType")
