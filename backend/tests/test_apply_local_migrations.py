"""Local launcher: missing columns from migrations/*.sql are added to an older SQLite database, once."""
import sqlite3

from scripts.apply_local_migrations import apply


def test_adds_missing_rank_and_backfills_creation_order(tmp_path):
    db = tmp_path / "old.db"
    conn = sqlite3.connect(db)
    conn.execute("CREATE TABLE custom_roles (id TEXT PRIMARY KEY, organization_id TEXT, name TEXT, created_at TEXT)")
    conn.executemany(
        "INSERT INTO custom_roles VALUES (?, ?, ?, ?)",
        [("b", "org", "Shift lead", "2026-01-02"), ("a", "org", "Supervisor", "2026-01-01")],
    )
    conn.commit()
    conn.close()

    assert "add_custom_role_rank.sql" in apply(str(db))
    conn = sqlite3.connect(db)
    ranks = dict(conn.execute("SELECT name, rank FROM custom_roles"))
    conn.close()
    assert ranks == {"Supervisor": 1, "Shift lead": 2}

    # Second run: nothing to do.
    assert "add_custom_role_rank.sql" not in apply(str(db))


def test_skips_tables_that_do_not_exist_yet(tmp_path):
    db = tmp_path / "empty.db"
    sqlite3.connect(db).close()
    assert apply(str(db)) == []


def test_postgres_if_not_exists_is_accepted(tmp_path):
    db = tmp_path / "templates.db"
    conn = sqlite3.connect(db)
    conn.execute("CREATE TABLE shift_templates (id TEXT PRIMARY KEY)")
    conn.commit()
    conn.close()
    assert "add_shift_template_flexible_roles.sql" in apply(str(db))
    conn = sqlite3.connect(db)
    cols = {r[1] for r in conn.execute("PRAGMA table_info(shift_templates)")}
    conn.close()
    assert "flexible_roles" in cols
