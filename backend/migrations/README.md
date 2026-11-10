# Database Migrations

SQL migration scripts for database schema changes.

## Purpose

Version-controlled database schema updates applied in deployment order.

## What Lives Here

| Migration | Description |
|-----------|-------------|
| `add_custom_role_rank.sql` | Order of privilege levels (rank, defaults to creation order) |
| `add_is_schedulable.sql` | Workers/managers schedulability flag |
| `add_message_delivery_tracking.sql` | Message delivery status logging |
| `add_news_comments.sql` | News post comment thread support |
| `add_swap_responder.sql` | Shift swap responder role tracking |

## How It Connects

- Applied manually against the database during deployment.
- Locally, `Start Shiftkiq.bat` runs `python -m scripts.apply_local_migrations`, which adds any missing `ADD COLUMN`
  columns (and that file's backfill) to the SQLite demo database. Safe to repeat.
- Each migration is a standalone SQL script with inline comments.

## Conventions & Gotchas

- Naming: `add_<feature>.sql` — descriptive, ordered by deployment date.
- Use `ALTER TABLE` or `CREATE TABLE` with `IF NOT EXISTS` where possible.
- Test migrations against a copy of production data before applying.
- Consider using Alembic for automated migration management.

## Apply a Migration

```bash
sqlite3 worksync.db < migrations/add_news_comments.sql
```
