from datetime import date, datetime
from typing import Any, Dict, List, Optional

from pydantic import BaseModel

from app.schemas.shift import ShiftResponse


class ScheduleCreate(BaseModel):
    week_start: date


class ScheduleResponse(BaseModel):
    id: str
    organization_id: str
    week_start: date
    status: str
    algorithm_used: Optional[str] = None
    coverage_pct: Optional[float] = None
    estimated_cost: Optional[float] = None
    published_at: Optional[datetime] = None
    created_at: datetime
    shifts: List[ShiftResponse] = []

    model_config = {"from_attributes": True}


class AlgorithmRequest(BaseModel):
    week_start: date
    algorithm: str = "balanced_hours"  # balanced_hours | min_cost | seniority | fairness | basic
    schedule_id: Optional[str] = None  # run against existing draft
    params: Dict[str, Any] = {}
    replace_published: bool = False  # must be true to rebuild an already-published week


class AlgorithmStats(BaseModel):
    coverage_pct: float
    total_shifts: int
    filled_shifts: int
    unassigned_shifts: int
    estimated_cost: float
    hours_distribution: Dict[str, float]
    warnings: List[str]


class AlgorithmResult(BaseModel):
    schedule_id: str
    week_start: date
    algorithm: str
    assignments: List[Dict[str, Any]]
    unassigned_shift_ids: List[str]
    stats: AlgorithmStats
