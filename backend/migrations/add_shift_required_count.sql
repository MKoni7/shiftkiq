-- Migration: Add required_count column to shifts
-- Allows a single shift record to require multiple workers

ALTER TABLE shifts ADD COLUMN required_count INTEGER NOT NULL DEFAULT 1;
