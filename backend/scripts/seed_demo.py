"""
Create a demo restaurant for local testing.

    cd backend && python -m scripts.seed_demo

Logins (password for all: demo1234):
    admin.demo@example.com – platform admin (System org)
    owner.demo@example.com – owner of Demo Diner
    sarah.demo@example.com – worker (Grill, Sandwich)
    ben.demo@example.com   – worker (Grill)
    maya/omar/jess/leo.demo@example.com – more workers
"""

from datetime import date, time, timedelta

from app.core.database import Base, SessionLocal, engine
from app.core.security import get_password_hash
import app.models  # noqa: F401
from app.routers.admin import SYSTEM_ORG_ID
from app.models import (
    AvailabilityPeriod, AvailabilityPeriodSlot, Organization, ShiftTemplate, TemplateSlot,
    User, UserWorkerType, WorkerType,
)

PASSWORD = "demo1234"

# Each template starts when the previous one ends (templates can't overlap).
DEMO_HOURS = {
    "Open": (time(9), time(12)),
    "Lunch rush": (time(12), time(16)),
    "Close": (time(16), time(22)),
}
# Open 09:00-22:00 every day, which the templates above cover exactly.
DEMO_STORE_HOURS = {str(d): {"closed": False, "open": "09:00", "close": "22:00"} for d in range(7)}


def ensure_admin(db):
    """Platform admin, created the same way as POST /admin/admins. Safe to re-run."""
    if db.query(User).filter(User.email == "admin.demo@example.com").first():
        return
    if not db.query(Organization).filter(Organization.id == SYSTEM_ORG_ID).first():
        db.add(Organization(id=SYSTEM_ORG_ID, name="System", slug="system"))
        db.flush()
    db.add(User(email="admin.demo@example.com", password_hash=get_password_hash(PASSWORD),
                first_name="Adam", last_name="Admin", role="admin", organization_id=SYSTEM_ORG_ID))
    db.commit()
    print("Demo admin created: admin.demo@example.com")


def retime_demo_templates(db, org):
    """Older demo databases had overlapping templates; move them to DEMO_HOURS. Safe to re-run."""
    changed = 0
    for t in db.query(ShiftTemplate).filter(ShiftTemplate.organization_id == org.id).all():
        hours = DEMO_HOURS.get(t.name)
        if hours and (t.start_time, t.end_time) != hours:
            t.start_time, t.end_time = hours
            changed += 1
    if changed:
        db.commit()
        print(f"Re-timed {changed} demo shift templates so they no longer overlap.")


def main():
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    ensure_admin(db)
    existing = db.query(Organization).filter(Organization.slug == "demo-diner").first()
    if existing:
        retime_demo_templates(db, existing)
        if not (existing.settings or {}).get("store_hours"):
            existing.settings = {**(existing.settings or {}), "store_hours": DEMO_STORE_HOURS}
            db.commit()
            print("Added demo store hours.")
        print("Demo data already exists.")
        return

    org = Organization(name="Demo Diner", slug="demo-diner", timezone="America/Toronto", settings={"store_hours": DEMO_STORE_HOURS})
    db.add(org)
    db.flush()

    grill = WorkerType(organization_id=org.id, name="Grill", color="#ef4444")
    sand = WorkerType(organization_id=org.id, name="Sandwich", color="#10b981")
    cash = WorkerType(organization_id=org.id, name="Cash", color="#6366f1")
    db.add_all([grill, sand, cash])
    db.flush()

    def person(first, last, role, types, rate, email=None, max_h=32):
        u = User(
            email=email or f"{first.lower()}.demo@example.com", password_hash=get_password_hash(PASSWORD),
            first_name=first, last_name=last, role=role, organization_id=org.id,
            hourly_rate=rate, max_hours_per_week=max_h, worker_type_id=types[0].id if types else None,
            is_schedulable=role == "worker", seniority_date=date(2024, 1, 1) + timedelta(days=len(first) * 30),
        )
        db.add(u)
        db.flush()
        for t in types:
            db.add(UserWorkerType(user_id=u.id, worker_type_id=t.id))
        return u

    person("Olivia", "Owner", "owner", [], None, email="owner.demo@example.com")
    staff = [
        person("Sarah", "Khan", "worker", [grill, sand], 18.50),
        person("Ben", "Lee", "worker", [grill], 17.95),
        person("Maya", "Singh", "worker", [sand, cash], 18.00),
        person("Omar", "Haddad", "worker", [cash, sand], 17.95),
        person("Jess", "Wong", "worker", [grill, cash], 19.00),
        person("Leo", "Martin", "worker", [cash], 17.95),
    ]

    # Lunch rush needs more people; evenings fewer. Templates run back to back, never overlapping.
    for dow in range(7):
        for name, start, end, slots in (
            ("Open", *DEMO_HOURS["Open"], [(grill, 1), (cash, 1)]),
            ("Lunch rush", *DEMO_HOURS["Lunch rush"], [(grill, 2), (sand, 2), (cash, 1)]),
            ("Close", *DEMO_HOURS["Close"], [(grill, 1), (cash, 1)]),
        ):
            t = ShiftTemplate(organization_id=org.id, name=name, day_of_week=dow, start_time=start,
                              end_time=end, worker_type_id=slots[0][0].id)
            db.add(t)
            db.flush()
            for wt, n in slots:
                t.slots.append(TemplateSlot(worker_type_id=wt.id, required_count=n))

    # Term availability for most of the team (students!)
    start = date.today() - timedelta(days=30)
    patterns = {
        "Sarah": [(d, time(9), time(22)) for d in (0, 2, 4, 5, 6)],
        "Ben": [(d, time(9), time(22)) for d in range(7)],
        "Maya": [(d, time(10), time(18)) for d in (0, 1, 2, 3, 4)],
        "Omar": [(d, time(15), time(23, 59)) for d in range(7)],
        "Jess": [(d, time(9), time(17)) for d in (1, 3, 5, 6)],
    }
    for u in staff:
        if u.first_name not in patterns:
            continue  # Leo hasn't set availability
        p = AvailabilityPeriod(worker_id=u.id, name="Fall term", start_date=start,
                               end_date=date.today() + timedelta(days=10) if u.first_name == "Jess" else date(2026, 12, 20))
        for d, s, e in patterns[u.first_name]:
            p.slots.append(AvailabilityPeriodSlot(day_of_week=d, start_time=s, end_time=e))
        db.add(p)

    db.commit()
    print("Demo Diner created. Log in as owner.demo@example.com / demo1234")


if __name__ == "__main__":
    main()
