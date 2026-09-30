from datetime import date, datetime
from typing import Optional

from pydantic import BaseModel


class TimeOffCreate(BaseModel):
    start_date: date
    end_date: date
    reason: Optional[str] = None


class TimeOffReview(BaseModel):
    status: str  # "approved" | "denied"
    manager_notes: Optional[str] = None


class TimeOffResponse(BaseModel):
    id: str
    worker_id: str
    worker_name: Optional[str] = None
    start_date: date
    end_date: date
    reason: Optional[str] = None
    status: str
    manager_notes: Optional[str] = None
    reviewed_by: Optional[str] = None
    reviewed_at: Optional[datetime] = None
    created_at: datetime

    model_config = {"from_attributes": True}
