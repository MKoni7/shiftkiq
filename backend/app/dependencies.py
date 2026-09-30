from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jose import JWTError
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import decode_token
from app.models.user import User

bearer_scheme = HTTPBearer()

# Permissions that collectively constitute "manager-level" access
_MANAGEMENT_PERMS = (
    "can_manage_schedule",
    "can_manage_employees",
    "can_approve_requests",
    "can_view_reports",
    "can_manage_settings",
    "can_manage_billing",
)


def _has_any_management_permission(user: User) -> bool:
    """True if the user's custom role grants any management capability."""
    cr = user.custom_role
    if not cr:
        return False
    return any(getattr(cr, p, False) for p in _MANAGEMENT_PERMS)


def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User:
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = decode_token(credentials.credentials)
        user_id: str = payload.get("sub")
        if user_id is None:
            raise credentials_exception
    except JWTError:
        raise credentials_exception

    user = db.query(User).filter(User.id == user_id, User.is_active == True).first()
    if user is None:
        raise credentials_exception
    return user


def require_manager(current_user: User = Depends(get_current_user)) -> User:
    """Allow owners, admins, managers, or users with any custom management permission."""
    if current_user.role in ("manager", "owner", "admin"):
        return current_user
    if _has_any_management_permission(current_user):
        return current_user
    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="Manager access required",
    )


def require_owner(current_user: User = Depends(get_current_user)) -> User:
    if current_user.role not in ("owner", "admin"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Owner access required",
        )
    return current_user


def require_permission(permission: str):
    """Factory — returns a dependency that checks a specific custom-role permission.

    Owners and admins always pass. Managers always pass.
    Workers pass only if their custom role has the flag set.
    """
    def _check(current_user: User = Depends(get_current_user)) -> User:
        if current_user.role in ("owner", "admin", "manager"):
            return current_user
        cr = current_user.custom_role
        if cr and getattr(cr, permission, False):
            return current_user
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Permission '{permission}' required",
        )
    return _check


def require_worker(current_user: User = Depends(get_current_user)) -> User:
    if current_user.role not in ("worker", "manager", "owner", "admin"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Worker access required",
        )
    return current_user
