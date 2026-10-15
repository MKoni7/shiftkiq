from datetime import date, time, timedelta

from app.models import Shift
from app.services import schedule_assistant as sa

from conftest import WEEK, auth

ALL_WEEK = [{"day_of_week": d, "start_time": "06:00", "end_time": "23:59"} for d in range(7)]


def _week(client, make, db):
    org = make.org()
    grill = make.role(org, "Grill")
    mgr = make.user(org, "Mgr", role="manager")
    sarah = make.user(org, "Sarah", types=[grill])
    ben = make.user(org, "Ben", types=[grill])
    for w in (sarah, ben):
        client.post(f"/api/availability/periods?worker_id={w.id}",
                    json={"name": "All", "start_date": str(date.today()), "slots": ALL_WEEK}, headers=auth(mgr))
    fri = WEEK + timedelta(days=4)
    s1 = Shift(organization_id=org.id, worker_type_id=grill.id, title="Grill", date=fri,
               start_time=time(11), end_time=time(15), status="assigned", assigned_to=sarah.id)
    s2 = Shift(organization_id=org.id, worker_type_id=grill.id, title="Grill", date=WEEK,
               start_time=time(11), end_time=time(15), status="assigned", assigned_to=ben.id)
    db.add_all([s1, s2])
    db.commit()
    return org, mgr, sarah, ben, s1, s2


def test_offline_give_day_off_and_refill(client, make, db):
    org, mgr, sarah, ben, s1, s2 = _week(client, make, db)
    r = client.post("/api/schedule-assistant/preview", json={
        "week_start": str(WEEK), "request": "Give Sarah Friday off and keep the grill covered"}, headers=auth(mgr))
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["engine"] == "simple"
    assert body["changes"] == [{
        "shift_id": s1.id, "date": str(s1.date), "day": "Fri", "time": "11:00–15:00",
        "title": "Grill", "from": sarah.full_name, "to": ben.full_name,
    }]
    # Nothing saved yet
    db.expire_all()
    assert db.get(Shift, s1.id).assigned_to == sarah.id
    r = client.post("/api/schedule-assistant/apply", json={
        "week_start": str(WEEK), "operations": body["operations"], "understood": body["understood"]},
        headers=auth(mgr))
    assert r.json()["applied"] == 1
    db.expire_all()
    assert db.get(Shift, s1.id).assigned_to == ben.id


def test_claude_path_with_mocked_model(client, make, db, monkeypatch):
    org, mgr, sarah, ben, s1, s2 = _week(client, make, db)
    monkeypatch.setattr(sa.settings, "ANTHROPIC_API_KEY", "test")

    def fake(request, snapshot):
        # The model sees real IDs and returns a swap
        ids = {s["id"] for s in snapshot["shifts"]}
        assert s1.id in ids and s2.id in ids
        return {"understood": "Swap Sarah's Friday with Ben's Monday",
                "operations": [{"op": "swap", "shift_id": s1.id, "shift_id_b": s2.id}]}

    monkeypatch.setattr(sa, "translate_with_claude", fake)
    body = client.post("/api/schedule-assistant/preview", json={
        "week_start": str(WEEK), "request": "swap them"}, headers=auth(mgr)).json()
    assert body["engine"] == "claude"
    moves = {(c["from"], c["to"]) for c in body["changes"]}
    assert moves == {(sarah.full_name, ben.full_name), (ben.full_name, sarah.full_name)}


def test_model_cannot_use_foreign_ids(client, make, db, monkeypatch):
    org, mgr, sarah, ben, s1, s2 = _week(client, make, db)
    monkeypatch.setattr(sa.settings, "ANTHROPIC_API_KEY", "test")
    monkeypatch.setattr(sa, "translate_with_claude", lambda r, s: {
        "understood": "x", "operations": [{"op": "reassign", "shift_id": s1.id, "to_worker_id": "someone-else"}]})
    r = client.post("/api/schedule-assistant/preview", json={
        "week_start": str(WEEK), "request": "put a stranger on it"}, headers=auth(mgr))
    assert r.status_code == 400 and "isn't on this team" in r.json()["detail"]


def test_rule_breaking_reassign_is_reported_not_applied(client, make, db, monkeypatch):
    org, mgr, sarah, ben, s1, s2 = _week(client, make, db)
    cash = make.role(org, "Cash")
    carl = make.user(org, "Carl", types=[cash])
    monkeypatch.setattr(sa.settings, "ANTHROPIC_API_KEY", "test")
    monkeypatch.setattr(sa, "translate_with_claude", lambda r, s: {
        "understood": "Put Carl on Friday grill",
        "operations": [{"op": "reassign", "shift_id": s1.id, "to_worker_id": carl.id}]})
    body = client.post("/api/schedule-assistant/preview", json={
        "week_start": str(WEEK), "request": "Put Carl on Friday grill"}, headers=auth(mgr)).json()
    assert body["changes"] == []
    assert "doesn't have this role" in body["problems"][0]


def test_workers_cannot_use_assistant(client, make, db):
    org, mgr, sarah, ben, s1, s2 = _week(client, make, db)
    r = client.post("/api/schedule-assistant/preview", json={
        "week_start": str(WEEK), "request": "Give Ben Monday off"}, headers=auth(sarah))
    assert r.status_code == 403


def _apply_day_off(client, mgr):
    body = client.post("/api/schedule-assistant/preview", json={
        "week_start": str(WEEK), "request": "Give Sarah Friday off and keep the grill covered"}, headers=auth(mgr)).json()
    return client.post("/api/schedule-assistant/apply", json={
        "week_start": str(WEEK), "operations": body["operations"], "understood": body["understood"]},
        headers=auth(mgr)).json()


def test_undo_reverts_an_apply(client, make, db):
    org, mgr, sarah, ben, s1, s2 = _week(client, make, db)
    applied = _apply_day_off(client, mgr)
    assert applied["undo"] == [{"shift_id": s1.id, "before": sarah.id, "after": ben.id}]
    r = client.post("/api/schedule-assistant/undo", json={"week_start": str(WEEK), "steps": applied["undo"]}, headers=auth(mgr))
    assert r.json() == {"reverted": 1, "skipped": 0}
    db.expire_all()
    assert db.get(Shift, s1.id).assigned_to == sarah.id and db.get(Shift, s1.id).status == "assigned"


def test_undo_leaves_shifts_changed_since_alone(client, make, db):
    org, mgr, sarah, ben, s1, s2 = _week(client, make, db)
    applied = _apply_day_off(client, mgr)
    db.expire_all()
    shift = db.get(Shift, s1.id)
    shift.assigned_to, shift.status = None, "open"  # someone edited it after the apply
    db.commit()
    r = client.post("/api/schedule-assistant/undo", json={"week_start": str(WEEK), "steps": applied["undo"]}, headers=auth(mgr))
    assert r.json() == {"reverted": 0, "skipped": 1}
    db.expire_all()
    assert db.get(Shift, s1.id).assigned_to is None


def test_workers_cannot_undo(client, make, db):
    org, mgr, sarah, ben, s1, s2 = _week(client, make, db)
    r = client.post("/api/schedule-assistant/undo", json={"week_start": str(WEEK), "steps": []}, headers=auth(sarah))
    assert r.status_code == 403
