from datetime import datetime
from typing import Optional

from typing import Literal

from pydantic import BaseModel


class SwapRequestCreate(BaseModel):
    shift_id: str
    target_worker_id: Optional[str] = None  # None = open for anyone
    reason: Optional[str] = None


class SwapRequestReview(BaseModel):
    status: Literal["approved", "denied"]
    manager_notes: Optional[str] = None


class SwapRequestResponse(BaseModel):
    id: str
    shift_id: str
    requester_id: str
    requester_name: Optional[str] = None
    target_worker_id: Optional[str] = None
    target_worker_name: Optional[str] = None
    status: str
    reason: Optional[str] = None
    manager_notes: Optional[str] = None
    shift_date: Optional[str] = None
    shift_title: Optional[str] = None
    created_at: datetime

    model_config = {"from_attributes": True}


class ShiftBidCreate(BaseModel):
    shift_id: str
    priority: int = 1
    message: Optional[str] = None


class ShiftBidResponse(BaseModel):
    id: str
    shift_id: str
    worker_id: str
    worker_name: Optional[str] = None
    priority: int
    message: Optional[str] = None
    status: str
    created_at: datetime

    model_config = {"from_attributes": True}
