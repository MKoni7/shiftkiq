from datetime import datetime
from typing import Any, Dict, Optional

from pydantic import BaseModel


class NotificationResponse(BaseModel):
    id: str
    title: str
    message: str
    type: str
    is_read: bool
    meta: Dict[str, Any]
    created_at: datetime

    model_config = {"from_attributes": True}
