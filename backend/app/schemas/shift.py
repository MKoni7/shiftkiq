from datetime import date, datetime, time
from typing import Optional

from typing import Literal

from pydantic import BaseModel


class ShiftBase(BaseModel):
    title: str
    date: date
    start_time: time
    end_time: time
    worker_type_id: str
    location: Optional[str] = None
    notes: Optional[str] = None


class ShiftCreate(ShiftBase):
    required_count: int = 1
    schedule_id: Optional[str] = None
    template_id: Optional[str] = None


class ShiftUpdate(BaseModel):
    title: Optional[str] = None
    date: Optional[date] = None
    start_time: Optional[time] = None
    end_time: Optional[time] = None
    worker_type_id: Optional[str] = None
    location: Optional[str] = None
    notes: Optional[str] = None
    assigned_to: Optional[str] = None
    status: Optional[Literal["open", "assigned", "completed", "cancelled"]] = None
    is_open_for_pickup: Optional[bool] = None
    handover_notes: Optional[str] = None


class ShiftResponse(ShiftBase):
    id: str
    organization_id: str
    required_count: int = 1
    schedule_id: Optional[str] = None
    status: str
    assigned_to: Optional[str] = None
    assigned_worker_name: Optional[str] = None
    is_open_for_pickup: bool
    is_urgent: bool = False
    original_worker_id: Optional[str] = None
    worker_type_name: Optional[str] = None
    worker_type_color: Optional[str] = None
    handover_notes: Optional[str] = None
    created_at: datetime
    duration_hours: float = 0.0

    model_config = {"from_attributes": True}


class TemplateSlotIn(BaseModel):
    worker_type_id: str
    required_count: int = 1


class TemplateSlotOut(BaseModel):
    id: str
    worker_type_id: str
    worker_type_name: Optional[str] = None
    worker_type_color: Optional[str] = None
    required_count: int = 1


class RoleRequirementIn(BaseModel):
    custom_role_id: str
    required_count: int = 1


class ShiftTemplateBase(BaseModel):
    name: str
    day_of_week: int
    start_time: time
    end_time: time
    worker_type_id: Optional[str] = None
    required_count: int = 1
    location: Optional[str] = None
    notes: Optional[str] = None
    flexible_roles: bool = False


class ShiftTemplateCreate(BaseModel):
    name: str
    day_of_week: int
    start_time: time
    end_time: time
    worker_type_id: Optional[str] = None
    required_count: int = 1
    location: Optional[str] = None
    notes: Optional[str] = None
    flexible_roles: bool = False
    slots: Optional[list[TemplateSlotIn]] = None
    role_requirements: Optional[list[RoleRequirementIn]] = None


class ShiftTemplateUpdate(BaseModel):
    name: Optional[str] = None
    day_of_week: Optional[int] = None
    start_time: Optional[time] = None
    end_time: Optional[time] = None
    worker_type_id: Optional[str] = None
    required_count: Optional[int] = None
    location: Optional[str] = None
    notes: Optional[str] = None
    flexible_roles: Optional[bool] = None
    slots: Optional[list[TemplateSlotIn]] = None
    role_requirements: Optional[list[RoleRequirementIn]] = None


class ShiftTemplateResponse(ShiftTemplateBase):
    id: str
    organization_id: str
    worker_type_name: Optional[str] = None
    worker_type_color: Optional[str] = None
    required_count: int = 1
    slots: list[TemplateSlotOut] = []
    created_at: datetime

    model_config = {"from_attributes": True}
