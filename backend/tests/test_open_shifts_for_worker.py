"""GET /shifts/open tells the worker asking what picking a shift up means (IMPLEMENTATION.md 3d)."""
from datetime import date, time, timedelta

from app.models import Shift

from conftest import WEEK, auth

ALL_WEEK = [{"day_of_week": d, "start_time": "06:00", "end_time": "23:59"} for d in range(7)]


def _setup(client, make, db, auto=False):
    org = make.org(swap_rules={"auto_approve": auto})
    grill = make.role(org, "Grill")
    cash = make.role(org, "Cash")
    mgr = make.user(org, "Maya", role="manager")
    ann = make.user(org, "Ann", types=[grill])
    ben = make.user(org, "Ben", types=[grill], max_hours=50)
    cat = make.user(org, "Cat", types=[cash])
    for w in (ann, ben, cat):
        client.post(f"/api/availability/periods?worker_id={w.id}",
                    json={"name": "All", "start_date": str(date.today()), "slots": ALL_WEEK}, headers=auth(mgr))
    return org, grill, mgr, ann, ben, cat


def _open(db, org, grill, day, start=15, end=20):
    s = Shift(organization_id=org.id, worker_type_id=grill.id, title="Close", date=WEEK + timedelta(days=day),
              start_time=time(start), end_time=time(end), status="open", is_open_for_pickup=True)
    db.add(s)
    db.commit()
    return s


def _assigned(db, org, grill, day, who, start=9, end=19):
    s = Shift(organization_id=org.id, worker_type_id=grill.id, title="Day", date=WEEK + timedelta(days=day),
              start_time=time(start), end_time=time(end), status="assigned", assigned_to=who)
    db.add(s)
    db.commit()
    return s


def test_posted_shift_fits_and_is_claimed_on_tap(client, make, db):
    org, grill, mgr, ann, ben, cat = _setup(client, make, db)
    _open(db, org, grill, 4)
    [row] = client.get("/api/shifts/open", headers=auth(ann)).json()
    assert row["fits"] is True and row["why_not"] is None
    assert row["adds_hours"] == 5 and row["overtime_hours"] == 0
    assert row["pickup"] == "claim" and row["needs_approval_because"] is None


def test_wrong_role_does_not_fit_and_says_why(client, make, db):
    org, grill, mgr, ann, ben, cat = _setup(client, make, db)
    _open(db, org, grill, 4)
    [row] = client.get("/api/shifts/open", headers=auth(cat)).json()
    assert row["fits"] is False and row["why_not"] == "doesn't have this role"


def test_overtime_hours_past_the_line(client, make, db):
    org, grill, mgr, ann, ben, cat = _setup(client, make, db)
    for day in range(4):  # 4 x 10 h = 40 h
        _assigned(db, org, grill, day, ben.id)
    _open(db, org, grill, 5, start=12, end=20)  # +8 h -> 48 h, 4 past 44
    [row] = client.get("/api/shifts/open", headers=auth(ben)).json()
    assert row["adds_hours"] == 8 and row["overtime_hours"] == 4


def test_given_away_shift_is_a_bid_that_needs_approval_when_auto_is_off(client, make, db):
    org, grill, mgr, ann, ben, cat = _setup(client, make, db, auto=False)
    mine = _assigned(db, org, grill, 2, ann.id, start=11, end=15)
    assert client.post("/api/shift-requests/swap", json={"shift_id": mine.id}, headers=auth(ann)).status_code == 201
    [row] = [r for r in client.get("/api/shifts/open", headers=auth(ben)).json() if r["id"] == mine.id]
    assert row["pickup"] == "bid" and row["fits"] is True
    assert row["needs_approval_because"] == "auto-approve is off"
    [own] = [r for r in client.get("/api/shifts/open", headers=auth(ann)).json() if r["id"] == mine.id]
    assert own["fits"] is False and own["why_not"] == "it's your own shift"
