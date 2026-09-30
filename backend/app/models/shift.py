from sqlalchemy import Boolean, Column, Date, DateTime, Enum, ForeignKey, Integer, String, Text, Time
from sqlalchemy.orm import relationship

from app.models._base import DBModel


class Shift(DBModel):
    __tablename__ = "shifts"

    organization_id = Column(String(36), ForeignKey("organizations.id"), nullable=False)
    worker_type_id = Column(String(36), ForeignKey("worker_types.id"), nullable=False)
    schedule_id = Column(String(36), ForeignKey("schedule_drafts.id"), nullable=True)
    template_id = Column(String(36), ForeignKey("shift_templates.id"), nullable=True)

    title = Column(String(200), nullable=False)
    date = Column(Date, nullable=False, index=True)
    start_time = Column(Time, nullable=False)
    end_time = Column(Time, nullable=False)
    location = Column(String(200), nullable=True)
    notes = Column(Text, nullable=True)
    handover_notes = Column(Text, nullable=True)  # left by assigned worker at end

    required_count = Column(Integer, nullable=False, default=1)

    status = Column(
        Enum("open", "assigned", "completed", "cancelled"),
        default="open",
        nullable=False,
    )
    assigned_to = Column(String(36), ForeignKey("users.id"), nullable=True)

    # When a worker calls in sick / needs coverage
    is_open_for_pickup = Column(Boolean, default=False)
    # Urgent flag — set automatically on sick calls
    is_urgent = Column(Boolean, default=False)
    # Who was originally scheduled before opening for pickup
    original_worker_id = Column(String(36), ForeignKey("users.id"), nullable=True)
    # Sick / emergency call-out tracking
    call_out_reason = Column(String(200), nullable=True)
    called_out_at = Column(DateTime, nullable=True)

    # Relationships
    organization = relationship("Organization", back_populates="shifts")
    worker_type_rel = relationship("WorkerType", back_populates="shifts")
    schedule = relationship("ScheduleDraft", back_populates="shifts")
    assigned_worker = relationship(
        "User", back_populates="assigned_shifts", foreign_keys=[assigned_to]
    )
    bids = relationship("ShiftBid", back_populates="shift")
    swap_requests = relationship("ShiftSwapRequest", back_populates="shift")
    template = relationship("ShiftTemplate", back_populates="generated_shifts")
