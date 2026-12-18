import uuid
from datetime import datetime

from sqlalchemy import Column, String, DateTime

from app.core.database import Base
from app.core.time import utcnow


class DBModel(Base):
    """Abstract base model with UUID primary key and timestamps."""

    __abstract__ = True

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    created_at = Column(DateTime, default=utcnow, nullable=False)
    updated_at = Column(
        DateTime,
        default=utcnow,
        onupdate=utcnow,
        nullable=False,
    )
