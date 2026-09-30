from datetime import date, time, timedelta

from app.models import Notification, Shift, ShiftSwapRequest

from conftest import WEEK, auth

ALL_WEEK = [{"day_of_week": d, "start_time": "06:00", "end_time": "23:59"} for d in range(7)]


def _team(client, make, db, auto=False):
    org = make.org(swap_rules={"auto_approve": auto})
    grill = make.role(org, "Grill")
    cash = make.role(org, "Cash")
    mgr = make.user(org, "Mgr", role="manager")
    ann = make.user(org, "Ann", types=[grill])
    ben = make.user(org, "Ben", types=[grill])
    cat = make.user(org, "Cat", types=[cash])            # wrong role
    dan = make.user(org, "Dan", types=[grill])            # will be unavailable
    for w in (ann, ben, cat):
        client.post(f"/api/availability/periods?worker_id={w.id}",
                    json={"name": "All", "start_date": str(date.today()), "slots": ALL_WEEK}, headers=auth(mgr))
    client.post(f"/api/availability/periods?worker_id={dan.id}",
                json={"name": "None", "start_date": str(date.today()), "slots": []}, headers=auth(mgr))
    shift = Shift(organization_id=org.id, worker_type_id=grill.id, title="Lunch Grill",
                  date=WEEK + timedelta(days=2), start_time=time(11), end_time=time(15),
                  status="assigned", assigned_to=ann.id, template_id=None)
    db.add(shift)
    db.commit()
    return org, mgr, ann, ben, cat, dan, shift


def test_open_swap_notifies_only_eligible(client, make, db):
    org, mgr, ann, ben, cat, dan, shift = _team(client, make, db)
    db.query(Notification).delete()
    db.commit()
    r = client.post("/api/shift-requests/swap", json={"shift_id": shift.id}, headers=auth(ann))
    assert r.status_code == 201, r.text
    assert r.json()["notified_count"] == 1
    notified = {n.user_id for n in db.query(Notification).filter_by(type="shift_open")}
    assert notified == {ben.id}  # not Cat (wrong role), not Dan (unavailable), not Ann


def test_wrong_role_cannot_bid(client, make, db):
    org, mgr, ann, ben, cat, dan, shift = _team(client, make, db)
    client.post("/api/shift-requests/swap", json={"shift_id": shift.id}, headers=auth(ann))
    r = client.post("/api/shift-requests/bid", json={"shift_id": shift.id}, headers=auth(cat))
    assert r.status_code == 400 and "role" in r.json()["detail"]


def test_bid_needs_approval_when_auto_off(client, make, db):
    org, mgr, ann, ben, cat, dan, shift = _team(client, make, db, auto=False)
    client.post("/api/shift-requests/swap", json={"shift_id": shift.id}, headers=auth(ann))
    r = client.post("/api/shift-requests/bid", json={"shift_id": shift.id}, headers=auth(ben))
    assert r.json()["outcome"] == "pending_approval"
    swap = db.query(ShiftSwapRequest).one()
    assert swap.status == "pending_approval" and swap.responder_id == ben.id
    # Manager approves → Ben gets the shift
    r = client.put(f"/api/shift-requests/swap/{swap.id}/review", json={"status": "approved"}, headers=auth(mgr))
    assert r.status_code == 200
    db.expire_all()
    assert db.get(Shift, shift.id).assigned_to == ben.id


def test_auto_approve_when_every_rule_passes(client, make, db):
    org, mgr, ann, ben, cat, dan, shift = _team(client, make, db, auto=True)
    client.post("/api/shift-requests/swap", json={"shift_id": shift.id}, headers=auth(ann))
    r = client.post("/api/shift-requests/bid", json={"shift_id": shift.id}, headers=auth(ben))
    assert r.json()["outcome"] == "approved"
    db.expire_all()
    assert db.get(Shift, shift.id).assigned_to == ben.id
    assert db.query(ShiftSwapRequest).one().status == "approved"
    fyi = db.query(Notification).filter_by(user_id=mgr.id, title="Shift swap auto-approved").count()
    assert fyi == 1


def test_auto_approve_blocked_by_overtime(client, make, db):
    org, mgr, ann, ben, cat, dan, shift = _team(client, make, db, auto=True)
    ben.max_hours_per_week = 60
    db.commit()
    # Ben already has 42h that week (6 × 7h, Mon–Sat except the swap day conflicts avoided)
    for d in (0, 1, 3, 4, 5):
        db.add(Shift(organization_id=org.id, worker_type_id=shift.worker_type_id, title="Long",
                     date=WEEK + timedelta(days=d), start_time=time(8), end_time=time(16, 24),
                     status="assigned", assigned_to=ben.id))
    db.commit()
    client.post("/api/shift-requests/swap", json={"shift_id": shift.id}, headers=auth(ann))
    r = client.post("/api/shift-requests/bid", json={"shift_id": shift.id}, headers=auth(ben)).json()
    assert r["outcome"] == "pending_approval"
    assert "overtime" in r["needs_approval_because"]


def test_named_swap_target_accepts(client, make, db):
    org, mgr, ann, ben, cat, dan, shift = _team(client, make, db, auto=True)
    r = client.post("/api/shift-requests/swap", json={"shift_id": shift.id, "target_worker_id": ben.id}, headers=auth(ann))
    assert r.status_code == 201
    swap_id = r.json()["id"]
    assert db.query(Notification).filter_by(user_id=ben.id, type="swap_request").count() == 1
    r = client.post(f"/api/shift-requests/swap/{swap_id}/respond", json={"accept": True}, headers=auth(ben))
    assert r.json()["status"] == "approved"
    db.expire_all()
    assert db.get(Shift, shift.id).assigned_to == ben.id


def test_named_swap_rejects_ineligible_target(client, make, db):
    org, mgr, ann, ben, cat, dan, shift = _team(client, make, db)
    r = client.post("/api/shift-requests/swap", json={"shift_id": shift.id, "target_worker_id": cat.id}, headers=auth(ann))
    assert r.status_code == 400 and "Cat" in r.json()["detail"]


def test_who_can_cover(client, make, db):
    org, mgr, ann, ben, cat, dan, shift = _team(client, make, db)
    r = client.get(f"/api/shift-requests/swap/eligible/{shift.id}", headers=auth(ann)).json()
    assert [p["name"] for p in r] == [ben.full_name]


def test_incoming_named_requests(client, make, db):
    org, mgr, ann, ben, cat, dan, shift = _team(client, make, db)
    client.post("/api/shift-requests/swap", json={"shift_id": shift.id, "target_worker_id": ben.id}, headers=auth(ann))
    inc = client.get("/api/shift-requests/swap/incoming", headers=auth(ben)).json()
    assert len(inc) == 1 and inc[0]["requester_name"] == ann.full_name and inc[0]["shift_time"] == "11:00–15:00"
    assert client.get("/api/shift-requests/swap/incoming", headers=auth(cat)).json() == []
