from sqlalchemy import Column, ForeignKey, String
from sqlalchemy.orm import relationship

from app.models._base import DBModel


class UserWorkerType(DBModel):
    """Many-to-many join table: a user can have multiple worker types (roles)."""
    __tablename__ = "user_worker_types"

    user_id = Column(String(36), ForeignKey("users.id"), nullable=False, index=True)
    worker_type_id = Column(String(36), ForeignKey("worker_types.id"), nullable=False, index=True)

    user = relationship("User", back_populates="worker_types_assoc")
    worker_type = relationship("WorkerType", back_populates="user_associations")
