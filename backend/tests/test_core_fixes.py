from datetime import date, time, timedelta

from app.models import Shift, ScheduleDraft, AvailabilityTemplate, ShiftSwapRequest
from app.services import labour_rules as lr

from conftest import WEEK, auth


def _run(client, manager, **body):
    body = {"week_start": str(WEEK), "algorithm": "balanced_hours", **body}
    return client.post("/api/algorithm/run", json=body, headers=auth(manager))


# ── Security ────────────────────────────────────────────────────────────────


def test_worker_cannot_make_themselves_admin(client, make, db):
    org = make.org()
    w = make.user(org, "Wendy")
    r = client.put("/api/users/me", json={"role": "admin", "first_name": "W"}, headers=auth(w))
    assert r.status_code == 200
    db.refresh(w)
    assert w.role == "worker" and w.first_name == "W"


def test_manager_cannot_create_admin_or_owner(client, make):
    org = make.org()
    m = make.user(org, "Mia", role="manager")
    for role in ("admin", "owner"):
        r = client.post("/api/users/", json={
            "email": f"x{role}@example.com", "first_name": "X", "last_name": "Y", "role": role,
        }, headers=auth(m))
        assert r.status_code == 403, role


def test_owner_cannot_grant_admin(client, make):
    org = make.org()
    o = make.user(org, "Olga", role="owner")
    w = make.user(org, "Walt")
    r = client.put(f"/api/users/{w.id}", json={"role": "admin"}, headers=auth(o))
    assert r.status_code == 403


def test_cannot_assign_worker_from_another_org(client, make, db):
    org_a, org_b = make.org("A"), make.org("B")
    grill_a = make.role(org_a, "Grill")
    m = make.user(org_a, "Mgr", role="manager")
    outsider = make.user(org_b, "Out")
    s = Shift(organization_id=org_a.id, worker_type_id=grill_a.id, title="Grill",
              date=WEEK, start_time=time(9), end_time=time(17))
    db.add(s)
    db.commit()
    r = client.put(f"/api/shifts/{s.id}", json={"assigned_to": outsider.id}, headers=auth(m))
    assert r.status_code == 400


# ── Scheduler safety ────────────────────────────────────────────────────────


def test_rerun_keeps_manual_and_swapped_shifts(client, make, db):
    org = make.org()
    grill = make.role(org, "Grill")
    m = make.user(org, "Mgr", role="manager")
    a = make.user(org, "Ann", types=[grill])
    b = make.user(org, "Ben", types=[grill])
    make.template(org, "Lunch", 0, time(11), time(15), [(grill, 1)])

    # A hand-made shift and a shift with a swap request
    manual = Shift(organization_id=org.id, worker_type_id=grill.id, title="Catering",
                   date=WEEK + timedelta(days=2), start_time=time(9), end_time=time(13),
                   status="assigned", assigned_to=a.id)
    db.add(manual)
    db.commit()

    assert _run(client, m).status_code == 200
    gen = db.query(Shift).filter(Shift.template_id.isnot(None)).one()
    db.add(ShiftSwapRequest(shift_id=gen.id, requester_id=gen.assigned_to, status="pending"))
    db.commit()
    swapped_worker = gen.assigned_to

    assert _run(client, m).status_code == 200
    db.expire_all()
    assert db.get(Shift, manual.id).assigned_to == a.id           # manual shift untouched
    assert db.get(Shift, gen.id).assigned_to == swapped_worker     # swap shift untouched
    # No duplicate Monday shift was generated for the protected position
    assert db.query(Shift).filter(Shift.date == WEEK).count() == 1
    # Drafts are reused, not piled up
    assert db.query(ScheduleDraft).count() == 1


def test_published_week_requires_confirmation(client, make, db):
    org = make.org()
    grill = make.role(org, "Grill")
    m = make.user(org, "Mgr", role="manager")
    make.user(org, "Ann", types=[grill])
    make.template(org, "Lunch", 0, time(11), time(15), [(grill, 1)])
    r = _run(client, m)
    sched = db.get(ScheduleDraft, r.json()["schedule_id"])
    sched.status = "published"
    db.commit()
    assert _run(client, m).status_code == 409
    assert _run(client, m, replace_published=True).status_code == 200


# ── Availability ────────────────────────────────────────────────────────────


def test_all_unavailable_means_unavailable(client, make, db):
    org = make.org()
    grill = make.role(org, "Grill")
    m = make.user(org, "Mgr", role="manager")
    w = make.user(org, "Una", types=[grill])
    # Worker saves a template with every day unchecked
    r = client.post("/api/availability/template", json={"slots": []}, headers=auth(w))
    assert r.status_code == 200
    assert db.query(AvailabilityTemplate).filter_by(worker_id=w.id).count() == 7
    make.template(org, "Lunch", 0, time(11), time(15), [(grill, 1)])
    res = _run(client, m).json()
    assert res["stats"]["filled_slots"] == 0
    assert "not available" in res["shift_preview"][0]["unfilled_reason"]


# ── Algorithms ──────────────────────────────────────────────────────────────


def test_fairness_fills_weekends_evenly(client, make, db):
    org = make.org()
    grill = make.role(org, "Grill")
    m = make.user(org, "Mgr", role="manager")
    workers = [make.user(org, n, types=[grill]) for n in ("Ann", "Ben")]
    make.template(org, "Sat", 5, time(9), time(17), [(grill, 1)])
    make.template(org, "Sun", 6, time(9), time(17), [(grill, 1)])
    res = _run(client, m, algorithm="fairness").json()
    assert res["stats"]["filled_slots"] == 2
    who = {a["worker_id"] for a in res["assignments"]}
    assert who == {w.id for w in workers}  # one weekend shift each


def test_algorithm_list_has_plain_labels(client):
    algos = client.get("/api/algorithm/algorithms").json()
    assert algos[0]["key"] == "balanced_hours" and algos[0]["default"]
    assert {a["label"] for a in algos} >= {"Fair hours", "Lowest cost", "Seniority first", "Fair weekends"}


# ── Ontario rules ───────────────────────────────────────────────────────────


def test_rest_between_shifts_enforced(client, make, db):
    org = make.org()
    grill = make.role(org, "Grill")
    m = make.user(org, "Mgr", role="manager")
    w = make.user(org, "Solo", types=[grill])
    make.template(org, "Close", 0, time(16), time(23, 30), [(grill, 1)])
    make.template(org, "Open", 1, time(6), time(12), [(grill, 1)])  # only 6.5h after close
    res = _run(client, m).json()
    assert res["stats"]["filled_slots"] == 1
    reasons = [p.get("unfilled_reason", "") for p in res["shift_preview"]]
    assert any("rest between shifts" in r for r in reasons)


def test_weekly_48_hour_cap(make, db):
    rules = lr.get_rules({})
    blocks = [
        lr.Block(str(i), *lr.shift_bounds(WEEK + timedelta(days=i), time(8), time(18)))
        for i in range(4)
    ]  # 40h
    new = lr.Block("x", *lr.shift_bounds(WEEK + timedelta(days=4), time(8), time(18)))
    assert "48h" in lr.hard_rule_violation(new, blocks, rules, WEEK)
    rules["excess_hours_agreement"] = True
    assert lr.hard_rule_violation(new, blocks, rules, WEEK) is None


def test_minimum_wage_by_date():
    rules = lr.get_rules({})
    assert lr.minimum_wage_on(date(2026, 9, 30), rules) == 17.60
    assert lr.minimum_wage_on(date(2026, 10, 1), rules) == 17.95


def test_overnight_shift_hours():
    class S:
        date = WEEK
        start_time = time(22)
        end_time = time(6)
    assert lr.shift_hours(S) == 8


def test_compliance_endpoint_groups_notes(client, make, db):
    org = make.org()
    grill = make.role(org, "Grill")
    m = make.user(org, "Mgr", role="manager")
    w = make.user(org, "Low", types=[grill], rate=12.0)
    for d in range(3):
        db.add(Shift(organization_id=org.id, worker_type_id=grill.id, title="Long", date=WEEK + timedelta(days=d),
                     start_time=time(9), end_time=time(16), status="assigned", assigned_to=w.id))
    db.commit()
    r = client.get(f"/api/org-settings/compliance?week_start={WEEK}", headers=auth(m)).json()
    assert r["compliant"] is True
    rules = sorted(x["rule"] for x in r["warnings"])
    assert rules == ["meal_break", "minimum_wage"]          # one meal-break line, not three
    assert "Mon, Tue, Wed" in next(x for x in r["warnings"] if x["rule"] == "meal_break")["message"]


def test_add_person_to_multi_person_shift(client, make, db):
    org = make.org()
    grill = make.role(org, "Grill")
    m = make.user(org, "Mgr", role="manager")
    a, b = make.user(org, "Ann", types=[grill]), make.user(org, "Ben", types=[grill])
    s = Shift(organization_id=org.id, worker_type_id=grill.id, title="Rush", date=WEEK,
              start_time=time(11), end_time=time(15), required_count=2, status="assigned", assigned_to=a.id)
    db.add(s)
    db.commit()
    r = client.post(f"/api/shifts/{s.id}/add-person?user_id={b.id}", headers=auth(m))
    assert r.status_code == 200 and r.json()["assigned_to"] == b.id
    assert db.query(Shift).filter(Shift.date == WEEK).count() == 2
