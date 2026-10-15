from datetime import time

from app.services.template_rules import TemplateRange, format_hour, validate_day_templates

from conftest import auth


def _create(client, manager, grill, day, start, end, name="Shift"):
    return client.post("/api/shifts/templates", json={
        "name": name, "day_of_week": day, "start_time": start, "end_time": end,
        "slots": [{"worker_type_id": grill.id, "required_count": 1}],
    }, headers=auth(manager))


def _setup(make):
    org = make.org()
    return make.user(org, "Mia", role="manager"), make.role(org, "Grill"), org


# ── The shared rule (port of validateDayTemplates in lib/templates.ts) ─────────


def test_format_hour_matches_the_design_system():
    assert [format_hour(h) for h in (6, 14, 0, 24, 13.5)] == ["6 AM", "2 PM", "12 AM", "12 AM", "1:30 PM"]
    assert format_hour(14, long=True) == "2:00 PM"


def test_validate_day_templates_messages():
    ok = [TemplateRange("Opening", 6, 14), TemplateRange("Mid", 14, 20), TemplateRange("Close", 20, 24)]
    assert validate_day_templates(ok) == []
    bad = validate_day_templates([TemplateRange("Opening", 6, 14), TemplateRange("Mid", 9, 20)])
    assert [p.message for p in bad] == [
        "Overlapping shifts aren't allowed. Mid starts at 9 AM, before Opening ends at 2 PM. Start it at 2 PM or later."
    ]
    assert validate_day_templates([TemplateRange("Late", 22, 2)])[0].message == "Late must end after it starts."


# ── API ─────────────────────────────────────────────────────────────────────


def test_back_to_back_templates_are_allowed(client, make):
    m, grill, _ = _setup(make)
    assert _create(client, m, grill, 0, "06:00", "14:00", "Opening").status_code == 201
    assert _create(client, m, grill, 0, "14:00", "20:00", "Mid").status_code == 201
    # 00:00 as an end time means midnight
    assert _create(client, m, grill, 0, "20:00", "00:00", "Close").status_code == 201


def test_overlapping_template_is_rejected_with_the_forms_message(client, make):
    m, grill, _ = _setup(make)
    _create(client, m, grill, 0, "06:00", "14:00", "Opening")
    r = _create(client, m, grill, 0, "09:00", "17:00", "Mid")
    assert r.status_code == 422
    assert r.json()["detail"] == (
        "Overlapping shifts aren't allowed. Mid starts at 9 AM, before Opening ends at 2 PM. Start it at 2 PM or later."
    )


def test_new_template_that_starts_first_still_names_both(client, make):
    m, grill, _ = _setup(make)
    _create(client, m, grill, 0, "14:00", "18:00", "Mid")
    r = _create(client, m, grill, 0, "09:00", "15:00", "Opening")
    assert r.status_code == 422
    assert "Mid starts at 2 PM, before Opening ends at 3 PM" in r.json()["detail"]


def test_template_must_end_after_it_starts(client, make):
    m, grill, _ = _setup(make)
    r = _create(client, m, grill, 0, "22:00", "02:00", "Late")
    assert r.status_code == 422 and r.json()["detail"] == "Late must end after it starts."


def test_same_times_on_other_days_are_fine(client, make):
    m, grill, _ = _setup(make)
    _create(client, m, grill, 0, "09:00", "14:00")
    assert _create(client, m, grill, 1, "09:00", "14:00").status_code == 201


def test_update_cannot_create_overlap_but_can_keep_its_own_times(client, make):
    m, grill, org = _setup(make)
    _create(client, m, grill, 0, "09:00", "14:00", "Opening")
    mid = make.template(org, "Mid", 0, time(14), time(18), [(grill, 1)])
    ok = client.put(f"/api/shifts/templates/{mid.id}", json={"name": "Midday"}, headers=auth(m))
    assert ok.status_code == 200
    bad = client.put(f"/api/shifts/templates/{mid.id}", json={"start_time": "13:00"}, headers=auth(m))
    assert bad.status_code == 422 and "Midday starts at 1 PM, before Opening ends at 2 PM" in bad.json()["detail"]


def test_existing_overlaps_elsewhere_dont_block_unrelated_edits(client, make):
    m, grill, org = _setup(make)
    # Saved before the rule existed: Opening and Mid overlap on Monday.
    make.template(org, "Opening", 0, time(6), time(14), [(grill, 1)])
    make.template(org, "Mid", 0, time(12), time(18), [(grill, 1)])
    close = make.template(org, "Close", 0, time(18), time(23), [(grill, 1)])
    assert client.put(f"/api/shifts/templates/{close.id}", json={"name": "Late"}, headers=auth(m)).status_code == 200


def test_other_organisations_do_not_conflict(client, make):
    m, grill, _ = _setup(make)
    m2, grill2, _ = _setup(make)
    _create(client, m, grill, 0, "09:00", "14:00")
    assert _create(client, m2, grill2, 0, "09:00", "14:00").status_code == 201
