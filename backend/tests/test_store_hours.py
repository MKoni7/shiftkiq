from conftest import auth


def test_store_hours_default_to_not_set(client, make):
    org = make.org()
    m = make.user(org, "Mia", role="manager")
    r = client.get("/api/org-settings/scheduling", headers=auth(m))
    assert r.status_code == 200
    assert r.json()["store_hours"] == {str(d): None for d in range(7)}


def test_save_store_hours_including_closed_and_after_midnight(client, make):
    org = make.org()
    m = make.user(org, "Mia", role="manager")
    hours = {"0": {"open": "09:00", "close": "22:00"}, "5": {"open": "18:00", "close": "02:00"}, "6": {"closed": True}}
    r = client.put("/api/org-settings/scheduling", json={"store_hours": hours}, headers=auth(m))
    assert r.status_code == 200
    saved = r.json()["store_hours"]
    assert saved["0"] == {"closed": False, "open": "09:00", "close": "22:00"}
    assert saved["5"]["close"] == "02:00"
    assert saved["6"] == {"closed": True, "open": None, "close": None}
    assert saved["1"] is None
    # Other settings are untouched
    assert "labour_rules" in r.json()


def test_store_hours_are_validated(client, make):
    org = make.org()
    m = make.user(org, "Mia", role="manager")
    for bad in ({"0": {"open": "9am", "close": "22:00"}}, {"0": {"open": "09:00"}},
                {"0": {"open": "09:00", "close": "09:00"}}, {"7": {"open": "09:00", "close": "17:00"}}):
        r = client.put("/api/org-settings/scheduling", json={"store_hours": bad}, headers=auth(m))
        assert r.status_code == 422, bad


def test_workers_cannot_change_store_hours(client, make):
    org = make.org()
    w = make.user(org, "Walt")
    r = client.put("/api/org-settings/scheduling", json={"store_hours": {"0": {"closed": True}}}, headers=auth(w))
    assert r.status_code == 403
