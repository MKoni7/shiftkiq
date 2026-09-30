from sqlalchemy import Column, String, Text, DateTime, ForeignKey
from sqlalchemy.orm import relationship

from app.models._base import DBModel


class AuditLog(DBModel):
    __tablename__ = "audit_logs"

    organization_id = Column(String(36), ForeignKey("organizations.id"), nullable=False, index=True)
    user_id = Column(String(36), ForeignKey("users.id"), nullable=True)
    user_name = Column(String(200), nullable=True)

    action = Column(String(50), nullable=False, index=True)  # e.g. "create", "update", "delete", "publish"
    entity_type = Column(String(50), nullable=False, index=True)  # e.g. "shift", "schedule", "availability"
    entity_id = Column(String(36), nullable=True)
    description = Column(Text, nullable=False)  # human-readable summary
    details = Column(Text, nullable=True)  # optional JSON blob of old/new values

    user = relationship("User", foreign_keys=[user_id])
