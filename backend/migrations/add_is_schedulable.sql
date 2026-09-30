-- Migration: Add is_schedulable column to users
-- Workers default to schedulable, managers/owners/admins default to not schedulable

ALTER TABLE users ADD COLUMN is_schedulable BOOLEAN NOT NULL DEFAULT 1;

-- Set existing managers/owners/admins as not schedulable by default
UPDATE users SET is_schedulable = 0 WHERE role IN ('manager', 'owner', 'admin');
