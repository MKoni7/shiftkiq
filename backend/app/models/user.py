from sqlalchemy import Boolean, Column, Date, Enum, Float, ForeignKey, Integer, JSON, String
from sqlalchemy.orm import relationship

from app.models._base import DBModel


# Default notification preferences for new users
DEFAULT_NOTIFICATION_PREFERENCES = {
    "open_shifts": "matching",        # "all" | "matching" | "none"
    "schedule_published": True,       # notify when schedule is published
    "shift_assigned": True,           # notify when assigned to a shift
    "shift_cancelled": True,          # notify when a shift is cancelled
    "shift_updated": True,            # notify when a shift you're on is updated
    "swap_requests": True,            # notify about swap requests
    "time_off_status": True,          # notify when time-off is approved/denied
    "shift_reminders": True,          # upcoming shift reminders
    "news_posts": True,               # organization news
    "email_notifications": False,     # also send emails for notifications
}


class User(DBModel):
    __tablename__ = "users"

    email = Column(String(255), unique=True, nullable=False, index=True)
    password_hash = Column(String(255), nullable=False)
    first_name = Column(String(100), nullable=False)
    last_name = Column(String(100), nullable=False)
    phone = Column(String(30), nullable=True)
    role = Column(Enum("manager", "worker", "admin", "owner"), nullable=False, default="worker")
    is_active = Column(Boolean, default=True)
    is_schedulable = Column(Boolean, default=True)  # whether this user appears in auto-scheduling

    organization_id = Column(String(36), ForeignKey("organizations.id"), nullable=False)
    worker_type_id = Column(String(36), ForeignKey("worker_types.id"), nullable=True)

    # HR fields
    hourly_rate = Column(Float, nullable=True)
    overtime_multiplier = Column(Float, default=1.5)
    max_hours_per_week = Column(Integer, default=40)
    min_hours_per_week = Column(Integer, default=0)
    seniority_date = Column(Date, nullable=True)  # hire date

    # Notification preferences (JSON)
    notification_preferences = Column(JSON, default=dict, nullable=False)

    # Custom privilege role (org-defined, optional)
    custom_role_id = Column(String(36), ForeignKey("custom_roles.id"), nullable=True)

    # Relationships
    organization = relationship("Organization", back_populates="users")
    worker_type_rel = relationship("WorkerType", back_populates="workers")
    assigned_shifts = relationship(
        "Shift", back_populates="assigned_worker", foreign_keys="Shift.assigned_to"
    )
    availability = relationship("Availability", back_populates="worker")
    availability_templates = relationship("AvailabilityTemplate", back_populates="worker")
    time_off_requests = relationship(
        "TimeOffRequest",
        back_populates="worker",
        foreign_keys="TimeOffRequest.worker_id",
    )
    notifications = relationship("Notification", back_populates="user")
    shift_bids = relationship("ShiftBid", back_populates="worker")
    swap_requests_sent = relationship(
        "ShiftSwapRequest",
        back_populates="requester",
        foreign_keys="ShiftSwapRequest.requester_id",
    )
    worker_types_assoc = relationship(
        "UserWorkerType", back_populates="user", cascade="all, delete-orphan"
    )
    custom_role = relationship("CustomRole", foreign_keys=[custom_role_id])

    @property
    def full_name(self) -> str:
        return f"{self.first_name} {self.last_name}"
