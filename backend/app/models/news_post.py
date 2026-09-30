from sqlalchemy import Column, ForeignKey, String, Text, Boolean
from sqlalchemy.orm import relationship

from app.models._base import DBModel


class NewsPost(DBModel):
    __tablename__ = "news_posts"

    organization_id = Column(String(36), ForeignKey("organizations.id"), nullable=False)
    author_id = Column(String(36), ForeignKey("users.id"), nullable=False)
    title = Column(String(255), nullable=False)
    body = Column(Text, nullable=False)
    is_pinned = Column(Boolean, default=False)
    comments_disabled = Column(Boolean, default=False, nullable=False)

    organization = relationship("Organization")
    author = relationship("User")
    comments = relationship("NewsComment", back_populates="post", cascade="all, delete-orphan", order_by="NewsComment.created_at")
