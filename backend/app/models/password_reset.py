from datetime import datetime, timedelta

from sqlalchemy import Column, DateTime, ForeignKey, String, Boolean

from app.models._base import DBModel
from app.core.time import utcnow


class PasswordResetToken(DBModel):
    __tablename__ = "password_reset_tokens"

    user_id = Column(String(36), ForeignKey("users.id"), nullable=False, index=True)
    token = Column(String(64), unique=True, nullable=False, index=True)
    expires_at = Column(DateTime, nullable=False, default=lambda: utcnow() + timedelta(hours=1))
    used = Column(Boolean, default=False)
