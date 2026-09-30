from sqlalchemy import Column, String, Date, Boolean, Text

from app.models._base import DBModel


class Holiday(DBModel):
    """Organisation-level holiday / special day."""

    __tablename__ = "holidays"

    organization_id = Column(String(36), nullable=False, index=True)
    name = Column(String(255), nullable=False)
    date = Column(Date, nullable=False, index=True)
    is_closed = Column(Boolean, default=False, nullable=False)
    custom_open_time = Column(String(10), nullable=True)   # e.g. "10:00"
    custom_close_time = Column(String(10), nullable=True)  # e.g. "16:00"
    notes = Column(Text, nullable=True)
    # If True the holiday repeats every year on the same month/day
    recurring = Column(Boolean, default=False, nullable=False)
