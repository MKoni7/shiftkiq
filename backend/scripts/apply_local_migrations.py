"""Bring a local SQLite database up to date with migrations/*.sql (used by Start Shiftkiq.bat).

Production applies migrations by hand (see migrations/README.md). A local demo database made before a new
column existed would otherwise break the app ("no such column"). This applies, per migration file, the
`ALTER TABLE … ADD COLUMN …` statements whose column is missing, then that file's other statements (backfills).
Files whose columns all exist are skipped, so it is safe to run on every start.

Usage: python -m scripts.apply_local_migrations   (reads DATABASE_URL, SQLite only)
"""
import os
import re
import sqlite3
import sys
from pathlib import Path

MIGRATIONS = Path(__file__).resolve().parent.parent / "migrations"
ADD_COLUMN = re.compile(r"ALTER\s+TABLE\s+(\w+)\s+ADD\s+COLUMN\s+(?:IF\s+NOT\s+EXISTS\s+)?(\w+)", re.IGNORECASE)
# Postgres syntax SQLite rejects; the missing-column check already covers it.
IF_NOT_EXISTS = re.compile(r"ADD\s+COLUMN\s+IF\s+NOT\s+EXISTS", re.IGNORECASE)


def _statements(sql: str) -> list:
    body = "\n".join(line for line in sql.splitlines() if not line.strip().startswith("--"))
    return [s.strip() for s in body.split(";") if s.strip()]


def _columns(conn: sqlite3.Connection, table: str) -> set:
    return {row[1] for row in conn.execute(f"PRAGMA table_info({table})")}


def apply(db_path: str) -> list:
    """Apply missing-column migrations to the SQLite file at db_path. Returns the files applied."""
    applied = []
    conn = sqlite3.connect(db_path)
    try:
        for path in sorted(MIGRATIONS.glob("*.sql")):
            statements = _statements(path.read_text(encoding="utf-8"))
            adds = [(s, ADD_COLUMN.search(s)) for s in statements]
            missing = [
                s for s, m in adds
                if m and _columns(conn, m.group(1)) and m.group(2) not in _columns(conn, m.group(1))
            ]
            if not missing:
                continue
            for s, m in adds:
                if m and s not in missing:
                    continue  # this column already exists
                conn.execute(IF_NOT_EXISTS.sub("ADD COLUMN", s))
            conn.commit()
            applied.append(path.name)
    finally:
        conn.close()
    return applied


def main() -> int:
    url = os.environ.get("DATABASE_URL", "sqlite:///./worksync.db")
    if not url.startswith("sqlite:///"):
        print("apply_local_migrations: not a SQLite DATABASE_URL, nothing to do")
        return 0
    db_path = url[len("sqlite:///"):]
    if not Path(db_path).exists():
        return 0  # a new database gets every column from create_all
    for name in apply(db_path):
        print(f"Applied migration {name}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
