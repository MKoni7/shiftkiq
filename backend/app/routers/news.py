from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.dependencies import get_current_user, require_manager
from app.models.news_comment import NewsComment
from app.models.news_post import NewsPost
from app.models.user import User
from app.schemas.news_post import (
    NewsCommentCreate,
    NewsCommentResponse,
    NewsPostCreate,
    NewsPostResponse,
    NewsPostUpdate,
)

router = APIRouter()


def _enrich(post: NewsPost) -> dict:
    return {
        "id": post.id,
        "organization_id": post.organization_id,
        "author_id": post.author_id,
        "author_name": post.author.first_name + " " + post.author.last_name if post.author else "Unknown",
        "title": post.title,
        "body": post.body,
        "is_pinned": post.is_pinned,
        "comments_disabled": post.comments_disabled,
        "comment_count": len(post.comments),
        "created_at": post.created_at,
        "updated_at": post.updated_at,
    }


def _enrich_comment(comment: NewsComment) -> dict:
    return {
        "id": comment.id,
        "post_id": comment.post_id,
        "author_id": comment.author_id,
        "author_name": comment.author.first_name + " " + comment.author.last_name if comment.author else "Unknown",
        "body": comment.body,
        "created_at": comment.created_at,
        "updated_at": comment.updated_at,
    }


# ---------------------------------------------------------------------------
# News post endpoints
# ---------------------------------------------------------------------------

@router.get("/", response_model=List[NewsPostResponse])
def list_news(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    posts = (
        db.query(NewsPost)
        .filter(NewsPost.organization_id == current_user.organization_id)
        .order_by(NewsPost.is_pinned.desc(), NewsPost.created_at.desc())
        .all()
    )
    return [_enrich(p) for p in posts]


@router.post("/", response_model=NewsPostResponse, status_code=status.HTTP_201_CREATED)
def create_news(
    payload: NewsPostCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_manager),
):
    post = NewsPost(
        organization_id=current_user.organization_id,
        author_id=current_user.id,
        title=payload.title,
        body=payload.body,
        is_pinned=payload.is_pinned,
        comments_disabled=payload.comments_disabled,
    )
    db.add(post)
    db.commit()
    db.refresh(post)
    return _enrich(post)


@router.put("/{post_id}", response_model=NewsPostResponse)
def update_news(
    post_id: str,
    payload: NewsPostUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_manager),
):
    post = (
        db.query(NewsPost)
        .filter(
            NewsPost.id == post_id,
            NewsPost.organization_id == current_user.organization_id,
        )
        .first()
    )
    if not post:
        raise HTTPException(status_code=404, detail="Post not found")
    for field, val in payload.model_dump(exclude_unset=True).items():
        setattr(post, field, val)
    db.commit()
    db.refresh(post)
    return _enrich(post)


@router.delete("/{post_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_news(
    post_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_manager),
):
    post = (
        db.query(NewsPost)
        .filter(
            NewsPost.id == post_id,
            NewsPost.organization_id == current_user.organization_id,
        )
        .first()
    )
    if not post:
        raise HTTPException(status_code=404, detail="Post not found")
    db.delete(post)
    db.commit()


# ---------------------------------------------------------------------------
# Comment endpoints
# ---------------------------------------------------------------------------

def _get_post_for_org(post_id: str, org_id: str, db: Session) -> NewsPost:
    post = (
        db.query(NewsPost)
        .filter(NewsPost.id == post_id, NewsPost.organization_id == org_id)
        .first()
    )
    if not post:
        raise HTTPException(status_code=404, detail="Post not found")
    return post


@router.get("/{post_id}/comments", response_model=List[NewsCommentResponse])
def list_comments(
    post_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    post = _get_post_for_org(post_id, current_user.organization_id, db)
    return [_enrich_comment(c) for c in post.comments]


@router.post("/{post_id}/comments", response_model=NewsCommentResponse, status_code=status.HTTP_201_CREATED)
def add_comment(
    post_id: str,
    payload: NewsCommentCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if not payload.body.strip():
        raise HTTPException(status_code=400, detail="Comment body cannot be empty")
    post = _get_post_for_org(post_id, current_user.organization_id, db)
    if post.comments_disabled:
        raise HTTPException(status_code=403, detail="Comments are disabled for this post")
    comment = NewsComment(
        post_id=post.id,
        author_id=current_user.id,
        body=payload.body.strip(),
    )
    db.add(comment)
    db.commit()
    db.refresh(comment)
    return _enrich_comment(comment)


@router.delete("/{post_id}/comments/{comment_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_comment(
    post_id: str,
    comment_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    post = _get_post_for_org(post_id, current_user.organization_id, db)
    comment = (
        db.query(NewsComment)
        .filter(NewsComment.id == comment_id, NewsComment.post_id == post.id)
        .first()
    )
    if not comment:
        raise HTTPException(status_code=404, detail="Comment not found")
    # Only the comment author or a manager/admin can delete
    is_manager = current_user.role in ("manager", "owner", "admin")
    if comment.author_id != current_user.id and not is_manager:
        raise HTTPException(status_code=403, detail="Not authorized to delete this comment")
    db.delete(comment)
    db.commit()
