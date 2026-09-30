-- Migration: Add responder_id column to shift_swap_requests
-- SQLite does not support modifying enums, but the column is VARCHAR via SQLAlchemy
-- The new status value 'pending_approval' will just work as a string.

-- Add the responder_id column
ALTER TABLE shift_swap_requests ADD COLUMN responder_id VARCHAR(36) NULL REFERENCES users(id);
