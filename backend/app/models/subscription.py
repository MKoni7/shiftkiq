from sqlalchemy import Column, DateTime, Enum, ForeignKey, Integer, String
from sqlalchemy.orm import relationship

from app.models._base import DBModel


class Subscription(DBModel):
    __tablename__ = "subscriptions"

    organization_id = Column(
        String(36), ForeignKey("organizations.id"), nullable=False, unique=True
    )
    stripe_customer_id = Column(String(255), nullable=True, unique=True)
    stripe_subscription_id = Column(String(255), nullable=True, unique=True)
    plan = Column(
        Enum("starter", "growth", "business", "enterprise"),
        nullable=False,
        default="starter",
    )
    status = Column(
        Enum("trialing", "active", "past_due", "canceled", "unpaid", "incomplete"),
        nullable=False,
        default="trialing",
    )
    employee_limit = Column(Integer, nullable=False, default=5)
    current_period_start = Column(DateTime, nullable=True)
    current_period_end = Column(DateTime, nullable=True)

    organization = relationship("Organization", back_populates="subscription")
