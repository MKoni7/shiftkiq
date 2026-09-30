from datetime import date, datetime
from typing import List, Optional

from pydantic import BaseModel, EmailStr


class UserBase(BaseModel):
    email: EmailStr
    first_name: str
    last_name: str
    phone: Optional[str] = None
    role: str = "worker"
    is_schedulable: bool = True
    worker_type_id: Optional[str] = None
    worker_type_ids: Optional[List[str]] = None
    hourly_rate: Optional[float] = None
    overtime_multiplier: float = 1.5
    max_hours_per_week: int = 40
    min_hours_per_week: int = 0
    seniority_date: Optional[date] = None


class UserCreate(UserBase):
    password: Optional[str] = None


class UserSelfUpdate(BaseModel):
    """Fields a user may change on their own profile. Never role, pay or permissions."""
    first_name: Optional[str] = None
    last_name: Optional[str] = None
    phone: Optional[str] = None


class UserUpdate(BaseModel):
    first_name: Optional[str] = None
    last_name: Optional[str] = None
    phone: Optional[str] = None
    role: Optional[str] = None
    worker_type_id: Optional[str] = None
    worker_type_ids: Optional[List[str]] = None
    hourly_rate: Optional[float] = None
    overtime_multiplier: Optional[float] = None
    max_hours_per_week: Optional[int] = None
    min_hours_per_week: Optional[int] = None
    seniority_date: Optional[date] = None
    is_active: Optional[bool] = None
    is_schedulable: Optional[bool] = None
    custom_role_id: Optional[str] = None


class UserResponse(UserBase):
    id: str
    organization_id: str
    is_active: bool
    created_at: datetime
    worker_type_name: Optional[str] = None
    worker_type_color: Optional[str] = None

    model_config = {"from_attributes": True}


class UserSummary(BaseModel):
    id: str
    full_name: str
    email: str
    role: str
    worker_type_id: Optional[str] = None
    worker_type_name: Optional[str] = None
    worker_type_color: Optional[str] = None
    is_active: bool

    model_config = {"from_attributes": True}


class PasswordChange(BaseModel):
    current_password: str
    new_password: str
