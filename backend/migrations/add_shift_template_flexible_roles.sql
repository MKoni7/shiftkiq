-- Add flexible_roles flag to shift_templates
-- When true, the scheduling algorithm allows a single employee to be assigned
-- across multiple roles (worker types) within this template's generated shifts.
ALTER TABLE shift_templates ADD COLUMN IF NOT EXISTS flexible_roles BOOLEAN NOT NULL DEFAULT FALSE;
