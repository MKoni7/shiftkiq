from datetime import datetime
from typing import Optional

from pydantic import BaseModel


class SubscriptionPlan(BaseModel):
    id: str
    name: str
    employee_limit: int
    price_monthly: int  # cents
    price_yearly: int  # cents
    stripe_price_monthly: str
    stripe_price_yearly: str


class SubscriptionResponse(BaseModel):
    id: str
    organization_id: str
    plan: str
    status: str
    employee_limit: int
    current_period_start: Optional[datetime] = None
    current_period_end: Optional[datetime] = None
    stripe_customer_id: Optional[str] = None
    created_at: datetime

    model_config = {"from_attributes": True}


class CheckoutRequest(BaseModel):
    plan: str
    interval: str = "monthly"  # "monthly" or "yearly"


class CheckoutResponse(BaseModel):
    checkout_url: str


class PortalResponse(BaseModel):
    portal_url: str


class PlanListResponse(BaseModel):
    plans: list[SubscriptionPlan]
