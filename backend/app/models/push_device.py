from sqlalchemy import Column, ForeignKey, String
from sqlalchemy.orm import relationship

from app.models._base import DBModel


class PushDevice(DBModel):
    """Stores push notification device tokens for each user."""
    __tablename__ = "push_devices"

    user_id = Column(String(36), ForeignKey("users.id"), nullable=False)
    token = Column(String(512), nullable=False, unique=True)
    platform = Column(String(20), nullable=False)  # "ios", "web"

    user = relationship("User")
