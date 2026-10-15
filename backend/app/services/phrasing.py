"""Plain-English dates and times for messages the app shows people ("Sat, Oct 10", "3:00 – 8:00 PM")."""

from datetime import date, time


def clock(t: time) -> str:
    """'3:00 PM', '12:00 AM'."""
    h = t.hour % 12 or 12
    return f"{h}:{t.minute:02d} {'AM' if t.hour < 12 else 'PM'}"


def time_range(start: time, end: time) -> str:
    """'3:00 – 8:00 PM' when both share AM/PM, else '8:00 PM – 12:00 AM'."""
    if (start.hour < 12) == (end.hour < 12) and not (end.hour == 0 and end.minute == 0):
        return f"{clock(start).rsplit(' ', 1)[0]} – {clock(end)}"
    return f"{clock(start)} – {clock(end)}"


def short_day(d: date) -> str:
    """'Sat, Oct 10'."""
    return f"{d.strftime('%a')}, {d.strftime('%b')} {d.day}"


def date_span(start: date, end: date) -> str:
    """'Sat, Oct 10' or 'Oct 10 – 12' or 'Oct 30 – Nov 2'."""
    if start == end:
        return short_day(start)
    if start.month == end.month:
        return f"{start.strftime('%b')} {start.day} – {end.day}"
    return f"{start.strftime('%b')} {start.day} – {end.strftime('%b')} {end.day}"


def first_name(user) -> str:
    return (getattr(user, "first_name", None) or getattr(user, "full_name", "") or "").split(" ")[0]
