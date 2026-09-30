from datetime import datetime
from typing import List, Optional

from pydantic import BaseModel


class WorkerTypeBase(BaseModel):
    name: str
    color: str = "#6366f1"
    description: Optional[str] = None
    required_skills: List[str] = []


class WorkerTypeCreate(WorkerTypeBase):
    pass


class WorkerTypeUpdate(BaseModel):
    name: Optional[str] = None
    color: Optional[str] = None
    description: Optional[str] = None
    required_skills: Optional[List[str]] = None


class WorkerTypeResponse(WorkerTypeBase):
    id: str
    organization_id: str
    created_at: datetime
    worker_count: int = 0

    model_config = {"from_attributes": True}
