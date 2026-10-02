from datetime import time

from conftest import auth


def _create(client, manager, grill, day, start, end, name="Shift"):
    return client.post("/api/shifts/templates", json={
        "name": name, "day_of_week": day, "start_time": start, "end_time": end,
        "slots": [{"worker_type_id": grill.id, "required_count": 1}],
    }, headers=auth(manager))


def _setup(make):
    org = make.org()
    return make.user(org, "Mia", role="manager"), make.role(org, "Grill"), org


def test_back_to_back_templates_are_allowed(client, make):
    m, grill, _ = _setup(make)
    assert _create(client, m, grill, 0, "09:00", "14:00", "Open").status_code == 201
    assert _create(client, m, grill, 0, "14:00", "18:00", "Midday").status_code == 201


def test_overlapping_template_is_rejected_with_fix(client, make):
    m, grill, _ = _setup(make)
    _create(client, m, grill, 0, "09:00", "14:00", "Open")
    r = _create(client, m, grill, 0, "09:00", "17:00", "Midday")
    assert r.status_code == 409
    assert "Overlapping shifts aren't allowed" in r.json()["detail"] and "'Open'" in r.json()["detail"] and "start it at 14:00" in r.json()["detail"]


def test_new_template_before_existing_must_end_by_its_start(client, make):
    m, grill, _ = _setup(make)
    _create(client, m, grill, 0, "14:00", "18:00", "Midday")
    r = _create(client, m, grill, 0, "09:00", "15:00", "Open")
    assert r.status_code == 409 and "end it by 14:00" in r.json()["detail"]


def test_same_times_on_other_days_are_fine(client, make):
    m, grill, _ = _setup(make)
    _create(client, m, grill, 0, "09:00", "14:00")
    assert _create(client, m, grill, 1, "09:00", "14:00").status_code == 201


def test_overnight_template_blocks_next_morning(client, make):
    m, grill, _ = _setup(make)
    assert _create(client, m, grill, 6, "22:00", "02:00", "Late").status_code == 201  # Sunday into Monday
    assert _create(client, m, grill, 0, "01:00", "06:00", "Early").status_code == 409
    assert _create(client, m, grill, 0, "02:00", "06:00", "Early").status_code == 201


def test_update_cannot_create_overlap_but_can_keep_its_own_times(client, make):
    m, grill, org = _setup(make)
    _create(client, m, grill, 0, "09:00", "14:00", "Open")
    mid = make.template(org, "Midday", 0, time(14), time(18), [(grill, 1)])
    ok = client.put(f"/api/shifts/templates/{mid.id}", json={"name": "Midday shift"}, headers=auth(m))
    assert ok.status_code == 200
    bad = client.put(f"/api/shifts/templates/{mid.id}", json={"start_time": "13:00"}, headers=auth(m))
    assert bad.status_code == 409


def test_other_organisations_do_not_conflict(client, make):
    m, grill, _ = _setup(make)
    m2, grill2, _ = _setup(make)
    _create(client, m, grill, 0, "09:00", "14:00")
    assert _create(client, m2, grill2, 0, "09:00", "14:00").status_code == 201
