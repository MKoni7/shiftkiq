from datetime import date, time, timedelta

from app.models import AvailabilityPeriod, Notification, Shift
from app.routers.availability_periods import send_availability_reminders

from conftest import WEEK, auth

ALL_WEEK = [{"day_of_week": d, "start_time": "08:00", "end_time": "22:00"} for d in range(7)]


def _setup(make):
    org = make.org()
    grill = make.role(org, "Grill")
    mgr = make.user(org, "Mgr", role="manager")
    a = make.user(org, "Ann", types=[grill])
    b = make.user(org, "Ben", types=[grill])
    make.template(org, "Lunch", 1, time(11), time(15), [(grill, 2)])  # Tuesdays need 2 grill
    return org, grill, mgr, a, b


def test_period_drives_scheduling(client, make, db):
    org, grill, mgr, a, b = _setup(make)
    # Ann: available Tuesdays from WEEK onward; Ben: only weekends
    r = client.post("/api/availability/periods", json={
        "name": "Fall term", "start_date": str(WEEK), "slots": ALL_WEEK}, headers=auth(a))
    assert r.status_code == 201, r.text
    client.post("/api/availability/periods", json={
        "name": "Weekends", "start_date": str(WEEK),
        "slots": [{"day_of_week": 5, "start_time": "08:00", "end_time": "22:00"}]}, headers=auth(b))
    res = client.post("/api/algorithm/run", json={"week_start": str(WEEK)}, headers=auth(mgr)).json()
    names = res["shift_preview"][0]["worker_names"]
    assert names == [a.full_name]


def test_lock_window_bumps_start_date(client, make, db):
    org, grill, mgr, a, b = _setup(make)
    r = client.post("/api/availability/periods", json={
        "name": "Now", "start_date": str(date.today()), "slots": ALL_WEEK}, headers=auth(a))
    body = r.json()
    assert body["period"]["start_date"] == str(date.today() + timedelta(days=14))
    assert "Changes apply from" in body["notice"]


def test_manager_can_override_lock(client, make, db):
    org, grill, mgr, a, b = _setup(make)
    r = client.post(f"/api/availability/periods?worker_id={a.id}", json={
        "name": "Now", "start_date": str(date.today()), "slots": ALL_WEEK}, headers=auth(mgr))
    assert r.json()["period"]["start_date"] == str(date.today())


def test_worker_cannot_edit_someone_else(client, make):
    org, grill, mgr, a, b = _setup(make)
    r = client.post(f"/api/availability/periods?worker_id={b.id}", json={
        "start_date": str(WEEK), "slots": []}, headers=auth(a))
    assert r.status_code == 403


def test_manager_alerted_only_when_slot_goes_short(client, make, db):
    org, grill, mgr, a, b = _setup(make)
    for w in (a, b):
        client.post("/api/availability/periods", json={
            "name": "Default", "start_date": str(WEEK), "slots": ALL_WEEK}, headers=auth(w))
    db.query(Notification).delete()
    db.commit()

    # Ann drops Mondays: Tuesday lunch still has 2 people → no alert
    no_monday = [s for s in ALL_WEEK if s["day_of_week"] != 0]
    r = client.post("/api/availability/periods", json={
        "name": "No Mondays", "start_date": str(WEEK), "slots": no_monday}, headers=auth(a))
    assert r.json()["impact"]["manager_alerted"] is False
    assert db.query(Notification).filter_by(user_id=mgr.id).count() == 0

    # Ann drops Tuesdays: lunch needs 2 grill, only Ben left → alert
    no_tuesday = [s for s in ALL_WEEK if s["day_of_week"] != 1]
    r = client.post("/api/availability/periods", json={
        "name": "No Tuesdays", "start_date": str(WEEK), "slots": no_tuesday}, headers=auth(a))
    impact = r.json()["impact"]
    assert impact["manager_alerted"] is True
    assert "1 of 2 people available" in impact["shortfalls"][0]
    assert db.query(Notification).filter_by(user_id=mgr.id, type="availability_shortfall").count() == 1


def test_exception_inside_lock_window_rejected(client, make):
    org, grill, mgr, a, b = _setup(make)
    r = client.post("/api/availability/exceptions", json={
        "start_date": str(date.today() + timedelta(days=3)),
        "end_date": str(date.today() + timedelta(days=4))}, headers=auth(a))
    assert r.status_code == 400 and "time-off request" in r.json()["detail"]


def test_exception_blocks_scheduling(client, make, db):
    org, grill, mgr, a, b = _setup(make)
    for w in (a, b):
        client.post("/api/availability/periods", json={
            "name": "Default", "start_date": str(WEEK), "slots": ALL_WEEK}, headers=auth(w))
    tue = WEEK + timedelta(days=1)
    r = client.post("/api/availability/exceptions", json={
        "start_date": str(tue), "end_date": str(tue), "reason": "Exam"}, headers=auth(b))
    assert r.status_code == 201
    res = client.post("/api/algorithm/run", json={"week_start": str(WEEK)}, headers=auth(mgr)).json()
    assert res["shift_preview"][0]["worker_names"] == [a.full_name]


def test_editing_active_period_keeps_locked_part(client, make, db):
    org, grill, mgr, a, b = _setup(make)
    # Manager backdates a period for Ann that started today
    p = client.post(f"/api/availability/periods?worker_id={a.id}", json={
        "name": "Summer", "start_date": str(date.today()), "slots": ALL_WEEK}, headers=auth(mgr)).json()["period"]
    # Ann edits it herself → the first 14 days stay, the change starts after
    r = client.put(f"/api/availability/periods/{p['id']}", json={
        "name": "Fall", "start_date": str(date.today()), "slots": ALL_WEEK[:3]}, headers=auth(a))
    assert r.status_code == 200, r.text
    periods = db.query(AvailabilityPeriod).filter_by(worker_id=a.id).order_by(AvailabilityPeriod.start_date).all()
    assert len(periods) == 2
    assert periods[0].end_date == date.today() + timedelta(days=13)
    assert periods[1].start_date == date.today() + timedelta(days=14)


def test_reminder_sent_once_when_period_ending(client, make, db):
    org, grill, mgr, a, b = _setup(make)
    client.post(f"/api/availability/periods?worker_id={a.id}", json={
        "name": "Fall term", "start_date": str(date.today()),
        "end_date": str(date.today() + timedelta(days=10)), "slots": ALL_WEEK}, headers=auth(mgr))
    # Ann's period is ending; Ben has nothing set → both reminded once
    assert send_availability_reminders(db) == 2
    assert send_availability_reminders(db) == 0  # not again the same week
    n = db.query(Notification).filter_by(user_id=a.id, type="availability_reminder").one()
    assert "Fall term" in n.message


def test_team_status(client, make, db):
    org, grill, mgr, a, b = _setup(make)
    client.post(f"/api/availability/periods?worker_id={a.id}", json={
        "name": "Fall", "start_date": str(date.today()), "slots": ALL_WEEK}, headers=auth(mgr))
    r = client.get("/api/availability/team-status", headers=auth(mgr)).json()
    by_name = {w["name"]: w["status"] for w in r["workers"]}
    assert by_name[a.full_name] == "up_to_date"
    assert by_name[b.full_name] == "missing"
