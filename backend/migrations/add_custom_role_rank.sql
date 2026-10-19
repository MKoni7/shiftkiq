-- Migration: Add rank to custom_roles (order of privilege levels, 1 = highest)
-- Existing roles get their creation order within each organization.

ALTER TABLE custom_roles ADD COLUMN rank INTEGER NOT NULL DEFAULT 0;

UPDATE custom_roles SET rank = 1 + (
  SELECT COUNT(*) FROM custom_roles AS earlier
  WHERE earlier.organization_id = custom_roles.organization_id
    AND (earlier.created_at < custom_roles.created_at
         OR (earlier.created_at = custom_roles.created_at AND earlier.id < custom_roles.id))
);
