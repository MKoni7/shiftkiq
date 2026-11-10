from datetime import date, time, timedelta

from app.models import Shift, ShiftSwapRequest, TimeOffRequest

from conftest import WEEK, auth

ALL_WEEK = [{"day_of_week": d, "start_time": "06:00", "end_time": "23:59"} for d in range(7)]


def _team(client, make, db):
    org = make.org()
    grill = make.role(org, "Grill")
    mgr = make.user(org, "Maya", role="manager")
    priya = make.user(org, "Priya", types=[grill])
    dev = make.user(org, "Dev", types=[grill])
    for w in (priya, dev):
        client.post(f"/api/availability/periods?worker_id={w.id}",
                    json={"name": "All", "start_date": str(date.today()), "slots": ALL_WEEK}, headers=auth(mgr))
    return org, grill, mgr, priya, dev


def _shift(db, org, grill, day, who=None, start=15, end=20):
    s = Shift(organization_id=org.id, worker_type_id=grill.id, title="Grill", date=WEEK + timedelta(days=day),
              start_time=time(start), end_time=time(end), status="assigned" if who else "open", assigned_to=who)
    db.add(s)
    db.commit()
    return s


def _decisions(client, mgr):
    r = client.get("/api/manager/decisions", params={"week_start": str(WEEK)}, headers=auth(mgr))
    assert r.status_code == 200, r.text
    return r.json()


def test_time_off_suggests_a_cover_and_approving_reassigns(client, make, db):
    org, grill, mgr, priya, dev = _team(client, make, db)
    sat = _shift(db, org, grill, 5, who=priya.id)
    req = TimeOffRequest(worker_id=priya.id, start_date=sat.date, end_date=sat.date, status="pending")
    db.add(req)
    db.commit()

    item = next(i for i in _decisions(client, mgr)["items"] if i["kind"] == "time_off")
    assert item["title"].startswith(f"{priya.full_name} asks for")
    assert f"{dev.full_name} can cover it with no overtime" in item["body"]
    assert item["suggestion"]["label"] == "Approve and give shift to Dev"
    assert item["suggestion"]["payload"]["reassign"] == [{"shift_id": sat.id, "worker_id": dev.id}]

    r = client.post(f"/api/manager/decisions/time-off/{req.id}",
                    json={"approve": True, "reassign": item["suggestion"]["payload"]["reassign"]}, headers=auth(mgr))
    assert r.json() == {"status": "approved", "reassigned": 1, "left_open": 0}
    db.expire_all()
    assert db.get(Shift, sat.id).assigned_to == dev.id
    assert db.get(TimeOffRequest, req.id).status == "approved"


def test_approve_and_leave_open(client, make, db):
    org, grill, mgr, priya, dev = _team(client, make, db)
    sat = _shift(db, org, grill, 5, who=priya.id)
    req = TimeOffRequest(worker_id=priya.id, start_date=sat.date, end_date=sat.date, status="pending")
    db.add(req)
    db.commit()
    r = client.post(f"/api/manager/decisions/time-off/{req.id}", json={"approve": True}, headers=auth(mgr))
    assert r.json()["left_open"] == 1
    db.expire_all()
    s = db.get(Shift, sat.id)
    assert s.assigned_to is None and s.status == "open" and s.is_open_for_pickup


def test_open_shift_suggestion_and_offer(client, make, db):
    org, grill, mgr, priya, dev = _team(client, make, db)
    _shift(db, org, grill, 4, who=priya.id, start=9, end=14)  # Priya already works Friday
    fri = _shift(db, org, grill, 4, start=15, end=20)
    item = next(i for i in _decisions(client, mgr)["items"] if i["kind"] == "open_shift")
    assert "still open" in item["title"]
    assert item["suggestion"] == {"label": "Offer to Dev", "action": "assign_shift", "payload": {"shift_id": fri.id, "worker_id": dev.id}}
    assert "1 other Grill staff can't: 1 already has a shift that day" in item["body"]
    r = client.post(f"/api/manager/decisions/open-shift/{fri.id}/assign", json={"worker_id": dev.id}, headers=auth(mgr))
    assert r.status_code == 200
    db.expire_all()
    assert db.get(Shift, fri.id).assigned_to == dev.id


def test_offer_rechecks_rules(client, make, db):
    org, grill, mgr, priya, dev = _team(client, make, db)
    _shift(db, org, grill, 4, who=dev.id, start=9, end=14)
    fri = _shift(db, org, grill, 4, start=15, end=20)
    r = client.post(f"/api/manager/decisions/open-shift/{fri.id}/assign", json={"worker_id": dev.id}, headers=auth(mgr))
    assert r.status_code == 409 and "already has a shift that day" in r.json()["detail"]


def test_offer_on_a_filled_shift_adds_a_position(client, make, db):
    org, grill, mgr, priya, dev = _team(client, make, db)
    sat = _shift(db, org, grill, 5, who=priya.id)
    sat.required_count = 2
    db.commit()
    r = client.post(f"/api/manager/decisions/open-shift/{sat.id}/assign", json={"worker_id": dev.id}, headers=auth(mgr))
    assert r.status_code == 200
    db.expire_all()
    rows = db.query(Shift).filter(Shift.date == sat.date).all()
    assert sorted(s.assigned_to for s in rows) == sorted([priya.id, dev.id])
    again = client.post(f"/api/manager/decisions/open-shift/{sat.id}/assign", json={"worker_id": priya.id}, headers=auth(mgr))
    assert again.status_code == 409


def test_post_open_shift_notifies_only_eligible(client, make, db):
    org, grill, mgr, priya, dev = _team(client, make, db)
    fri = _shift(db, org, grill, 4)
    r = client.post(f"/api/manager/decisions/open-shift/{fri.id}/post", headers=auth(mgr))
    assert r.json()["notified"] == 2
    db.expire_all()
    assert db.get(Shift, fri.id).is_open_for_pickup


def test_swap_waiting_for_approval_explains_why(client, make, db):
    org, grill, mgr, priya, dev = _team(client, make, db)
    thu = _shift(db, org, grill, 3, who=priya.id)
    sw = ShiftSwapRequest(shift_id=thu.id, requester_id=priya.id, target_worker_id=dev.id, responder_id=dev.id, status="pending_approval")
    db.add(sw)
    db.commit()
    item = next(i for i in _decisions(client, mgr)["items"] if i["kind"] == "swap")
    assert item["title"] == f"{priya.full_name} wants to swap with {dev.full_name}"
    assert "It needs you only because auto-approve is off." in item["body"]
    assert item["suggestion"]["action"] == "approve_swap"


def test_workers_cannot_see_decisions(client, make, db):
    org, grill, mgr, priya, dev = _team(client, make, db)
    assert client.get("/api/manager/decisions", headers=auth(priya)).status_code == 403


def test_weekly_hours_budget_setting(client, make, db):
    org, grill, mgr, priya, dev = _team(client, make, db)
    assert client.get("/api/org-settings/scheduling", headers=auth(mgr)).json()["weekly_hours_budget"] is None
    r = client.put("/api/org-settings/scheduling", json={"weekly_hours_budget": 300}, headers=auth(mgr))
    assert r.json()["weekly_hours_budget"] == 300
    r = client.put("/api/org-settings/scheduling", json={"weekly_hours_budget": 0}, headers=auth(mgr))
    assert r.json()["weekly_hours_budget"] is None


def test_audit_summary_uses_first_name(client, make, db):
    org, grill, mgr, priya, dev = _team(client, make, db)
    client.put("/api/org-settings/scheduling", json={"weekly_hours_budget": 300}, headers=auth(mgr))
    log = client.get("/api/audit/", params={"limit": 1}, headers=auth(mgr)).json()["logs"][0]
    assert log["summary"].startswith("Maya ") and not log["summary"].startswith(mgr.full_name + " ")


def test_reasons_agree_with_the_count():
    from collections import Counter
    from app.services.cover import reasons_text as _reasons_text
    assert _reasons_text(Counter({"already has a shift that day": 2, "doesn't have this role": 1})) == "2 already have a shift that day; 1 doesn't have this role"


def test_open_shift_reasons_for_the_schedule(client, make, db):
    org, grill, mgr, priya, dev = _team(client, make, db)
    tmpl = make.template(org, "Close", 4, time(20), time(0), [(grill, 1)])
    _shift(db, org, grill, 4, who=priya.id, start=9, end=14)
    fri = _shift(db, org, grill, 4, start=20, end=0)
    fri.template_id = tmpl.id
    db.commit()
    r = client.get("/api/shifts/open/reasons", params={"week_start": str(WEEK)}, headers=auth(mgr))
    assert r.status_code == 200
    [row] = r.json()
    assert row["title"] == "Fri Close · Grill · 8 PM – 12 AM"
    assert row["suggestion"]["label"] == "Offer to Dev" and row["suggestion"]["worker_id"] == dev.id
    assert "1 other Grill staff can't: 1 already has a shift that day" in row["reason"]
    assert client.get("/api/shifts/open/reasons", params={"week_start": str(WEEK)}, headers=auth(priya)).status_code == 403


def test_open_reasons_count_spots_left_on_a_partly_filled_slot(client, make, db):
    org, grill, mgr, priya, dev = _team(client, make, db)
    tmpl = make.template(org, "Close", 5, time(15), time(20), [(grill, 3)])
    sat = _shift(db, org, grill, 5, who=priya.id)
    sat.template_id, sat.required_count = tmpl.id, 3
    db.commit()
    r = client.get("/api/shifts/open/reasons", params={"week_start": str(WEEK)}, headers=auth(mgr))
    assert r.status_code == 200, r.text
    [row] = r.json()
    assert row["open_count"] == 2
    assert row["shift_id"] == sat.id and row["can_post"] is False
    assert row["suggestion"]["worker_id"] == dev.id  # Priya is already on it


def test_open_reasons_skip_filled_groups_and_point_at_the_open_row(client, make, db):
    org, grill, mgr, priya, dev = _team(client, make, db)
    _shift(db, org, grill, 2, who=priya.id)
    wed_open = _shift(db, org, grill, 2)
    for s in db.query(Shift).filter(Shift.date == WEEK + timedelta(days=2)):
        s.required_count = 2
    db.commit()
    [row] = client.get("/api/shifts/open/reasons", params={"week_start": str(WEEK)}, headers=auth(mgr)).json()
    assert row["shift_id"] == wed_open.id and row["open_count"] == 1 and row["can_post"] is True
    # Fill it: nothing is open any more.
    wed_open.assigned_to, wed_open.status = dev.id, "assigned"
    db.commit()
    assert client.get("/api/shifts/open/reasons", params={"week_start": str(WEEK)}, headers=auth(mgr)).json() == []


def test_discarding_a_draft_removes_what_the_build_made(client, make, db):
    from app.models import ScheduleDraft
    org, grill, mgr, priya, dev = _team(client, make, db)
    make.template(org, "Open", 0, time(9), time(14), [(grill, 2)])
    r = client.post("/api/algorithm/run", json={"week_start": str(WEEK), "algorithm": "balanced_hours", "params": {}}, headers=auth(mgr))
    assert r.status_code == 200, r.text
    sid = r.json()["schedule_id"]
    assert db.query(Shift).filter(Shift.date == WEEK).count() >= 1
    keep = _shift(db, org, grill, 2, who=priya.id)  # made by hand, not part of the build
    r = client.delete(f"/api/schedules/{sid}", params={"discard_shifts": True}, headers=auth(mgr))
    assert r.status_code == 204
    db.expire_all()
    assert db.query(Shift).filter(Shift.date == WEEK).count() == 0
    assert db.get(Shift, keep.id) is not None
    assert db.get(ScheduleDraft, sid) is None
