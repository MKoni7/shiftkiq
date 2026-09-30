import os
import sys
import tempfile
from datetime import date, time, timedelta
from pathlib import Path

import pytest

_tmp = tempfile.mkdtemp()
os.environ["DATABASE_URL"] = f"sqlite:///{_tmp}/test.db"
os.environ["SECRET_KEY"] = "test-secret-key-for-pytest-only-0123456789"
os.environ.pop("ANTHROPIC_API_KEY", None)
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from fastapi.testclient import TestClient  # noqa: E402

from app.core.database import Base, SessionLocal, engine  # noqa: E402
from app.core.security import create_access_token, get_password_hash  # noqa: E402
from app.main import app  # noqa: E402
from app.models import (  # noqa: E402
    Organization, User, WorkerType, UserWorkerType, ShiftTemplate, TemplateSlot,
)


@pytest.fixture(autouse=True)
def fresh_db():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    yield


@pytest.fixture
def db():
    s = SessionLocal()
    try:
        yield s
    finally:
        s.close()


@pytest.fixture
def client():
    return TestClient(app)


def auth(user):
    return {"Authorization": f"Bearer {create_access_token({'sub': user.id})}"}


# Monday of a future week so the lock window never interferes unless a test wants it
WEEK = date.today() - timedelta(days=date.today().weekday()) + timedelta(weeks=6)


class Factory:
    def __init__(self, db):
        self.db = db
        self.n = 0

    def org(self, name="Test Diner", **settings):
        o = Organization(name=name, slug=f"{name.lower().replace(' ', '-')}-{self.n}", settings=settings or {})
        self.n += 1
        self.db.add(o)
        self.db.commit()
        return o

    def role(self, org, name):
        wt = WorkerType(organization_id=org.id, name=name)
        self.db.add(wt)
        self.db.commit()
        return wt

    def user(self, org, first, role="worker", types=(), rate=18.0, max_hours=40, seniority=None):
        self.n += 1
        u = User(
            email=f"{first.lower()}{self.n}@example.com",
            password_hash=get_password_hash("pw"),
            first_name=first, last_name="Test", role=role, organization_id=org.id,
            hourly_rate=rate, max_hours_per_week=max_hours, seniority_date=seniority,
            worker_type_id=types[0].id if types else None,
        )
        self.db.add(u)
        self.db.flush()
        for t in types:
            self.db.add(UserWorkerType(user_id=u.id, worker_type_id=t.id))
        self.db.commit()
        return u

    def template(self, org, name, day, start, end, slots):
        t = ShiftTemplate(
            organization_id=org.id, name=name, day_of_week=day,
            start_time=start, end_time=end, worker_type_id=slots[0][0].id,
        )
        self.db.add(t)
        self.db.flush()
        for wt, n in slots:
            t.slots.append(TemplateSlot(worker_type_id=wt.id, required_count=n))
        self.db.commit()
        return t


@pytest.fixture
def make(db):
    return Factory(db)
