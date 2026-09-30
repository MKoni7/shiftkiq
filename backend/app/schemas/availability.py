from datetime import date, datetime, time
from typing import List, Optional

from pydantic import BaseModel


class AvailabilitySlot(BaseModel):
    day_of_week: int  # 0=Mon, 6=Sun
    start_time: time
    end_time: time
    notes: Optional[str] = None


class AvailabilitySubmit(BaseModel):
    week_start: date
    slots: List[AvailabilitySlot]


class ManagerAvailabilitySubmit(BaseModel):
    worker_id: str
    week_start: date
    slots: List[AvailabilitySlot]


class AvailabilityResponse(BaseModel):
    id: str
    worker_id: str
    week_start: date
    day_of_week: int
    start_time: time
    end_time: time
    notes: Optional[str] = None
    created_at: datetime

    model_config = {"from_attributes": True}


class AvailabilityTemplateSlot(BaseModel):
    day_of_week: int
    start_time: time
    end_time: time
    is_available: bool = True


class AvailabilityTemplateSubmit(BaseModel):
    slots: List[AvailabilityTemplateSlot]


class AvailabilityTemplateResponse(BaseModel):
    id: str
    worker_id: str
    day_of_week: int
    start_time: time
    end_time: time
    is_available: bool

    model_config = {"from_attributes": True}
