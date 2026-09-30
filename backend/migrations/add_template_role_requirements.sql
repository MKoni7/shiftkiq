-- Migration: Replace min_supervisors with per-role requirements table
-- Run once against your production database.

CREATE TABLE IF NOT EXISTS template_role_requirements (
    id VARCHAR(36) PRIMARY KEY DEFAULT (lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))),2) || '-' || substr('89ab', abs(random()) % 4 + 1, 1) || substr(lower(hex(randomblob(2))),2) || '-' || lower(hex(randomblob(6)))),
    template_id VARCHAR(36) NOT NULL REFERENCES shift_templates(id) ON DELETE CASCADE,
    custom_role_id VARCHAR(36) NOT NULL REFERENCES custom_roles(id) ON DELETE CASCADE,
    required_count INTEGER NOT NULL DEFAULT 1,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Optional: keep min_supervisors column but no longer rely on it in app logic
-- ALTER TABLE shift_templates DROP COLUMN IF EXISTS min_supervisors;
