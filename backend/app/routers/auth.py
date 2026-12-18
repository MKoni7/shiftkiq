import re
import secrets
from datetime import datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.core.security import create_access_token, get_password_hash, verify_password
from app.models.organization import Organization
from app.models.password_reset import PasswordResetToken
from app.models.subscription import Subscription
from app.models.user import User
from app.schemas.auth import (
    ForgotPasswordRequest,
    LoginRequest,
    RegisterRequest,
    ResetPasswordRequest,
    TokenResponse,
    WorkerRegisterRequest,
)
from app.services.email_service import send_password_reset_email
from app.core.time import utcnow
from app.core.rate_limit import login_limiter, reset_email_limiter

router = APIRouter()


def _make_slug(name: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")
    return f"{slug}-{secrets.token_hex(3)}"


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
def register_manager(payload: RegisterRequest, db: Session = Depends(get_db)):
    """Create a new organization, the owner account, and a trial subscription."""
    if db.query(User).filter(User.email == payload.email).first():
        raise HTTPException(status_code=400, detail="Email already registered")

    org = Organization(
        name=payload.organization_name,
        slug=_make_slug(payload.organization_name),
    )
    db.add(org)
    db.flush()

    user = User(
        email=payload.email,
        password_hash=get_password_hash(payload.password),
        first_name=payload.first_name,
        last_name=payload.last_name,
        role="owner",
        organization_id=org.id,
    )
    db.add(user)

    # Create trial subscription
    trial_end = utcnow() + timedelta(days=14)
    subscription = Subscription(
        organization_id=org.id,
        plan="starter",
        status="trialing",
        employee_limit=5,
        current_period_start=utcnow(),
        current_period_end=trial_end,
    )
    db.add(subscription)

    db.commit()
    db.refresh(user)

    token = create_access_token({"sub": user.id, "org": org.id, "role": user.role})
    return TokenResponse(
        access_token=token,
        user_id=user.id,
        role=user.role,
        organization_id=org.id,
        full_name=user.full_name,
    )


@router.post("/register-worker", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
def register_worker(payload: WorkerRegisterRequest, db: Session = Depends(get_db)):
    """Worker self-registers using an invite code."""
    org = db.query(Organization).filter(Organization.invite_code == payload.invite_code).first()
    if not org:
        raise HTTPException(status_code=404, detail="Invalid invite code")

    if db.query(User).filter(User.email == payload.email).first():
        raise HTTPException(status_code=400, detail="Email already registered")

    user = User(
        email=payload.email,
        password_hash=get_password_hash(payload.password),
        first_name=payload.first_name,
        last_name=payload.last_name,
        role="worker",
        organization_id=org.id,
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    token = create_access_token({"sub": user.id, "org": org.id, "role": user.role})
    return TokenResponse(
        access_token=token,
        user_id=user.id,
        role=user.role,
        organization_id=org.id,
        full_name=user.full_name,
    )


def _limit_key(request: Request, email: str) -> str:
    """Rate-limit key: the account plus the caller's address."""
    ip = request.client.host if request.client else "unknown"
    return f"{email.strip().lower()}|{ip}"


@router.post("/login", response_model=TokenResponse)
def login(payload: LoginRequest, request: Request, db: Session = Depends(get_db)):
    key = _limit_key(request, payload.email)
    login_limiter.check(key)
    user = db.query(User).filter(User.email == payload.email).first()
    if not user or not verify_password(payload.password, user.password_hash):
        login_limiter.hit(key)
        raise HTTPException(status_code=401, detail="Incorrect email or password")
    login_limiter.reset(key)
    if not user.is_active:
        raise HTTPException(status_code=403, detail="Account deactivated")

    token = create_access_token(
        {"sub": user.id, "org": user.organization_id, "role": user.role}
    )
    return TokenResponse(
        access_token=token,
        user_id=user.id,
        role=user.role,
        organization_id=user.organization_id,
        full_name=user.full_name,
    )


@router.get("/me")
def get_me(db: Session = Depends(get_db)):
    """Endpoint returning current user — handled via dependency in real requests."""
    return {"detail": "Use Authorization header"}


@router.post("/forgot-password")
def forgot_password(payload: ForgotPasswordRequest, request: Request, db: Session = Depends(get_db)):
    """Send a password reset email. Always returns 200 to avoid user enumeration."""
    key = _limit_key(request, payload.email)
    reset_email_limiter.check(key)
    reset_email_limiter.hit(key)
    user = db.query(User).filter(User.email == payload.email).first()
    if user and user.is_active:
        # Invalidate any existing unused tokens for this user
        db.query(PasswordResetToken).filter(
            PasswordResetToken.user_id == user.id,
            PasswordResetToken.used == False,
        ).update({"used": True})

        token = secrets.token_urlsafe(48)
        reset = PasswordResetToken(
            user_id=user.id,
            token=token,
            expires_at=utcnow() + timedelta(hours=1),
        )
        db.add(reset)
        db.commit()

        reset_url = f"{settings.FRONTEND_URL}/reset-password?token={token}"
        send_password_reset_email(user.email, user.first_name, reset_url)

    return {"detail": "If that email exists, a reset link has been sent."}


@router.post("/reset-password")
def reset_password(payload: ResetPasswordRequest, db: Session = Depends(get_db)):
    """Reset password using a valid token."""
    reset = (
        db.query(PasswordResetToken)
        .filter(
            PasswordResetToken.token == payload.token,
            PasswordResetToken.used == False,
        )
        .first()
    )
    if not reset or reset.expires_at < utcnow():
        raise HTTPException(status_code=400, detail="Invalid or expired reset token")

    user = db.query(User).filter(User.id == reset.user_id).first()
    if not user:
        raise HTTPException(status_code=400, detail="Invalid or expired reset token")

    user.password_hash = get_password_hash(payload.new_password)
    reset.used = True
    db.commit()

    return {"detail": "Password has been reset. You can now sign in."}
