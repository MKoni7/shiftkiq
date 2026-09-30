from datetime import datetime
from typing import List, Optional

from pydantic import BaseModel


class NewsCommentCreate(BaseModel):
    body: str


class NewsCommentResponse(BaseModel):
    id: str
    post_id: str
    author_id: str
    author_name: str
    body: str
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class NewsPostCreate(BaseModel):
    title: str
    body: str
    is_pinned: bool = False
    comments_disabled: bool = False


class NewsPostUpdate(BaseModel):
    title: Optional[str] = None
    body: Optional[str] = None
    is_pinned: Optional[bool] = None
    comments_disabled: Optional[bool] = None


class NewsPostResponse(BaseModel):
    id: str
    organization_id: str
    author_id: str
    author_name: str
    title: str
    body: str
    is_pinned: bool
    comments_disabled: bool
    comment_count: int
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}
