-- Add min_supervisors to shift_templates
-- Specifies the minimum number of workers with a supervisor-level custom role
-- required per shift generated from this template.
ALTER TABLE shift_templates
    ADD COLUMN min_supervisors INTEGER NOT NULL DEFAULT 0;
