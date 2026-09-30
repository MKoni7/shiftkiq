from typing import List, Optional

from sqlalchemy.orm import Session

from app.models.notification import Notification
from app.models.user import User, DEFAULT_NOTIFICATION_PREFERENCES
from app.services.email_service import send_notification_email


# Map notification types to preference keys
_TYPE_TO_PREF = {
    "open_shift": "open_shifts",       # special: "all" | "matching" | "none"
    "schedule_published": "schedule_published",
    "shift_assigned": "shift_assigned",
    "shift_cancelled": "shift_cancelled",
    "shift_updated": "shift_updated",
    "swap_request": "swap_requests",
    "time_off_status": "time_off_status",
    "shift_reminder": "shift_reminders",
    "news": "news_posts",
}


def _get_pref(user: User, key: str):
    """Return a user's preference value, falling back to defaults."""
    prefs = {**DEFAULT_NOTIFICATION_PREFERENCES, **(user.notification_preferences or {})}
    return prefs.get(key)


def _should_notify(user: User, notif_type: str) -> bool:
    """Check if user's preferences allow this notification type."""
    pref_key = _TYPE_TO_PREF.get(notif_type)
    if not pref_key:
        return True  # unknown types always go through
    val = _get_pref(user, pref_key)
    if isinstance(val, bool):
        return val
    # For open_shifts: "all" and "matching" both allow notification creation;
    # "matching" filtering is done at the caller level since it needs shift data
    if pref_key == "open_shifts":
        return val != "none"
    return True


def _should_email(user: User) -> bool:
    """Check if user wants email notifications."""
    return bool(_get_pref(user, "email_notifications"))


def create_notification(
    db: Session,
    user_id: str,
    title: str,
    message: str,
    notif_type: str = "general",
    meta: Optional[dict] = None,
    email: bool = False,
) -> Optional[Notification]:
    # Check user preferences
    user = db.query(User).filter(User.id == user_id).first()
    if user and not _should_notify(user, notif_type):
        return None

    notif = Notification(
        user_id=user_id,
        title=title,
        message=message,
        type=notif_type,
        meta=meta or {},
    )
    db.add(notif)
    db.flush()

    if email or (user and _should_email(user)):
        if not user:
            user = db.query(User).filter(User.id == user_id).first()
        if user:
            send_notification_email(user.email, user.first_name, title, message)

    return notif


def notify_org(
    db: Session,
    org_id: str,
    title: str,
    message: str,
    notif_type: str = "general",
    roles: Optional[List[str]] = None,
    meta: Optional[dict] = None,
    email: bool = False,
) -> int:
    """Broadcast a notification to all (or role-filtered) members of an org.
    Respects each user's notification preferences."""
    q = db.query(User).filter(User.organization_id == org_id, User.is_active == True)
    if roles:
        q = q.filter(User.role.in_(roles))
    users = q.all()
    count = 0
    for user in users:
        if not _should_notify(user, notif_type):
            continue
        create_notification(db, user.id, title, message, notif_type, meta)
        if email or _should_email(user):
            send_notification_email(user.email, user.first_name, title, message)
        count += 1
    db.flush()
    return count
