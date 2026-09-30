# Domain Models

SQLAlchemy ORM entity definitions.

## Purpose

Define the database schema and relationships for all domain entities.

## What Lives Here

| Domain | Files |
|--------|-------|
| **User Management** | `user.py`, `organization.py`, `custom_role.py`, `push_device.py`, `password_reset.py` |
| **Scheduling** | `shift.py`, `schedule.py`, `shift_template.py`, `template_slot.py`, `shift_bid.py`, `shift_swap.py` |
| **Time Management** | `time_off.py`, `time_clock.py`, `availability.py`, `holiday.py` |
| **Communication** | `message.py`, `notification.py`, `system_announcement.py`, `news_post.py`, `news_comment.py` |
| **Admin** | `audit_log.py`, `subscription.py`, `worker_type.py`, `user_worker_type.py` |
| **Base** | `_base.py` — Common fields (id, created_at, updated_at) |

## How It Connects

- All models inherit from `DBModel` in `_base.py` (UUID primary key, timestamps).
- Relationships use SQLAlchemy `relationship()` with foreign keys.
- Schemas in `schemas/` mirror models for API serialization.

## Conventions & Gotchas

- Use `String(36)` for UUID fields and foreign keys.
- Cascade deletes where appropriate (e.g., `news_comments` cascade on `news_posts`).
- New models should be registered in `__init__.py`.
- Run migrations in `migrations/` after schema changes.
