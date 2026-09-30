from sqlalchemy import Column, ForeignKey, String, Text
from sqlalchemy.orm import relationship

from app.models._base import DBModel


class NewsComment(DBModel):
    __tablename__ = "news_comments"

    post_id = Column(String(36), ForeignKey("news_posts.id", ondelete="CASCADE"), nullable=False)
    author_id = Column(String(36), ForeignKey("users.id"), nullable=False)
    body = Column(Text, nullable=False)

    post = relationship("NewsPost", back_populates="comments")
    author = relationship("User")
