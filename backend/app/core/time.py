"""Time helpers."""

from datetime import datetime, timezone


def utcnow() -> datetime:
    """Current UTC time as a naive datetime, matching how the database stores times.

    Replaces the deprecated ``datetime.utcnow()`` with the same values.
    """
    return datetime.now(timezone.utc).replace(tzinfo=None)
