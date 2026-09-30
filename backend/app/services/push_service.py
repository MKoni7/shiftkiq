"""
Push notification service.

Uses a simple DB-backed approach: store device tokens, and when we need to
push we fire HTTP requests to APNs (iOS) or Web Push.  For the initial
implementation we use a light fire-and-forget approach; a production system
would use a queue.  The actual APNs/Web Push sending is stubbed with a local
log + can be wired to real providers via environment config.
"""

import json
import logging
from typing import Optional

from sqlalchemy.orm import Session

from app.models.push_device import PushDevice

logger = logging.getLogger("push_service")


def send_push_to_user(
    db: Session,
    *,
    user_id: str,
    title: str,
    body: str,
    data: Optional[dict] = None,
) -> int:
    """Send push notifications to all of a user's registered devices.

    Returns the number of devices notified.
    """
    devices = db.query(PushDevice).filter(PushDevice.user_id == user_id).all()
    count = 0
    for device in devices:
        try:
            _send_to_device(device, title, body, data)
            count += 1
        except Exception:
            logger.exception("Failed to send push to device %s", device.id)
    return count


def send_push_to_org(
    db: Session,
    *,
    org_id: str,
    title: str,
    body: str,
    data: Optional[dict] = None,
    exclude_user_id: Optional[str] = None,
) -> int:
    """Send push to all devices registered by users in an organization."""
    from app.models.user import User

    q = (
        db.query(PushDevice)
        .join(User, PushDevice.user_id == User.id)
        .filter(User.organization_id == org_id, User.is_active == True)
    )
    if exclude_user_id:
        q = q.filter(PushDevice.user_id != exclude_user_id)
    devices = q.all()
    count = 0
    for device in devices:
        try:
            _send_to_device(device, title, body, data)
            count += 1
        except Exception:
            logger.exception("Failed to send push to device %s", device.id)
    return count


def _send_to_device(
    device: PushDevice,
    title: str,
    body: str,
    data: Optional[dict],
) -> None:
    """
    Platform-specific push dispatch.

    TODO: wire to real APNs / Web Push providers.
    For now, logs the push payload (useful for development).
    """
    payload = {
        "platform": device.platform,
        "token": device.token[:20] + "...",
        "title": title,
        "body": body,
        "data": data,
    }
    logger.info("PUSH → %s", json.dumps(payload, default=str))
