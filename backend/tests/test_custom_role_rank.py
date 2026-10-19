import sqlite3
from pathlib import Path

from conftest import auth


def _role(client, owner, name):
    r = client.post("/api/roles/", json={"name": name}, headers=auth(owner))
    assert r.status_code == 201, r.text
    return r.json()


def _setup(make):
    org = make.org()
    return org, make.user(org, "Olive", role="owner")


def test_new_roles_rank_in_creation_order(client, make):
    org, owner = _setup(make)
    ranks = [_role(client, owner, n)["rank"] for n in ("Supervisor", "Shift lead", "Key holder")]
    assert ranks == [1, 2, 3]
    listed = client.get("/api/roles/", headers=auth(owner)).json()
    assert [r["name"] for r in listed] == ["Supervisor", "Shift lead", "Key holder"]


def test_reorder_changes_rank_and_list_order(client, make):
    org, owner = _setup(make)
    a, b, c = (_role(client, owner, n) for n in ("Supervisor", "Shift lead", "Key holder"))
    r = client.put("/api/roles/reorder", json={"ids": [c["id"], a["id"], b["id"]]}, headers=auth(owner))
    assert r.status_code == 200
    assert [(x["name"], x["rank"]) for x in r.json()] == [("Key holder", 1), ("Supervisor", 2), ("Shift lead", 3)]
    listed = client.get("/api/roles/", headers=auth(owner)).json()
    assert [x["name"] for x in listed] == ["Key holder", "Supervisor", "Shift lead"]
    # a role created afterwards goes last
    assert _role(client, owner, "Trainee")["rank"] == 4


def test_reorder_needs_every_role_exactly_once(client, make):
    org, owner = _setup(make)
    a, b = _role(client, owner, "Supervisor"), _role(client, owner, "Shift lead")
    for ids in ([a["id"]], [a["id"], a["id"]], [a["id"], b["id"], "nope"], "x"):
        r = client.put("/api/roles/reorder", json={"ids": ids}, headers=auth(owner))
        assert r.status_code == 422, ids
    assert [x["rank"] for x in client.get("/api/roles/", headers=auth(owner)).json()] == [1, 2]


def test_only_owners_reorder_and_only_their_own_org(client, make):
    org, owner = _setup(make)
    a = _role(client, owner, "Supervisor")
    manager = make.user(org, "Mia", role="manager")
    assert client.put("/api/roles/reorder", json={"ids": [a["id"]]}, headers=auth(manager)).status_code == 403

    other_owner = make.user(make.org("Other Cafe"), "Omar", role="owner")
    r = client.put("/api/roles/reorder", json={"ids": [a["id"]]}, headers=auth(other_owner))
    assert r.status_code == 422  # their org has no roles; ours is untouched
    assert client.get("/api/roles/", headers=auth(owner)).json()[0]["rank"] == 1


def test_ranks_are_per_organization(client, make):
    _, owner = _setup(make)
    other_owner = make.user(make.org("Other Cafe"), "Omar", role="owner")
    _role(client, owner, "Supervisor")
    assert _role(client, other_owner, "Supervisor")["rank"] == 1


def test_users_carry_custom_role_rank_and_name(client, make, db):
    org, owner = _setup(make)
    role = _role(client, owner, "Supervisor")
    sam = make.user(org, "Sam")
    sam.custom_role_id = role["id"]
    db.commit()
    users = client.get("/api/users/", headers=auth(owner)).json()
    by_id = {u["id"]: u for u in users}
    assert by_id[sam.id]["custom_role"]["rank"] == 1
    assert by_id[sam.id]["custom_role"]["name"] == "Supervisor"
    assert by_id[owner.id]["custom_role"] is None


def test_migration_backfills_creation_order_per_org(tmp_path):
    sql = (Path(__file__).resolve().parents[1] / "migrations" / "add_custom_role_rank.sql").read_text()
    con = sqlite3.connect(tmp_path / "old.db")
    con.execute("CREATE TABLE custom_roles (id TEXT PRIMARY KEY, organization_id TEXT, name TEXT, created_at TEXT)")
    con.executemany("INSERT INTO custom_roles VALUES (?,?,?,?)", [
        ("c", "org1", "Key holder", "2026-03-01 10:00:00"),
        ("a", "org1", "Supervisor", "2026-01-01 10:00:00"),
        ("b", "org1", "Shift lead", "2026-02-01 10:00:00"),
        ("z", "org2", "Lead", "2026-05-01 10:00:00"),
    ])
    con.executescript(sql)
    got = dict(con.execute("SELECT name, rank FROM custom_roles").fetchall())
    assert got == {"Supervisor": 1, "Shift lead": 2, "Key holder": 3, "Lead": 1}
