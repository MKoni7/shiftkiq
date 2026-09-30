from datetime import date, datetime
from typing import Optional

from pydantic import BaseModel


class HolidayBase(BaseModel):
    name: str
    date: date
    is_closed: bool = False
    custom_open_time: Optional[str] = None
    custom_close_time: Optional[str] = None
    notes: Optional[str] = None
    recurring: bool = False


class HolidayCreate(HolidayBase):
    pass


class HolidayUpdate(BaseModel):
    name: Optional[str] = None
    date: Optional[date] = None
    is_closed: Optional[bool] = None
    custom_open_time: Optional[str] = None
    custom_close_time: Optional[str] = None
    notes: Optional[str] = None
    recurring: Optional[bool] = None


class HolidayOut(HolidayBase):
    id: str
    organization_id: str
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True
